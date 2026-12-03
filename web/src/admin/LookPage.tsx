import {
  BACKGROUND_STYLES,
  FONTS,
  type FontId,
  type Job,
  LOGO_POSITIONS,
  type Look,
  type Slide,
  type Snapshot,
  TEMPLATES,
  resolveLook,
  slideConfig,
} from '@punters/shared'
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { act, toast, useVenue } from '../lib/store.ts'
import { pickUrl } from '../stage/Picture.tsx'
import { Button, Field, Segmented, Switch } from '../ui/kit.tsx'
import { MediaPicker, uploadFiles } from './MediaPicker.tsx'
import { useJob } from './MediaTools.tsx'
import { SlidePreview } from './Preview.tsx'

/** Colours offered at a click. Any other colour is one more click away. */
const PRESETS = ['#101216', '#1b130d', '#0f1a2e', '#17302a', '#3d1f3a', '#ffffff', '#f6f1e7', '#e6d6b8', '#ffd21f', '#f2b33d', '#ff6a2b', '#e4002b', '#d6336c', '#7c4dff', '#1f6f8b', '#2f6b3d']

const SAMPLES: { id: string; label: string; slide: (snap: Snapshot) => Partial<Slide> }[] = [
  { id: 'menu', label: 'Menu', slide: () => ({ layout: 'menu', config: {} }) },
  { id: 'cards', label: 'Photo cards', slide: () => ({ layout: 'cards', config: {} }) },
  {
    id: 'feature',
    label: 'Featured',
    slide: (snap) => ({ layout: 'feature', config: { itemId: (snap.items.find((i) => i.imageId && i.status === 'on') ?? snap.items.find((i) => i.status === 'on'))?.id ?? null, tagline: 'Try this' } }),
  },
  { id: 'message', label: 'Message', slide: () => ({ layout: 'message', config: { title: 'Quiz night', body: 'Thursdays from 8pm' } }) },
]

export function LookPage() {
  const snap = useVenue()
  // Changes show in the preview at once and are saved a moment later.
  const [draft, setDraft] = useState<Look>(snap.venue.look)
  const [sample, setSample] = useState('menu')
  const [portrait, setPortrait] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const dirty = useRef(false)
  useEffect(() => {
    if (!dirty.current) setDraft(snap.venue.look)
  }, [snap.venue.look])

  const change = (patch: Partial<Look>) => {
    const next = { ...draft, ...patch }
    setDraft(next)
    dirty.current = true
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      void act('look.update', next, (s) => ({ ...s, venue: { ...s.venue, look: next } })).then(() => (dirty.current = false))
    }, 250)
  }

  const resolved = resolveLook(draft)
  const chosen = SAMPLES.find((s) => s.id === sample)!.slide(snap)
  const slide: Slide = {
    id: 'look-sample',
    playlistId: '',
    position: 0,
    durationSec: 20,
    enabled: true,
    until: null,
    expiresAt: null,
    solo: false,
    layout: chosen.layout!,
    config: slideConfig(chosen.layout!, chosen.config) as Record<string, unknown>,
  }

  return (
    <>
      <div className="page-head">
        <h1>Look</h1>
      </div>
      <div className="look">
        <div className="look-stage">
          <div className="look-preview" data-portrait={portrait ? '' : undefined}>
            <SlidePreview snap={snap} slide={slide} portrait={portrait} look={draft} small={false} />
          </div>
          <div className="row-gap">
            <Segmented value={sample} onChange={setSample} options={SAMPLES.map((s) => ({ value: s.id, label: s.label }))} />
            <Segmented
              value={portrait ? 'p' : 'l'}
              onChange={(v) => setPortrait(v === 'p')}
              options={[
                { value: 'l', label: 'Wide TV' },
                { value: 'p', label: 'Tall TV' },
              ]}
            />
          </div>
          <p className="muted small">This is your real menu. Everything you change here changes on every screen.</p>
        </div>

        <div className="look-side">
          <Block title="Design">
            <div className="templates">
              {TEMPLATES.map((t) => {
                const head = FONTS.find((f) => f.id === t.headFont)!
                return (
                  <button
                    type="button"
                    key={t.id}
                    className="template"
                    data-on={draft.template === t.id ? '' : undefined}
                    title={t.hint}
                    style={{ '--t-bg': t.background, '--t-fg': t.text, '--t-accent': t.accent, fontFamily: head.family } as CSSProperties}
                    // A new design starts with its own colours and fonts.
                    onClick={() => change({ template: t.id, background: null, text: null, accent: null, line: null, headFont: null, bodyFont: null, lines: 'design' })}
                  >
                    <span>{t.name}</span>
                    <i />
                  </button>
                )
              })}
            </div>
          </Block>

          <Block title="Colours">
            <ColorRow label="Background" value={resolved.background} custom={draft.background !== null} onChange={(background) => change({ background })} />
            <ColorRow label="Text" value={resolved.text} custom={draft.text !== null} onChange={(text) => change({ text })} />
            <ColorRow label="Accent" value={resolved.accent} custom={draft.accent !== null} onChange={(accent) => change({ accent })} />
            <ColorRow label="Lines" value={draft.line ?? ''} custom={draft.line !== null} onChange={(line) => change({ line })} />
            <Field label="Divider lines">
              <Segmented
                value={draft.lines}
                onChange={(lines) => change({ lines })}
                options={[
                  { value: 'design', label: 'As designed' },
                  { value: 'none', label: 'None' },
                  { value: 'rows', label: 'Across' },
                  { value: 'columns', label: 'Down' },
                  { value: 'both', label: 'Both' },
                ]}
              />
            </Field>
          </Block>

          <Block title="Lettering">
            <FontRow label="Headings" value={resolved.headFont.id} onChange={(headFont) => change({ headFont })} />
            <FontRow label="Everything else" value={resolved.bodyFont.id} onChange={(bodyFont) => change({ bodyFont })} />
          </Block>

          <LogoBlock snap={snap} look={draft} change={change} />
          <BackgroundBlock snap={snap} look={draft} change={change} />

          <Block title="Page dots">
            <Switch checked={draft.dots} onChange={(dots) => change({ dots })} label="Show dots at the foot when a screen has more than one page" />
          </Block>
        </div>
      </div>
    </>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card card-pad">
      <h3 className="section-title">{title}</h3>
      <div className="fields">{children}</div>
    </section>
  )
}

/** A row of colour dots: click one and the preview changes. The last dot opens any colour. */
function ColorRow({ label, value, custom, onChange }: { label: string; value: string; custom: boolean; onChange: (value: string | null) => void }) {
  return (
    <div className="color-row">
      <span className="field-label">{label}</span>
      <div className="color-dots">
        {PRESETS.map((color) => (
          <button type="button" key={color} className="color-dot" style={{ background: color }} data-on={value.toLowerCase() === color ? '' : undefined} onClick={() => onChange(color)} aria-label={`${label} ${color}`} />
        ))}
        <label className="color-dot color-any" style={{ background: value || 'var(--sunk)' }} title="Any colour">
          <input type="color" value={value || '#888888'} onChange={(e) => onChange(e.target.value)} aria-label={`${label}: any colour`} />
        </label>
        {custom && (
          <button type="button" className="color-reset" onClick={() => onChange(null)} title="Back to the design's own colour">
            Reset
          </button>
        )}
      </div>
    </div>
  )
}

function FontRow({ label, value, onChange }: { label: string; value: FontId; onChange: (value: FontId) => void }) {
  return (
    <div className="font-row">
      <span className="field-label">{label}</span>
      <div className="font-list">
        {FONTS.map((font) => (
          <button type="button" key={font.id} className="font-chip" data-on={value === font.id ? '' : undefined} style={{ fontFamily: font.family }} onClick={() => onChange(font.id)}>
            {font.name}
          </button>
        ))}
      </div>
    </div>
  )
}

const POSITION_LABEL: Record<(typeof LOGO_POSITIONS)[number], string> = {
  none: 'Hide',
  'top-left': 'Top left',
  'top-center': 'Top middle',
  'top-right': 'Top right',
  'bottom-left': 'Bottom left',
  'bottom-right': 'Bottom right',
}

function LogoBlock({ snap, look, change }: { snap: Snapshot; look: Look; change: (patch: Partial<Look>) => void }) {
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const logo = snap.media.find((m) => m.id === look.logoId)
  const setLogo = async (mediaId: string) => {
    setBusy(true)
    const result = await act<{ notes: string[] }>('look.set_logo', { mediaId })
    setBusy(false)
    if (result) toast(['Logo ready.', ...result.notes].join(' '))
  }
  const uploadLogo = async (files: File[]) => {
    setBusy(true)
    const [added] = await uploadFiles(files.slice(0, 1), () => undefined)
    if (added) await setLogo(added.id)
    setBusy(false)
  }
  return (
    <Block title="Logo">
      <div className="logo-row">
        <div className="logo-box">{logo ? <img src={pickUrl(logo, 'sm')} alt="Your logo" /> : <span className="muted small">No logo yet</span>}</div>
        <div className="fields">
          <div className="row-gap">
            <Button icon="upload" busy={busy} onClick={() => file.current?.click()}>
              {logo ? 'Replace' : 'Upload your logo'}
            </Button>
            <Button variant="quiet" onClick={() => setPicking(true)}>
              From the library
            </Button>
            {logo && <Button variant="quiet" onClick={() => change({ logoId: null })}>Remove</Button>}
          </div>
          <p className="muted small">A PNG with a transparent background blends in best. Empty space is trimmed and oversized files are shrunk for you.</p>
        </div>
        <input ref={file} type="file" hidden accept="image/png,image/webp,image/jpeg,image/svg+xml" onChange={(e) => { void uploadLogo([...(e.target.files ?? [])]); e.target.value = '' }} />
      </div>
      {logo && (
        <>
          <Field label="Where it sits" hint="The same place on every slide.">
            <div className="pos-grid">
              {LOGO_POSITIONS.filter((p) => p !== 'none').map((position) => (
                <button type="button" key={position} className="pos" data-at={position} data-on={look.logoPosition === position ? '' : undefined} onClick={() => change({ logoPosition: position })} aria-label={POSITION_LABEL[position]} title={POSITION_LABEL[position]}>
                  <i />
                </button>
              ))}
            </div>
          </Field>
          <Field label="Size">
            <Segmented
              value={look.logoPosition === 'none' ? 'none' : look.logoSize}
              onChange={(v) => (v === 'none' ? change({ logoPosition: 'none' }) : change({ logoSize: v, logoPosition: look.logoPosition === 'none' ? 'top-right' : look.logoPosition }))}
              options={[
                { value: 's', label: 'Small' },
                { value: 'm', label: 'Medium' },
                { value: 'l', label: 'Large' },
                { value: 'none', label: 'Hidden' },
              ]}
            />
          </Field>
        </>
      )}
      {picking && <MediaPicker snap={snap} imagesOnly title="Choose your logo" onPick={(media) => { setPicking(false); void setLogo(media.id) }} onClose={() => setPicking(false)} />}
    </Block>
  )
}

function BackgroundBlock({ snap, look, change }: { snap: Snapshot; look: Look; change: (patch: Partial<Look>) => void }) {
  const [picking, setPicking] = useState(false)
  const [idea, setIdea] = useState('')
  const [jobId, setJobId] = useState<string | null>(null)
  const [drawing, setDrawing] = useState<string | null>(null)
  const job = useJob(snap, (j) => j.type === 'generate' && j.itemId === null, jobId)
  const background = snap.media.find((m) => m.id === look.backgroundId)
  // A generated background goes straight onto the screens when it is ready.
  useEffect(() => {
    if (jobId && job.result) {
      change({ backgroundId: job.result.id })
      setJobId(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, job.result?.id])
  const draw = async (style: string) => {
    setDrawing(style)
    await act('media.draw_background', { style, color: resolveLook(look).accent, tone: resolveLook(look).dark ? 'dark' : 'light', use: true })
    setDrawing(null)
  }
  const generate = async () => {
    const started = await act<Job>('ai.generate_background', { idea })
    if (started) setJobId(started.id)
  }
  return (
    <Block title="Background">
      <div className="row-gap">
        <div className="bg-now" style={{ backgroundImage: background ? `url(${pickUrl(background, 'thumb')})` : undefined }}>{!background && <span className="muted small">Plain colour</span>}</div>
        <Button icon="image" onClick={() => setPicking(true)}>
          Use your own picture
        </Button>
        {background && <Button variant="quiet" onClick={() => change({ backgroundId: null })}>Remove</Button>}
      </div>
      <Field label="Ready-made, in your accent colour">
        <div className="chips">
          {BACKGROUND_STYLES.map((style) => (
            <button type="button" key={style.id} className="chip-btn" disabled={drawing !== null} onClick={() => void draw(style.id)}>
              {drawing === style.id ? 'Drawing…' : style.name}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Or have one made" hint={snap.ai.images ? 'It follows your accent colour and takes its cue from your logo.' : 'Needs an image AI key. Add one in Settings.'}>
        <div className="row-gap">
          <input className="input bg-idea" value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Dark wood and hops, soft light" disabled={!snap.ai.images} />
          <Button icon="sparkle" disabled={!snap.ai.images || !idea.trim()} busy={job.running} onClick={() => void generate()}>
            Generate
          </Button>
        </div>
        {job.failed && <span className="error-text small">{job.failed}</span>}
      </Field>
      {background && (
        <Field label="How strongly it shows" hint="Lower it until the menu is easy to read.">
          <input className="range" type="range" min={0} max={90} step={5} value={90 - look.backgroundDim} onChange={(e) => change({ backgroundDim: 90 - Number(e.target.value) })} aria-label="How strongly the background shows" />
        </Field>
      )}
      {picking && <MediaPicker snap={snap} imagesOnly title="Choose a background" onPick={(media) => { change({ backgroundId: media.id }); setPicking(false) }} onClose={() => setPicking(false)} />}
    </Block>
  )
}
