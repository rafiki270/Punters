/**
 * Picture work that needs no AI service: it runs on the venue's own machine,
 * costs nothing and cannot invent anything that was not in the photo.
 */
import type { BackgroundStyle } from '@punters/shared'
import sharp from 'sharp'

/**
 * Tonal clean-up of a food or drink photo. `strength` runs 1 (a light touch)
 * to 5. Only light, colour and sharpness change; the dish is untouched.
 */
export async function enhanceLocal(input: string | Buffer, strength: number): Promise<Buffer> {
  const s = Math.min(5, Math.max(1, strength))
  const contrast = 1 + 0.035 * s
  // A little warmth reads as "freshly served"; cold casts read as stale.
  const warm = 0.012 * s
  let image = sharp(input).rotate()
  if (s >= 2) image = image.normalise({ lower: 1, upper: 99.5 })
  return image
    .linear(
      [contrast * (1 + warm), contrast, contrast * (1 - warm)],
      [-(128 * (contrast - 1)) + 2 * s, -(128 * (contrast - 1)) + 2 * s, -(128 * (contrast - 1)) + 2 * s],
    )
    .modulate({ brightness: 1 + 0.02 * s, saturation: 1 + 0.07 * s })
    .sharpen({ sigma: 0.5 + 0.18 * s })
    .png()
    .toBuffer()
}

/**
 * Fits a picture into the other orientation without losing any of it: the
 * whole picture sits in the middle over a blurred, darkened copy of itself.
 */
export async function reformatFill(input: string | Buffer, to: 'portrait' | 'landscape'): Promise<Buffer> {
  const meta = await sharp(input).rotate().toBuffer({ resolveWithObject: true })
  const longest = Math.min(2560, Math.max(1920, meta.info.width, meta.info.height))
  const width = to === 'landscape' ? longest : Math.round((longest * 9) / 16)
  const height = to === 'landscape' ? Math.round((longest * 9) / 16) : longest
  const backdrop = await sharp(meta.data)
    .resize({ width, height, fit: 'cover' })
    .blur(48)
    .modulate({ brightness: 0.55, saturation: 1.1 })
    .toBuffer()
  const front = await sharp(meta.data).resize({ width, height, fit: 'inside' }).toBuffer()
  return sharp(backdrop).composite([{ input: front, gravity: 'centre' }]).png().toBuffer()
}

// ---------- Built-in backgrounds ----------

interface Rgb {
  r: number
  g: number
  b: number
}

const parseHex = (hex: string): Rgb => ({
  r: parseInt(hex.slice(1, 3), 16),
  g: parseInt(hex.slice(3, 5), 16),
  b: parseInt(hex.slice(5, 7), 16),
})
const toHex = (c: Rgb) => '#' + [c.r, c.g, c.b].map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')).join('')
const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })

const W = 2560
const H = 1440

/**
 * Draws a background in the venue's colour. `tone` chooses a dark board
 * (light text on top) or a light one (dark text on top).
 */
export async function drawBackground(style: BackgroundStyle, color: string, tone: 'dark' | 'light'): Promise<Buffer> {
  const brand = parseHex(color)
  const ground: Rgb = tone === 'dark' ? { r: 10, g: 11, b: 14 } : { r: 250, g: 247, b: 240 }
  // The base keeps a hint of the brand colour; the accents carry more of it.
  const base = toHex(mix(ground, brand, tone === 'dark' ? 0.14 : 0.08))
  const soft = toHex(mix(ground, brand, tone === 'dark' ? 0.3 : 0.18))
  const strong = toHex(mix(ground, brand, tone === 'dark' ? 0.55 : 0.35))
  const noise = (opacity: number, freq = 0.9) =>
    `<filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="7"/>
     <feColorMatrix values="0 0 0 0 ${tone === 'dark' ? 1 : 0}  0 0 0 0 ${tone === 'dark' ? 1 : 0}  0 0 0 0 ${tone === 'dark' ? 1 : 0}  0 0 0 ${opacity} 0"/></filter>
     <rect width="${W}" height="${H}" filter="url(#n)"/>`
  const bodies: Record<BackgroundStyle, string> = {
    glow: `<defs>
        <radialGradient id="a" cx="12%" cy="8%" r="70%"><stop offset="0" stop-color="${strong}"/><stop offset="1" stop-color="${base}" stop-opacity="0"/></radialGradient>
        <radialGradient id="b" cx="92%" cy="96%" r="60%"><stop offset="0" stop-color="${soft}"/><stop offset="1" stop-color="${base}" stop-opacity="0"/></radialGradient>
      </defs><rect width="${W}" height="${H}" fill="url(#a)"/><rect width="${W}" height="${H}" fill="url(#b)"/>${noise(0.05)}`,
    spotlight: `<defs><radialGradient id="a" cx="50%" cy="38%" r="62%"><stop offset="0" stop-color="${strong}"/><stop offset="0.55" stop-color="${soft}" stop-opacity="0.5"/><stop offset="1" stop-color="${base}" stop-opacity="0"/></radialGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#a)"/>${noise(0.05)}`,
    grain: `<rect width="${W}" height="${H}" fill="${soft}" opacity="0.35"/>${noise(0.14, 0.7)}`,
    stripes: `<defs><pattern id="p" width="120" height="120" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="60" height="120" fill="${soft}" opacity="0.55"/></pattern></defs>
      <rect width="${W}" height="${H}" fill="url(#p)"/>${noise(0.04)}`,
    dots: `<defs><pattern id="p" width="56" height="56" patternUnits="userSpaceOnUse"><circle cx="28" cy="28" r="5" fill="${strong}" opacity="0.6"/></pattern>
      <radialGradient id="v" cx="50%" cy="50%" r="75%"><stop offset="0.4" stop-color="${base}" stop-opacity="0"/><stop offset="1" stop-color="${base}"/></radialGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#p)"/><rect width="${W}" height="${H}" fill="url(#v)"/>`,
    waves: [0, 1, 2, 3]
      .map((i) => {
        const y = H * (0.58 + i * 0.11)
        const amp = 70 - i * 10
        const d = `M0 ${y} C ${W * 0.2} ${y - amp}, ${W * 0.35} ${y + amp}, ${W * 0.5} ${y} S ${W * 0.8} ${y - amp}, ${W} ${y} V ${H} H 0 Z`
        return `<path d="${d}" fill="${i % 2 ? soft : strong}" opacity="${0.35 + i * 0.12}"/>`
      })
      .join(''),
    boards: `<defs><pattern id="p" width="320" height="${H}" patternUnits="userSpaceOnUse"><rect width="320" height="${H}" fill="${soft}" opacity="0.4"/><rect x="316" width="4" height="${H}" fill="${base}"/></pattern>
      <filter id="g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.6" numOctaves="3" seed="3"/>
      <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${tone === 'dark' ? 0.55 : 0.18} 0"/></filter></defs>
      <rect width="${W}" height="${H}" fill="url(#p)"/><rect width="${W}" height="${H}" filter="url(#g)"/>`,
    tiles: `<defs><pattern id="p" width="240" height="120" patternUnits="userSpaceOnUse">
        <rect width="240" height="120" fill="${soft}" opacity="0.4"/>
        <path d="M0 0H240M0 60H240M0 0V60M120 60V120M240 0V60" stroke="${base}" stroke-width="8" fill="none"/></pattern></defs>
      <rect width="${W}" height="${H}" fill="url(#p)"/>${noise(0.06)}`,
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${base}"/>${bodies[style]}</svg>`
  return sharp(Buffer.from(svg)).png().toBuffer()
}

export interface PreparedLogo {
  data: Buffer
  /** What was done and what to know, in plain words for the person who uploaded it. */
  notes: string[]
}

/** Longest side a logo is kept at. Plenty for a 4K screen; small enough to load at once. */
const LOGO_MAX = 1200
const LOGO_SMALL = 240

/**
 * Gets a logo ready for a TV: trims the empty space around it, shrinks one
 * that is far larger than needed, and keeps its transparency untouched.
 */
export async function prepareLogo(input: string | Buffer): Promise<PreparedLogo> {
  const notes: string[] = []
  const upright = await sharp(input).rotate().png().toBuffer({ resolveWithObject: true })
  let data = upright.data
  let { width, height } = upright.info
  try {
    const trimmed = await sharp(data).trim({ threshold: 12 }).png().toBuffer({ resolveWithObject: true })
    if (trimmed.info.width * trimmed.info.height < width * height * 0.97) {
      data = trimmed.data
      width = trimmed.info.width
      height = trimmed.info.height
      notes.push('Trimmed the empty space around it.')
    }
  } catch {
    // Nothing to trim (a logo that fills its canvas): keep it as it is.
  }
  const longest = Math.max(width, height)
  if (longest > LOGO_MAX) {
    data = await sharp(data).resize({ width: LOGO_MAX, height: LOGO_MAX, fit: 'inside' }).png().toBuffer()
    notes.push(`Shrunk from ${longest} to ${LOGO_MAX} pixels: it loads faster and looks the same.`)
  } else if (longest < LOGO_SMALL) {
    notes.push(`This logo is small (${longest} pixels). It may look soft on a TV; a larger file will be sharper.`)
  }
  const stats = await sharp(data).stats()
  if (stats.isOpaque) notes.push('It has a solid background, so it will sit in a box. A PNG with a transparent background blends in.')
  return { data, notes }
}
