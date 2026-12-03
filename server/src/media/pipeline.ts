/**
 * Every picture is stored once at full quality and then as a ladder of smaller
 * WebP versions. Lists load the 320px version, TVs load the one that matches
 * the screen. Nothing ever loads an original to draw a thumbnail.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import type { Media, MediaSource, MediaVariant } from '@punters/shared'
import sharp, { type Metadata } from 'sharp'
import type { Db } from '../db.ts'
import { UserError } from '../errors.ts'
import { id } from '../ids.ts'
import { insertMedia, mediaFolder } from '../store/media.ts'

/** Longest side of each stored version, in pixels. */
const LADDER: { label: MediaVariant['label']; side: number; quality: number }[] = [
  { label: 'thumb', side: 320, quality: 72 },
  { label: 'sm', side: 640, quality: 80 },
  { label: 'md', side: 1280, quality: 82 },
  { label: 'lg', side: 2560, quality: 84 },
]

export const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
}
export const VIDEO_TYPES: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm' }

export interface IngestOptions {
  name: string
  source?: MediaSource
  parentId?: string | null
  meta?: Record<string, unknown>
}

const hex = (c: { r: number; g: number; b: number }) =>
  '#' + [c.r, c.g, c.b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')

const cleanName = (name: string) => path.basename(name).replace(/\.[a-z0-9]{2,5}$/i, '').slice(0, 120) || 'Untitled'

/** Stores a picture and its smaller versions. `input` is a file path or bytes. */
export async function ingestImage(db: Db, venueId: string, input: string | Buffer, opts: IngestOptions): Promise<Media> {
  const mediaId = id('me')
  const folder = mediaFolder(venueId, mediaId)
  let meta: Metadata
  try {
    meta = await sharp(input).metadata()
  } catch {
    throw new UserError('That file is not a picture we can read. Use JPG, PNG or WebP.')
  }
  if (!meta.width || !meta.height) throw new UserError('That picture has no size we can read.')
  // Phone photos are often stored sideways with a rotation note; honour it.
  const sideways = (meta.orientation ?? 1) >= 5
  const width = sideways ? meta.height : meta.width
  const height = sideways ? meta.width : meta.height
  await fsp.mkdir(folder, { recursive: true })
  const url = (file: string) => `/media/${venueId}/${mediaId}/${file}`
  const variants: MediaVariant[] = []
  try {
    const ext = meta.format === 'jpeg' ? 'jpg' : (meta.format ?? 'img')
    const origFile = `orig.${ext}`
    if (typeof input === 'string') await fsp.copyFile(input, path.join(folder, origFile))
    else await fsp.writeFile(path.join(folder, origFile), input)
    const origBytes = (await fsp.stat(path.join(folder, origFile))).size
    const longest = Math.max(width, height)
    for (const step of LADDER) {
      const side = Math.min(step.side, longest)
      const file = `${step.label}.webp`
      const info = await sharp(input, { animated: false })
        .rotate()
        .resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: step.quality })
        .toFile(path.join(folder, file))
      variants.push({ label: step.label, url: url(file), width: info.width, height: info.height, bytes: info.size })
      // The source is no bigger than this step: larger steps would be copies.
      if (step.side >= longest) break
    }
    variants.push({ label: 'orig', url: url(origFile), width, height, bytes: origBytes })
    const stats = await sharp(input).rotate().resize(64, 64, { fit: 'inside' }).stats()
    const media: Media = {
      id: mediaId,
      kind: 'image',
      name: cleanName(opts.name),
      width,
      height,
      bytes: origBytes,
      durationSec: null,
      source: opts.source ?? 'upload',
      parentId: opts.parentId ?? null,
      color: hex(stats.dominant),
      variants,
      createdAt: Date.now(),
    }
    return insertMedia(db, venueId, media, opts.meta)
  } catch (error) {
    await fsp.rm(folder, { recursive: true, force: true })
    throw error
  }
}

function run(command: string, args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'ignore'] })
    let out = ''
    child.stdout.on('data', (chunk) => (out += chunk))
    child.on('error', () => resolve(null))
    child.on('close', (code) => resolve(code === 0 ? out : null))
  })
}

/**
 * Stores a video as it is. When ffmpeg is installed we also read its size and
 * length and take a poster frame, which gets the same ladder as a picture.
 */
export async function ingestVideo(db: Db, venueId: string, file: string, mime: string, opts: IngestOptions): Promise<Media> {
  const mediaId = id('me')
  const folder = mediaFolder(venueId, mediaId)
  await fsp.mkdir(folder, { recursive: true })
  const origFile = `orig.${VIDEO_TYPES[mime] ?? 'mp4'}`
  await fsp.copyFile(file, path.join(folder, origFile))
  const url = (name: string) => `/media/${venueId}/${mediaId}/${name}`
  const bytes = (await fsp.stat(file)).size
  let width = 1920
  let height = 1080
  let durationSec: number | null = null
  const probe = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', file])
  if (probe) {
    try {
      const parsed = JSON.parse(probe) as { streams?: { width?: number; height?: number }[]; format?: { duration?: string } }
      width = parsed.streams?.[0]?.width ?? width
      height = parsed.streams?.[0]?.height ?? height
      durationSec = parsed.format?.duration ? Number(parsed.format.duration) : null
    } catch {
      // Keep the defaults: an unreadable probe must not lose the upload.
    }
  }
  const variants: MediaVariant[] = []
  const poster = path.join(folder, 'poster.png')
  const at = durationSec !== null && durationSec < 2 ? '0' : '1'
  if ((await run('ffmpeg', ['-y', '-v', 'error', '-ss', at, '-i', file, '-frames:v', '1', poster])) !== null && fs.existsSync(poster)) {
    for (const step of LADDER) {
      const info = await sharp(poster)
        .resize({ width: step.side, height: step.side, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: step.quality })
        .toFile(path.join(folder, `${step.label}.webp`))
      variants.push({ label: step.label, url: url(`${step.label}.webp`), width: info.width, height: info.height, bytes: info.size })
      if (step.side >= Math.max(width, height)) break
    }
    await fsp.rm(poster, { force: true })
  }
  variants.push({ label: 'orig', url: url(origFile), width, height, bytes })
  const media: Media = {
    id: mediaId,
    kind: 'video',
    name: cleanName(opts.name),
    width,
    height,
    bytes,
    durationSec,
    source: 'upload',
    parentId: null,
    color: null,
    variants,
    createdAt: Date.now(),
  }
  return insertMedia(db, venueId, media, opts.meta)
}

export interface EditInput {
  /** Crop box as fractions of the picture, 0 to 1. */
  crop?: { x: number; y: number; w: number; h: number }
  /** Shrink so the longest side is at most this many pixels. */
  maxSide?: number
  /** Quarter turns clockwise. */
  turns?: number
}

/** Crops, turns and resizes a stored picture into new bytes. The source stays. */
export async function editImage(source: string, edit: EditInput): Promise<Buffer> {
  let image = sharp(source).rotate()
  const meta = await sharp(source).metadata()
  const sideways = (meta.orientation ?? 1) >= 5
  let width = (sideways ? meta.height : meta.width) ?? 0
  let height = (sideways ? meta.width : meta.height) ?? 0
  if (edit.crop) {
    const clamp = (n: number) => Math.min(1, Math.max(0, n))
    const left = Math.round(clamp(edit.crop.x) * width)
    const top = Math.round(clamp(edit.crop.y) * height)
    const w = Math.max(1, Math.min(width - left, Math.round(clamp(edit.crop.w) * width)))
    const h = Math.max(1, Math.min(height - top, Math.round(clamp(edit.crop.h) * height)))
    // Bake the orientation in first, so the crop box means what the user saw.
    image = sharp(await image.toBuffer()).extract({ left, top, width: w, height: h })
    width = w
    height = h
  }
  const turns = (((edit.turns ?? 0) % 4) + 4) % 4
  if (turns) image = sharp(await image.toBuffer()).rotate(turns * 90)
  if (edit.maxSide && edit.maxSide < Math.max(width, height)) {
    image = sharp(await image.toBuffer()).resize({ width: edit.maxSide, height: edit.maxSide, fit: 'inside' })
  }
  return image.png().toBuffer()
}
