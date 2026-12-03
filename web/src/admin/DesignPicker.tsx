import { type Slide, type Snapshot, DESIGNS, slideConfig } from '@punters/shared'
import { Dialog } from '../ui/kit.tsx'
import { pickUrl } from '../stage/Picture.tsx'
import { SlidePreview } from './Preview.tsx'

interface Props {
  snap: Snapshot
  portrait: boolean
  /** The design in use, when changing an existing slide's layout. */
  current?: string
  onPick: (designId: string) => void
  onClose: () => void
}

/** Every layout, drawn with the venue's own menu and look rather than as a diagram. */
export function DesignPicker({ snap, portrait, current, onPick, onClose }: Props) {
  // A photo from the library fills the picture areas, so layouts are shown as they will look.
  // Never the logo or the background: those are not what a picture area is for.
  const look = snap.venue.look
  const logoSource = snap.media.find((m) => m.id === look.logoId)?.parentId
  const usable = snap.media.filter((m) => m.kind === 'image' && m.id !== look.logoId && m.id !== look.backgroundId && m.id !== logoSource)
  const onItems = new Set(snap.items.map((i) => i.imageId))
  const sample = (usable.find((m) => !onItems.has(m.id)) ?? usable[0])?.id ?? null
  const featured = snap.items.find((i) => i.imageId && i.status === 'on') ?? snap.items.find((i) => i.status === 'on')
  return (
    <Dialog title="Choose a layout" size="wide" onClose={onClose}>
      <div className="designs">
        {(snap.savedDesigns ?? []).map(d => {
          const thumb = snap.media.find(m => m.id === d.id)
          return <button type="button" key={d.id} className="design" onClick={() => onPick(d.id)}>
            <div className="design-thumb">{thumb && <img className="saved-layout-thumb" src={pickUrl(thumb, 'sm')} alt="" />}</div>
            <b>{d.name}</b>
          </button>
        })}
        {DESIGNS.map((design) => {
          const config = { ...design.config } as Record<string, unknown>
          if (Array.isArray(config.pictures) && sample) config.pictures = (config.pictures as { fit: string }[]).map((p) => ({ ...p, id: sample }))
          if (design.layout === 'media') config.pictures = [{ id: sample, fit: 'cover' }]
          if (design.layout === 'feature') config.itemId = featured?.id ?? null
          if (design.layout === 'message') Object.assign(config, { title: 'Quiz night', body: 'Thursdays from 8pm' })
          const slide: Slide = {
            id: `design-${design.id}`,
            playlistId: '',
            position: 0,
            layout: design.layout,
            config: slideConfig(design.layout, config) as Record<string, unknown>,
            durationSec: 20,
            enabled: true,
            until: null,
            expiresAt: null,
            solo: false,
          }
          return (
            <button type="button" key={design.id} className="design" data-on={current === design.id ? '' : undefined} onClick={() => onPick(design.id)}>
              <div className="design-thumb">
                <SlidePreview snap={snap} slide={slide} portrait={portrait} editing />
              </div>
              <b>{design.name}</b>
              {design.hint && <span>{design.hint}</span>}
            </button>
          )
        })}
      </div>
    </Dialog>
  )
}
