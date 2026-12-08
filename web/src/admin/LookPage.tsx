import {
  BACKGROUND_STYLES,
  FONTS,
  type FontId,
  type Job,
  LOGO_POSITIONS,
  type Look,
  type Media,
  type Slide,
  type Snapshot,
  TEMPLATES,
  contrast,
  resolveLook,
  slideConfig,
  templateInfo,
} from '@punters/shared'
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { act, toast, useVenue } from '../lib/store.ts'
import { pickUrl } from '../stage/Picture.tsx'
import { Button, Field, Segmented, Switch } from '../ui/kit.tsx'
import { MediaPicker, uploadFiles } from './MediaPicker.tsx'
import { useJob } from './MediaTools.tsx'
import { SaveDesign, type DesignSource } from './SaveDesign.tsx'
import { SlidePreview } from './Preview.tsx'

type Role = 'background' | 'text' | 'accent' | 'line'

/** A few colours that suit each job, a click away. The rest sit behind "More". */
const SUGGESTED: Record<Role, string[]> = {
  background: ['#101216', '#1b130d', '#0f1a2e', '#17302a', '#ffffff', '#f6f1e7', '#ffd21f', '#ffe3ec'],
  text: ['#ffffff', '#f6ead8', '#f3eedd', '#161616', '#2a2420', '#16283a'],
  accent: ['#f2b33d', '#ff6a2b', '#e4002b', '#d6336c', '#7c4dff', '#1f6f8b', '#2f6b3d', '#161616'],
  line: ['#ffffff', '#8b8377', '#161616', '#f2b33d', '#e4002b', '#1f6f8b'],
}
const MORE = ['#000000', '#3d1f3a', '#17110f', '#1d2a26', '#e6d6b8', '#e8eef2', '#fdf3e1', '#f7f6f2', '#e8a13a', '#f6d46b', '#d5a94e', '#ff4fa3', '#d7261e', '#b4532a', '#52c4a2', '#2f6bd8']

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

/** A look being tried out survives a visit to another page, until it is put on the screens or dropped. */
let trying: Look | null = null

export function LookPage() {
  const snap = useVenue()
  const saved = snap.venue.look
  const [draft, setDraft] = useState<Look>(trying ?? saved)
  const [sample, setSample] = useState('menu')
  const [portrait, setPortrait] = useState(false)
  const [busy, setBusy] = useState(false)
  const [designId, setDesignId] = useState('')
  const [source, setSource] = useState<DesignSource | null>(null)
  const preset = snap.savedDesigns?.find(d => d.id === designId)
  const changed = JSON.stringify(draft) !== JSON.stringify(saved)

  // Nothing here touches the TVs until "Put it on the screens": a manager can
  // try fifteen designs in the middle of service and the pub sees none of it.
  const change = (patch: Partial<Look>) => {
    const next = { ...draft, ...patch }
    trying = next
    setDraft(next)
  }
  const apply = async () => {
    setBusy(true)
    await act('look.update', draft, (s) => ({ ...s, venue: { ...s.venue, look: draft } }))
    trying = null
    setBusy(false)
    toast('Your screens have the new look.')
  }
  const drop = () => {
    trying = null
    setDraft(saved)
    setDesignId('')
    if (sample === 'saved') setSample('menu')
  }

  const resolved = resolveLook(draft)
  const design = templateInfo(draft.template)
  const chosen = sample === 'saved' && preset ? preset : (SAMPLES.find(s => s.id === sample) ?? SAMPLES[0]!).slide(snap)
  const page = sample === 'saved' ? preset?.page ?? 0 : 0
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
        <Button onClick={() => setSource({ snap, slide, page, look: draft, portrait, name: preset?.name ?? snap.venue.name })}>Save design</Button>
        {changed && (
          <>
            <span className="muted">Not on your screens yet.</span>
            <Button icon="undo" onClick={drop}>
              Go back
            </Button>
            <Button variant="primary" icon="tv" busy={busy} onClick={() => void apply()}>
              Put it on the screens
            </Button>
          </>
        )}
      </div>
      {source && <SaveDesign source={source} onClose={() => setSource(null)} />}
      <div className="look">
        <div className="look-stage">
          <div className="look-preview" data-portrait={portrait ? '' : undefined}>
            <SlidePreview snap={snap} slide={slide} page={page} portrait={portrait} look={draft} small={false} />
          </div>
          <div className="row-gap">
            <Segmented value={sample} onChange={setSample} options={[...(preset ? [{ value: 'saved', label: 'Saved layout' }] : []), ...SAMPLES.map(s => ({ value: s.id, label: s.label }))]} />
            <Segmented
              value={portrait ? 'p' : 'l'}
              onChange={(v) => setPortrait(v === 'p')}
              options={[
                { value: 'l', label: 'Wide TV' },
                { value: 'p', label: 'Tall TV' },
              ]}
            />
          </div>
          <p className="muted small">Your real menu, in the look you are trying.</p>
        </div>

        <div className="look-side">
          <Block title="Design">
            <div className="templates">
              {(snap.savedDesigns ?? []).map(d => {
                const thumb = snap.media.find(m => m.id === d.id)
                return <button className="template saved-template" type="button" key={d.id}
                  data-on={designId === d.id ? '' : undefined} onClick={() => {
                    setDesignId(d.id); setSample('saved'); setPortrait(d.portrait); change(d.look)
                  }}>
                  {thumb && <img src={pickUrl(thumb, 'thumb')} alt="" />}<span>{d.name}</span>
                </button>
              })}
              {TEMPLATES.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  className="template"
                  data-on={!preset && draft.template === t.id ? '' : undefined}
                  title={t.hint}
                  style={{ '--t-bg': t.background, '--t-fg': t.text, '--t-accent': t.accent, fontFamily: FONTS.find((f) => f.id === t.headFont)!.family } as CSSProperties}
                  // A new design starts with its own colours and fonts.
                  onClick={() => { setDesignId(''); if (sample === 'saved') setSample('menu'); change({ template: t.id, background: null, text: null, accent: null, line: null, headFont: null, bodyFont: null, lines: 'design' }) }}
                >
                  <span>{t.name}</span>
                  <i />
                </button>
              ))}
            </div>
          </Block>

          <Block title="Colours">
            <ColorRow role="background" label="Background" value={resolved.background} own={design.background} custom={draft.background !== null} onChange={(background) => change({ background })} />
            <ColorRow role="text" label="Text" value={resolved.text} own={design.text} custom={draft.text !== null} onChange={(text) => change({ text })} />
            {contrast(resolved.text, resolved.background) < 3 && <p className="error-text small">Hard to read: the text is too close to the background.</p>}
            <ColorRow role="accent" label="Accent" value={resolved.accent} own={design.accent} custom={draft.accent !== null} onChange={(accent) => change({ accent })} />
            {contrast(resolved.accent, resolved.background) < 1.6 && <p className="error-text small">The accent barely shows against this background.</p>}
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
            {draft.lines !== 'none' && <ColorRow role="line" label="Line colour" value={draft.line ?? ''} own="" custom={draft.line !== null} onChange={(line) => change({ line })} />}
          </Block>

          <Block title="Lettering">
            <FontRow label="Headings" value={resolved.headFont.id} own={design.headFont} onChange={(headFont) => change({ headFont })} />
            <FontRow label="Everything else" value={resolved.bodyFont.id} own={design.bodyFont} onChange={(bodyFont) => change({ bodyFont })} />
          </Block>

          <LogoBlock snap={snap} look={draft} background={resolved.background} change={change} />
          <BackgroundBlock snap={snap} look={draft} change={change} />

          <Block title="Page dots">
            <Switch checked={draft.dots} onChange={(dots) => change({ dots })} label="Dots at the foot of the screen show which page is up" />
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

interface ColorProps {
  role: Role
  label: string
  /** The colour in force, or "" when there is none of its own. */
  value: string
  /** The design's own colour for this job. */
  own: string
  custom: boolean
  onChange: (value: string | null) => void
}

/** Click a dot and the preview changes. "More" opens the wider palette; the last dot is any colour at all. */
function ColorRow({ role, label, value, own, custom, onChange }: ColorProps) {
  const [more, setMore] = useState(false)
  const dots = [...new Set([own, ...SUGGESTED[role], ...(more ? MORE : [])].filter(Boolean).map((c) => c.toLowerCase()))]
  const current = value.toLowerCase()
  // A colour picked from "any colour" shows as its own dot, so it is clear what is chosen.
  if (current && !dots.includes(current)) dots.push(current)
  return (
    <div className="color-row">
      <span className="field-label">{label}</span>
      <div className="color-dots">
        {dots.map((color) => (
          <button type="button" key={color} className="color-dot" style={{ background: color }} data-on={current === color ? '' : undefined} onClick={() => onChange(color)} aria-label={`${label} ${color}`} />
        ))}
        <label className="color-dot color-any" title="Any colour">
          <input type="color" value={current || '#888888'} onChange={(e) => onChange(e.target.value)} aria-label={`${label}: any colour`} />
        </label>
        <button type="button" className="color-reset" onClick={() => setMore(!more)}>
          {more ? 'Fewer' : 'More'}
        </button>
        {custom && (
          <button type="button" className="color-reset" onClick={() => onChange(null)} title="Back to the design's own">
            Reset
          </button>
        )}
      </div>
    </div>
  )
}

const COMMON: FontId[] = ['inter', 'oswald', 'bebas', 'fraunces', 'playfair', 'caveat-brush']

function FontRow({ label, value, own, onChange }: { label: string; value: FontId; own: FontId; onChange: (value: FontId) => void }) {
  const [more, setMore] = useState(false)
  const short = [...new Set([own, value, ...COMMON])]
  const list = more ? FONTS : FONTS.filter((f) => short.includes(f.id)).sort((a, b) => short.indexOf(a.id) - short.indexOf(b.id))
  return (
    <div className="font-row">
      <span className="field-label">{label}</span>
      <div className="font-list">
        {list.map((font) => (
          <button type="button" key={font.id} className="font-chip" data-on={value === font.id ? '' : undefined} style={{ fontFamily: font.family }} onClick={() => onChange(font.id)}>
            {font.name}
          </button>
        ))}
        <button type="button" className="color-reset" onClick={() => setMore(!more)}>
          {more ? 'Fewer' : `All ${FONTS.length}`}
        </button>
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

function LogoBlock({ snap, look, background, change }: { snap: Snapshot; look: Look; background: string; change: (patch: Partial<Look>) => void }) {
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const logo = snap.media.find((m) => m.id === look.logoId)
  // The logo is made ready for a TV (trimmed, shrunk, transparency kept) and tried in the preview first.
  const setLogo = async (mediaId: string) => {
    setBusy(true)
    const result = await act<{ logo: Media; notes: string[] }>('look.set_logo', { mediaId, use: false })
    setBusy(false)
    if (!result) return
    change({ logoId: result.logo.id, logoPosition: look.logoPosition === 'none' ? 'top-right' : look.logoPosition })
    if (result.notes.length > 0) toast(result.notes.join(' '))
  }
  const uploadLogo = async (files: File[]) => {
    const [added] = await uploadFiles(files.slice(0, 1), () => undefined)
    if (added) await setLogo(added.id)
  }
  const faint = logo?.color && look.logoPlate === 'none' && contrast(logo.color, background) < 1.7
  return (
    <Block title="Logo">
      <div className="logo-row">
        <div className="logo-box" style={{ background }}>
          {logo ? <img src={pickUrl(logo, 'sm')} alt="Your logo" /> : <span className="small">No logo yet</span>}
        </div>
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
          <p className="muted small">A PNG with a transparent background blends in best. Empty space around it is trimmed, and a very large file is shrunk.</p>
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
          <Field label="Behind the logo" hint={faint ? 'Your logo is close to the background colour and may be hard to see. A plate behind it fixes that.' : undefined}>
            <Segmented
              value={look.logoPlate}
              onChange={(logoPlate) => change({ logoPlate })}
              options={[
                { value: 'none', label: 'Nothing' },
                { value: 'dark', label: 'Dark plate' },
                { value: 'light', label: 'Light plate' },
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
  const resolved = resolveLook(look)
  // A generated background goes into the preview when it is ready.
  useEffect(() => {
    if (jobId && job.result) {
      change({ backgroundId: job.result.id })
      setJobId(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, job.result?.id])
  const draw = async (style: string) => {
    setDrawing(style)
    const made = await act<Media>('media.draw_background', { style, color: resolved.accent, tone: resolved.dark ? 'dark' : 'light' })
    setDrawing(null)
    if (made) change({ backgroundId: made.id })
  }
  const generate = async () => {
    const started = await act<Job>('ai.generate_background', { idea })
    if (started) setJobId(started.id)
  }
  return (
    <Block title="Background">
      <div className="row-gap">
        <div className="bg-now" style={{ backgroundColor: resolved.background, backgroundImage: background ? `url(${pickUrl(background, 'thumb')})` : undefined }} />
        <Button icon="image" onClick={() => setPicking(true)}>
          Use your own picture
        </Button>
        {background && <Button variant="quiet" onClick={() => change({ backgroundId: null })}>Plain colour</Button>}
      </div>
      <Field label="Ready-made, drawn in your accent colour">
        <div className="chips">
          {BACKGROUND_STYLES.map((style) => (
            <button type="button" key={style.id} className="chip-btn" disabled={drawing !== null} onClick={() => void draw(style.id)}>
              {drawing === style.id ? 'Drawing…' : style.name}
            </button>
          ))}
        </div>
      </Field>
      {snap.ai.images ? (
        <Field label="Or have one made from your colours and logo" hint="Say what you would like to see. It follows your accent colour and takes its cue from your logo.">
          <div className="row-gap">
            <input className="input bg-idea" value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Dark wood and hops, soft light" />
            <Button icon="wand" disabled={!idea.trim()} busy={job.running} onClick={() => void generate()}>
              Generate
            </Button>
          </div>
          {job.failed && <span className="error-text small">{job.failed}</span>}
        </Field>
      ) : (
        <p className="muted small">With an image AI key (Settings), Punters can also make a background from your colours and logo.</p>
      )}
      {background && (
        <Field label="How strongly it shows" hint="Turn it down until the menu is easy to read.">
          <input className="range" type="range" min={0} max={90} step={5} value={90 - look.backgroundDim} onChange={(e) => change({ backgroundDim: 90 - Number(e.target.value) })} aria-label="How strongly the background shows" />
        </Field>
      )}
      {picking && <MediaPicker snap={snap} imagesOnly title="Choose a background" onPick={(media) => { change({ backgroundId: media.id }); setPicking(false) }} onClose={() => setPicking(false)} />}
    </Block>
  )
}
