import type { Media, Snapshot } from '@punters/shared'
import { useRef, useState } from 'react'
import { upload } from '../lib/api.ts'
import { reload, toast } from '../lib/store.ts'
import { pickUrl } from '../stage/Picture.tsx'
import { Button, Dialog, Empty } from '../ui/kit.tsx'

/** Uploads files and reports anything that was turned away. */
export async function uploadFiles(files: File[], onProgress: (fraction: number | null) => void): Promise<Media[]> {
  if (files.length === 0) return []
  onProgress(0)
  try {
    const result = await upload(files, onProgress)
    for (const r of result.rejected) toast(`${r.name}: ${r.reason}`, 'error')
    await reload()
    return result.added
  } catch (error) {
    toast(error instanceof Error ? error.message : 'The upload failed.', 'error')
    return []
  } finally {
    onProgress(null)
  }
}

export function Thumb({ media }: { media: Media }) {
  const hasPoster = media.kind === 'image' || media.variants.some((v) => v.label !== 'orig')
  return (
    <span className="thumb-box">
      {hasPoster ? <img src={pickUrl(media, 'thumb')} alt="" loading="lazy" decoding="async" /> : <span className="thumb-video">Video</span>}
      {media.kind === 'video' && <i className="thumb-play" />}
    </span>
  )
}

interface Props {
  snap: Snapshot
  title?: string
  /** Leave videos out, for places that can only take a picture. */
  imagesOnly?: boolean
  onPick: (media: Media) => void
  onClose: () => void
}

/** Choose a picture from the library, or upload one on the spot. */
export function MediaPicker({ snap, title = 'Choose a picture', imagesOnly, onPick, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const list = snap.media.filter((m) => (!imagesOnly || m.kind === 'image') && m.name.toLowerCase().includes(query.toLowerCase()))
  const add = async (files: File[]) => {
    const added = await uploadFiles(files, setProgress)
    if (added.length === 1 && added[0]) {
      if (imagesOnly && added[0].kind !== 'image') toast('Choose an image for this field.', 'error')
      else onPick(added[0])
    }
  }
  return (
    <Dialog title={title} size="wide" onClose={onClose}>
      <div className="picker-bar">
        <input className="input" placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button variant="primary" icon="upload" busy={progress !== null} onClick={() => file.current?.click()}>
          {progress !== null ? `${Math.round(progress * 100)}%` : 'Upload'}
        </Button>
        <input ref={file} type="file" hidden multiple accept={imagesOnly ? 'image/*' : 'image/*,video/mp4,video/webm'} onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = '' }} />
      </div>
      {list.length === 0 ? (
        <Empty icon="image" title={snap.media.length === 0 ? 'No pictures yet' : 'Nothing by that name'}>
          <p>Upload a picture and it appears here.</p>
        </Empty>
      ) : (
        <div className="media-grid">
          {list.map((media) => (
            <button type="button" key={media.id} className="media-cell" onClick={() => onPick(media)}>
              <Thumb media={media} />
              <span className="media-name">{media.name}</span>
            </button>
          ))}
        </div>
      )}
    </Dialog>
  )
}
