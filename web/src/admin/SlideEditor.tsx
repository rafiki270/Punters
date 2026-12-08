import {
  editablePanels, panelRects, type PanelsConfig,
  ARRANGEMENT_COUNT,
  type Arrangement,
  DESIGNS,
  type Picture,
  type Slide,
  type Snapshot,
  designOf,
  slideConfig,
} from '@punters/shared'
import { type ReactNode, useState } from 'react'
import { act } from '../lib/store.ts'
import { Button, Dialog, Field, Input, Segmented, Switch } from '../ui/kit.tsx'
import { PanelEditor } from './PanelEditor.tsx'
import { DesignPicker } from './DesignPicker.tsx'
import { MediaPicker, Thumb } from './MediaPicker.tsx'
import { SlidePreview, useSlideFrames } from './Preview.tsx'

interface Props {
  snap: Snapshot
  slide: Slide
  portrait: boolean
  onClose: () => void
}

type Config = Record<string, any>

/** The slide on the left, exactly as the TV will draw it; its settings on the right. Every change shows at once. */
export function SlideEditor({ snap, slide, portrait, onClose }: Props) {
  const [selectedPanel, selectPanel] = useState(0)
  const [page, setPage] = useState(0)
  const [choosing, setChoosing] = useState(false)
  const config = slideConfig(slide.layout, slide.config) as Config
  const panels = slide.layout === 'panels' ? config as PanelsConfig : null
  const frames = useSlideFrames(snap, slide, portrait)
  const design = designOf(slide)

  /** Saves part of the slide and redraws the preview without waiting for the server. */
  const update = (patch: Partial<Pick<Slide, 'layout' | 'durationSec' | 'enabled'>> & { config?: Config }) =>
    void act('slides.update', { id: slide.id, ...patch }, (s) => ({
      ...s,
      slides: s.slides.map((x) =>
        x.id === slide.id
          ? { ...x, ...patch, config: slideConfig(patch.layout ?? x.layout, { ...x.config, ...(patch.config ?? {}) }) as Config }
          : x,
      ),
    }))
  const set = (patch: Config) => update({ config: patch })

  const changeDesign = (designId: string) => {
    const preset = snap.savedDesigns?.find(d => d.id === designId)
    if (preset) {
      update({ layout: preset.layout, config: preset.config })
      setChoosing(false)
      selectPanel(0)
      setPage(0)
      return
    }
    const next = DESIGNS.find((d) => d.id === designId)!
    if (next.layout === 'panels') {
      const old = editablePanels(slide, portrait)
      const fresh = slideConfig('panels', next.config)
      const panels = fresh.panels.map((p, i) => old.panels[i] ?? p)
      update({ layout: 'panels', config: { ...fresh, panels, pictures: fresh.pictures.map((p, i) => old.pictures[i] ?? p) } })
      setChoosing(false)
      selectPanel(0)
      setPage(0)
      return
    }
    // Pictures already chosen move into the new layout's picture areas.
    const had: Picture[] = config.pictures ?? []
    const pictures = (next.config.pictures as Picture[] | undefined)?.map((area, i) => ({ ...area, id: had[i]?.id ?? null, fit: had[i]?.fit ?? area.fit }))
    update({ layout: next.layout, config: { ...next.config, ...(pictures ? { pictures } : {}) } })
    setChoosing(false)
    setPage(0)
  }

  return (
    <Dialog title={design.name} size="full" onClose={onClose}>
      <div className="editor">
        <div className="editor-stage">
          <div className="editor-preview" data-portrait={portrait ? '' : undefined}>
            <SlidePreview snap={snap} slide={slide} portrait={portrait} page={page} editing small={false} />
            {panels && panelRects(panels.shape, panels.share).map((rect, index) => (
              <button type="button" key={rect.label} className="panel-hit" aria-label={`Edit ${rect.label.toLowerCase()} panel`}
                style={{ left: `${100 * rect.x}%`, top: `${100 * rect.y}%`, width: `${100 * rect.w}%`, height: `${100 * rect.h}%` }}
                onClick={(event) => {
                  selectPanel(index)
                  event.currentTarget.closest('.editor')?.querySelector('.panel-content')?.scrollIntoView({ block: 'nearest' })
                }} />
            ))}
          </div>
          {frames.length > 1 && (
            <div className="row-gap editor-pages">
              <Button small icon="prev" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)} />
              <span className="muted">
                Page {Math.min(page, frames.length - 1) + 1} of {frames.length}
              </span>
              <Button small icon="next" aria-label="Next page" disabled={page >= frames.length - 1} onClick={() => setPage(page + 1)} />
            </div>
          )}
        </div>

        <div className="editor-side">
          <Group title="Layout">
            <Button onClick={() => setChoosing(true)}>Change layout</Button>
            {(slide.layout === 'menu-media' || slide.layout === 'pictures') &&
              <Button onClick={() => update({ layout: 'panels', config: editablePanels(slide, portrait) })}>Edit individual panels</Button>}
          </Group>

          {slide.layout === 'panels' && <PanelEditor snap={snap} config={config as PanelsConfig} selected={selectedPanel} select={selectPanel} set={set} pages={frames[0]?.panels?.[selectedPanel]?.pages.length ?? 1} seconds={slide.durationSec} font={frames[0]?.panels?.[selectedPanel]?.font ?? 30} autoFont={frames[0]?.panels?.[selectedPanel]?.autoFont ?? 30} />}
          {(slide.layout === 'menu' || slide.layout === 'menu-media') && <MenuControls snap={snap} config={config} set={set} pages={frames.length} font={frames[0]?.menu?.font ?? 30} autoFont={frames[0]?.menu?.autoFont ?? 30} seconds={slide.durationSec} />}
          {slide.layout === 'menu-media' && (
            <Group title="Pictures beside the menu">
              <Field label="Where">
                <Segmented
                  value={config.side}
                  onChange={(side) => set({ side })}
                  options={[
                    { value: 'left', label: 'Left' },
                    { value: 'right', label: 'Right' },
                    { value: 'top', label: 'Above' },
                    { value: 'bottom', label: 'Below' },
                  ]}
                />
              </Field>
              <Field label="How much of the screen">
                <Segmented
                  value={config.share}
                  onChange={(share) => set({ share })}
                  options={[
                    { value: 33, label: 'A third' },
                    { value: 40, label: 'Two fifths' },
                    { value: 50, label: 'Half' },
                  ]}
                />
              </Field>
              <Field label="How many">
                <Segmented
                  value={config.pictures.length}
                  onChange={(n: number) => set({ pictures: Array.from({ length: n }, (_, i) => config.pictures[i] ?? { id: null, fit: 'cover' }) })}
                  options={[
                    { value: 1, label: 'One' },
                    { value: 2, label: 'Two' },
                  ]}
                />
              </Field>
              <PictureAreas snap={snap} pictures={config.pictures} onChange={(pictures) => set({ pictures })} />
            </Group>
          )}
          {slide.layout === 'cards' && <CardsControls snap={snap} config={config} set={set} pages={frames.length} columns={frames[0]?.cards?.columns ?? 4} />}
          {slide.layout === 'feature' && (
            <Group title="Featured item">
              <Field label="Which item">
                <select className="input" value={config.itemId ?? ''} onChange={(e) => set({ itemId: e.target.value || null })}>
                  <option value="">Choose…</option>
                  {snap.sections.map((section) => (
                    <optgroup key={section.id} label={section.name}>
                      {snap.items.filter((i) => i.sectionId === section.id).map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </Field>
              <Field label="A line above the name" hint="Such as “Beer of the week”. Leave empty for none.">
                <Input value={config.tagline} onCommit={(tagline) => set({ tagline })} />
              </Field>
            </Group>
          )}
          {slide.layout === 'media' && (
            <Group title="Picture">
              <PictureAreas snap={snap} pictures={config.pictures} onChange={(pictures) => set({ pictures })} />
              <Field label="Words across the foot" hint="Such as “Happy birthday Sam”. Leave empty for none.">
                <Input value={config.caption} onCommit={(caption) => set({ caption })} />
              </Field>
              <Switch checked={config.logo} onChange={(logo) => set({ logo })} label="Show your logo over it" />
            </Group>
          )}
          {slide.layout === 'pictures' && (
            <Group title="Pictures">
              <Field label="Arrangement">
                <Segmented
                  value={config.arrange as Arrangement}
                  onChange={(arrange) =>
                    set({ arrange, pictures: Array.from({ length: ARRANGEMENT_COUNT[arrange] }, (_, i) => config.pictures[i] ?? { id: null, fit: config.pictures[0]?.fit ?? 'cover' }) })
                  }
                  options={[
                    { value: 'side', label: 'Two across' },
                    { value: 'stack', label: 'Two stacked' },
                    { value: 'three', label: 'Three' },
                    { value: 'big-left', label: 'One big, two small' },
                    { value: 'grid', label: 'Four' },
                  ]}
                />
              </Field>
              <PictureAreas snap={snap} pictures={config.pictures} onChange={(pictures) => set({ pictures })} />
              <Switch checked={config.logo} onChange={(logo) => set({ logo })} label="Show your logo over them" />
            </Group>
          )}
          {slide.layout === 'message' && (
            <Group title="Message">
              <Field label="Headline">
                <Input value={config.title} onCommit={(title) => set({ title })} placeholder="Quiz night" />
              </Field>
              <Field label="A few words">
                <Input multiline value={config.body} onCommit={(body) => set({ body })} placeholder="Thursdays from 8pm" />
              </Field>
              <Field label="Picture behind the words (optional)">
                <PictureAreas snap={snap} pictures={config.pictures.length ? config.pictures : [{ id: null, fit: 'cover' }]} onChange={(pictures) => set({ pictures: pictures.filter((p) => p.id) })} />
              </Field>
            </Group>
          )}

          <Group title="When it shows">
            <Field label="Stays up for" hint="Only matters when the screen has more than one slide or page.">
              <div className="row-gap">
                <Input className="input-short" type="number" inputMode="numeric" value={String(slide.durationSec)} onCommit={(v) => update({ durationSec: Math.min(3600, Math.max(3, Math.round(Number(v) || 20))) })} ariaLabel="Seconds" />
                <span className="muted">seconds</span>
              </div>
            </Field>
            <Switch checked={slide.enabled} onChange={(enabled) => update({ enabled })} label="Show this slide" />
          </Group>

          <div className="row-gap editor-end">
            <Button icon="copy" onClick={() => void act('slides.duplicate', { id: slide.id }).then(onClose)}>
              Duplicate
            </Button>
            <Button variant="danger" icon="trash" onClick={() => void act('slides.delete', { id: slide.id }).then(onClose)}>
              Delete slide
            </Button>
          </div>
        </div>
      </div>
      {choosing && <DesignPicker snap={snap} portrait={portrait} current={design.id} onPick={changeDesign} onClose={() => setChoosing(false)} />}
    </Dialog>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="group">
      <h3 className="section-title">{title}</h3>
      <div className="fields">{children}</div>
    </section>
  )
}

/** Which sections a list shows: the whole menu, or the ones ticked. */
export function Sections({ snap, value, onChange }: { snap: Snapshot; value: 'all' | string[]; onChange: (value: 'all' | string[]) => void }) {
  const all = value === 'all'
  const picked = all ? snap.sections.map((s) => s.id) : value
  return (
    <Field label="What to list" hint="The whole menu, or pick one or more sections.">
      <div className="chips">
        <button type="button" className="chip-btn" data-on={all ? '' : undefined} onClick={() => onChange('all')}>
          Whole menu
        </button>
        {snap.sections.map((section) => (
          <button
            type="button"
            key={section.id}
            className="chip-btn"
            data-on={!all && picked.includes(section.id) ? '' : undefined}
            onClick={() => {
              const next = all ? [section.id] : picked.includes(section.id) ? picked.filter((id) => id !== section.id) : [...picked, section.id]
              onChange(next.length === 0 ? 'all' : next)
            }}
          >
            {section.name}
          </button>
        ))}
      </div>
    </Field>
  )
}

function fitNote(pages: number, seconds: number, percent: number | null): string {
  const size = percent === null ? '' : ` Text is ${percent}% of the fit-to-screen size.`
  if (pages <= 1) return (percent === null ? 'Everything fits on one page.' : 'Fits on one page.') + size
  const why = percent === null ? ', because this much will not fit one page at a readable size' : ''
  return `${pages} pages. The screen turns the page every ${seconds} seconds${why}.${size}`
}

export function MenuControls({ snap, config, set, pages, font, autoFont, seconds }: { snap: Snapshot; config: Config; set: (patch: Config) => void; pages: number; font: number; autoFont: number; seconds: number }) {
  const manual = config.size !== 'auto'
  const percent = manual ? Math.round((font / autoFont) * 100) : null
  return (
    <Group title="Menu">
      <Sections snap={snap} value={config.sections} onChange={(sections) => set({ sections })} />
      <Field label="Text size" hint={fitNote(pages, seconds, percent)}>
        <div className="row-gap">
          <Button onClick={() => set({ size: Math.max(8, Math.round((font / 1.12) * 10) / 10) })}>Smaller</Button>
          <Button variant={manual ? 'plain' : 'primary'} onClick={() => set({ size: 'auto' })} title="The biggest text at which everything fits one page">
            Fit to screen
          </Button>
          <Button onClick={() => set({ size: Math.min(62, Math.round(font * 1.12 * 10) / 10) })}>Bigger</Button>
        </div>
      </Field>
      <Field label="Columns">
        <Segmented
          value={config.columns}
          onChange={(columns) => set({ columns })}
          options={[
            { value: 'auto', label: 'Auto' },
            { value: 1, label: '1' },
            { value: 2, label: '2' },
            { value: 3, label: '3' },
            { value: 4, label: '4' },
          ]}
        />
      </Field>
      <Switch checked={config.details} onChange={(details) => set({ details })} label="Show descriptions and drink details" />
      <Switch checked={config.photos} onChange={(photos) => set({ photos })} label="Small photos beside items that have one" />
      <Field label="Heading across the top (optional)">
        <Input value={config.title} onCommit={(title) => set({ title })} placeholder="Such as “Today’s menu”" />
      </Field>
    </Group>
  )
}

function CardsControls({ snap, config, set, pages, columns }: { snap: Snapshot; config: Config; set: (patch: Config) => void; pages: number; columns: number }) {
  return (
    <Group title="Photo cards">
      <Sections snap={snap} value={config.sections} onChange={(sections) => set({ sections })} />
      <Field label="Card size" hint={pages > 1 ? `${pages} pages of cards.` : 'Every card fits on one page.'}>
        <div className="row-gap">
          <Button onClick={() => set({ size: columns + 1 })}>Smaller</Button>
          <Button variant={config.size === 'auto' ? 'primary' : 'plain'} onClick={() => set({ size: 'auto' })}>
            Fit to screen
          </Button>
          <Button onClick={() => set({ size: Math.max(1, columns - 1) })}>Bigger</Button>
        </div>
      </Field>
      <Field label="Heading across the top (optional)">
        <Input value={config.title} onCommit={(title) => set({ title })} />
      </Field>
    </Group>
  )
}

/** One row per picture area: choose the picture, and whether it fills the area or fits inside it. */
export function PictureAreas({ snap, pictures, onChange }: { snap: Snapshot; pictures: Picture[]; onChange: (pictures: Picture[]) => void }) {
  const [picking, setPicking] = useState<number | null>(null)
  const change = (index: number, patch: Partial<Picture>) => onChange(pictures.map((p, i) => (i === index ? { ...p, ...patch } : p)))
  return (
    <div className="areas">
      {pictures.map((area, index) => {
        const media = snap.media.find((m) => m.id === area.id)
        return (
          <div className="area-row" key={index}>
            <button type="button" className="area-pick" onClick={() => setPicking(index)}>
              {media ? <Thumb media={media} /> : <span className="area-empty">Choose</span>}
            </button>
            <div className="area-controls">
              <b>{pictures.length > 1 ? `Picture ${index + 1}` : 'Picture'}</b>
              <Segmented
                ariaLabel="How the picture is scaled"
                value={area.fit}
                onChange={(fit) => change(index, { fit })}
                options={[
                  { value: 'cover', label: 'Fill', title: 'Fills the area. Anything that overflows is cropped.' },
                  { value: 'contain', label: 'Fit', title: 'Shows the whole picture inside the area.' },
                ]}
              />
            </div>
            {media && <Button small variant="quiet" icon="close" aria-label="Clear" title="Clear" onClick={() => change(index, { id: null })} />}
          </div>
        )
      })}
      {picking !== null && (
        <MediaPicker
          snap={snap}
          title="Choose a picture or video"
          onPick={(media) => {
            change(picking, { id: media.id })
            setPicking(null)
          }}
          onClose={() => setPicking(null)}
        />
      )}
    </div>
  )
}
