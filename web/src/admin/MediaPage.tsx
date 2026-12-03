import type { Media, Snapshot } from '@punters/shared'
import { useEffect, useRef, useState } from 'react'
import { rpc } from '../lib/api.ts'
import { act, toast, useVenue } from '../lib/store.ts'
import { origUrl, pickUrl } from '../stage/Picture.tsx'
import { Button, Confirm, Dialog, Empty, Input, Segmented } from '../ui/kit.tsx'
import { Thumb, uploadFiles } from './MediaPicker.tsx'
import { CropDialog, EnhanceDialog, ReformatDialog } from './MediaTools.tsx'

type Filter = 'all' | 'pictures' | 'videos' | 'made'

const SOURCE_LABEL: Record<Media['source'], string> = {
  upload: 'Uploaded',
  edit: 'Cropped or resized here',
  enhance: 'Made to look better here',
  reformat: 'Reshaped here',
  generate: 'Generated here',
  fun: 'Fun version made here',
}

const kb = (bytes: number) => (bytes > 900_000 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

export function MediaPage() {
  const snap = useVenue()
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const list = snap.media.filter(
    (m) =>
      m.name.toLowerCase().includes(query.toLowerCase()) &&
      (filter === 'all' || (filter === 'pictures' && m.kind === 'image') || (filter === 'videos' && m.kind === 'video') || (filter === 'made' && m.source !== 'upload')),
  )
  const opened = snap.media.find((m) => m.id === open)
  const working = new Set(snap.jobs.filter((j) => j.status === 'running' && j.mediaId).map((j) => j.mediaId))
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); void uploadFiles([...e.dataTransfer.files], setProgress) }}
    >
      <div className="page-head">
        <h1>Media</h1>
        <Button variant="primary" icon="upload" busy={progress !== null} onClick={() => file.current?.click()}>
          {progress !== null ? `Uploading ${Math.round(progress * 100)}%` : 'Upload'}
        </Button>
        <input ref={file} type="file" hidden multiple accept="image/*,video/mp4,video/webm" onChange={(e) => { void uploadFiles([...(e.target.files ?? [])], setProgress); e.target.value = '' }} />
      </div>
      {snap.media.length === 0 ? (
        <Empty icon="image" title="Your pictures and videos live here">
          <p>Posters, photos of your food and drinks, your logo. Drop files anywhere on this page, or press Upload. Each one is stored once and shrunk copies are made for it, so lists and TVs load quickly.</p>
        </Empty>
      ) : (
        <>
          <div className="picker-bar">
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: `All (${snap.media.length})` },
                { value: 'pictures', label: 'Pictures' },
                { value: 'videos', label: 'Videos' },
                { value: 'made', label: 'Made here' },
              ]}
            />
            <input className="input" placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="media-grid">
            {list.map((media) => (
              <button type="button" key={media.id} className="media-cell" onClick={() => setOpen(media.id)}>
                <Thumb media={media} />
                {working.has(media.id) && <span className="media-busy"><span className="spin" /></span>}
                <span className="media-name">{media.name}</span>
                <span className="media-size muted">
                  {media.width} × {media.height}
                </span>
              </button>
            ))}
          </div>
          {list.length === 0 && <p className="muted">Nothing matches.</p>}
        </>
      )}
      {over && <div className="drop-veil">Drop to upload</div>}
      {opened && <MediaDetail snap={snap} media={opened} onClose={() => setOpen(null)} />}
    </div>
  )
}

function MediaDetail({ snap, media, onClose }: { snap: Snapshot; media: Media; onClose: () => void }) {
  const [tool, setTool] = useState<'crop' | 'enhance' | 'reformat' | 'delete' | null>(null)
  const [usedIn, setUsedIn] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void rpc<{ usedIn: string[] }>('media.usage', { id: media.id }).then((r) => setUsedIn(r.usedIn)).catch(() => setUsedIn([]))
  }, [media.id, snap.slides, snap.items, snap.venue.look])
  const thumb = media.variants.find((v) => v.label === 'thumb')
  const tv = media.variants.find((v) => v.label === 'lg') ?? media.variants.find((v) => v.label === 'md')
  const image = media.kind === 'image'
  const parent = snap.media.find((m) => m.id === media.parentId)
  const asLogo = async () => {
    setBusy(true)
    const result = await act<{ notes: string[] }>('look.set_logo', { mediaId: media.id })
    setBusy(false)
    if (result) toast(['It is now your logo.', ...result.notes].join(' '))
  }
  return (
    <Dialog title={media.name} size="wide" onClose={onClose}>
      <div className="detail">
        <div className="detail-view">
          {image ? <img src={pickUrl(media, 'md')} alt="" /> : <video src={origUrl(media)} poster={media.variants.length > 1 ? pickUrl(media, 'md') : undefined} controls muted playsInline />}
        </div>
        <div className="fields">
          <label className="field">
            <span className="field-label">Name</span>
            <Input value={media.name} onCommit={(name) => name.trim() && void act('media.rename', { id: media.id, name })} />
          </label>
          <div className="facts">
            <span>
              {media.width} × {media.height} pixels{media.durationSec ? ` · ${Math.round(media.durationSec)} seconds` : ''}
            </span>
            <span>
              Original {kb(media.bytes)}
              {thumb && tv ? `. Loads as ${kb(thumb.bytes)} in lists and ${kb(tv.bytes)} on a TV.` : ''}
            </span>
            <span>
              {SOURCE_LABEL[media.source]}
              {parent ? ` from “${parent.name}”` : ''}
            </span>
            <span>{usedIn === null ? '' : usedIn.length === 0 ? 'Not used anywhere yet.' : `Used in: ${usedIn.join(', ')}.`}</span>
          </div>
          {image && (
            <div className="tool-list">
              <Button icon="crop" onClick={() => setTool('crop')}>Crop and resize</Button>
              <Button icon="wand" onClick={() => setTool('enhance')}>Make it look better</Button>
              <Button icon="rotate" onClick={() => setTool('reformat')}>
                Make a {media.width >= media.height ? 'portrait' : 'landscape'} version
              </Button>
              <Button icon="sparkle" busy={busy} onClick={() => void asLogo()}>Use as your logo</Button>
              <Button icon="palette" onClick={() => void act('look.update', { backgroundId: media.id }).then(() => toast('It is now the background of your screens.'))}>
                Use as the background
              </Button>
            </div>
          )}
          <div className="row-gap">
            <a className="btn btn-plain" href={origUrl(media)} download>
              Download the original
            </a>
            <Button variant="danger" icon="trash" onClick={() => setTool('delete')}>
              Delete
            </Button>
          </div>
        </div>
      </div>
      {tool === 'crop' && <CropDialog media={media} onClose={() => setTool(null)} />}
      {tool === 'enhance' && <EnhanceDialog snap={snap} media={media} onClose={() => setTool(null)} />}
      {tool === 'reformat' && <ReformatDialog snap={snap} media={media} onClose={() => setTool(null)} />}
      {tool === 'delete' && (
        <Confirm
          title={`Delete ${media.name}?`}
          body={usedIn && usedIn.length > 0 ? `It is used in: ${usedIn.join(', ')}. Those places will be left without a picture.` : 'It is removed for good.'}
          action="Delete"
          onConfirm={() => { void act('media.delete', { id: media.id }); onClose() }}
          onClose={() => setTool(null)}
        />
      )}
    </Dialog>
  )
}
