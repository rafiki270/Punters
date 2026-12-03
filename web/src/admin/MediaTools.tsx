import type { Job, Media, Snapshot } from '@punters/shared'
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react'
import { act } from '../lib/store.ts'
import { pickUrl } from '../stage/Picture.tsx'
import { Button, Dialog, Field, Segmented, Switch } from '../ui/kit.tsx'

/** Follows background picture work so the place that started it can show progress and the result. */
export function useJob(snap: Snapshot, match: (job: Job) => boolean, startedId?: string | null) {
  const jobs = snap.jobs.filter(match)
  const job = startedId ? jobs.find((j) => j.id === startedId) : jobs[0]
  return {
    running: job?.status === 'running',
    failed: job?.status === 'failed' ? job.error : null,
    result: job?.status === 'done' ? snap.media.find((m) => m.id === job.resultMediaId) : undefined,
  }
}

/** What each step does with an image model: light, colour and background. */
const AI_LEVELS = [
  { name: 'Light touch', does: 'Colour and brightness corrected. Nothing else changes.' },
  { name: 'Balanced', does: 'Even light, balanced colour.' },
  { name: 'Polished', does: 'Softer shadows and a calmer background.' },
  { name: 'Appetising', does: 'Fresh, rich colour on a clean surface.' },
  { name: 'Showcase', does: 'Lit like a professional food photo.' },
]
/** What each step does on this machine alone: light, colour and sharpness only. */
const LOCAL_LEVELS = [
  { name: 'Light touch', does: 'A little brighter and warmer.' },
  { name: 'Balanced', does: 'Brighter, with the colour evened out.' },
  { name: 'Polished', does: 'Brighter, richer colour, a little sharper.' },
  { name: 'Appetising', does: 'Warm, rich and crisp.' },
  { name: 'Showcase', does: 'As bright and rich as it goes without looking false.' },
]

interface EnhanceProps {
  snap: Snapshot
  media: Media
  /** Called when the person chooses the better picture. */
  onUse?: (media: Media) => void
  useLabel?: string
  onClose: () => void
}

/** Before and after, side by side, with a scale for how far to go. */
export function EnhanceDialog({ snap, media, onUse, useLabel = 'Use the new one', onClose }: EnhanceProps) {
  const [level, setLevel] = useState(3)
  const [jobId, setJobId] = useState<string | null>(null)
  const job = useJob(snap, (j) => j.type === 'enhance' && j.mediaId === media.id, jobId)
  const chosen = (snap.ai.images ? AI_LEVELS : LOCAL_LEVELS)[level - 1]!
  const run = async () => {
    const started = await act<Job>('ai.enhance_photo', { mediaId: media.id, strength: level })
    if (started) setJobId(started.id)
  }
  const result = jobId ? job.result : undefined
  return (
    <Dialog
      title="Make it look better"
      size="wide"
      onClose={onClose}
      footer={
        <>
          {result && onUse && (
            <Button variant="primary" icon="check" onClick={() => { onUse(result); onClose() }}>
              {useLabel}
            </Button>
          )}
          {result && <Button onClick={onClose}>{onUse ? 'Keep both, change nothing' : 'Done. It is in your library'}</Button>}
          <Button variant={result ? 'plain' : 'primary'} icon="wand" busy={job.running} onClick={() => void run()}>
            {result ? 'Try again at this setting' : 'Make it better'}
          </Button>
        </>
      }
    >
      <div className="compare">
        <figure>
          <img src={pickUrl(media, 'md')} alt="" />
          <figcaption>Yours</figcaption>
        </figure>
        <figure data-busy={job.running ? '' : undefined}>
          {result ? <img src={pickUrl(result, 'md')} alt="" /> : <div className="compare-wait">{job.running ? <><span className="spin" /> Working on it…</> : 'The better version appears here'}</div>}
          <figcaption>Better</figcaption>
        </figure>
      </div>
      {job.failed && <p className="error-text">{job.failed}</p>}
      <Field label={`How much: ${chosen.name}`} hint={chosen.does}>
        <input className="range" type="range" min={1} max={5} step={1} value={level} onChange={(e) => setLevel(Number(e.target.value))} aria-label="How much to improve the photo" />
        <div className="range-ends">
          <span>Light touch</span>
          <span>Showcase</span>
        </div>
      </Field>
      <p className="muted small">
        {snap.ai.images
          ? 'It stays your real dish: same food, same portion, same plate. Only the light, colour and background change.'
          : 'This corrects light, colour and sharpness. With an image AI key (Settings) it can also tidy the background.'}
      </p>
    </Dialog>
  )
}

/** Landscape to portrait or back, keeping everything in the graphic. */
export function ReformatDialog({ snap, media, onClose }: { snap: Snapshot; media: Media; onClose: () => void }) {
  const to = media.width >= media.height ? 'portrait' : 'landscape'
  const [how, setHow] = useState<'rearrange' | 'fill'>(snap.ai.images ? 'rearrange' : 'fill')
  const [jobId, setJobId] = useState<string | null>(null)
  const job = useJob(snap, (j) => j.type === 'reformat' && j.mediaId === media.id, jobId)
  const result = jobId ? job.result : undefined
  const run = async () => {
    const started = await act<Job>('ai.reformat', { mediaId: media.id, to, how })
    if (started) setJobId(started.id)
  }
  return (
    <Dialog
      title={`Make a ${to} version`}
      size="wide"
      onClose={onClose}
      footer={
        <>
          {result && <Button onClick={onClose}>Done. It is in your library</Button>}
          <Button variant={result ? 'plain' : 'primary'} icon="shapes" busy={job.running} onClick={() => void run()}>
            {result ? 'Try again' : `Make it ${to}`}
          </Button>
        </>
      }
    >
      <div className="compare">
        <figure>
          <img src={pickUrl(media, 'md')} alt="" />
          <figcaption>Yours</figcaption>
        </figure>
        <figure>
          {result ? <img src={pickUrl(result, 'md')} alt="" /> : <div className="compare-wait">{job.running ? <><span className="spin" /> Working on it…</> : `The ${to} version appears here`}</div>}
          <figcaption>{to === 'portrait' ? 'Portrait' : 'Landscape'}</figcaption>
        </figure>
      </div>
      {job.failed && <p className="error-text">{job.failed}</p>}
      <Field label="How">
        <div className="choice-list">
          <button type="button" className="choice" data-on={how === 'rearrange' ? '' : undefined} disabled={!snap.ai.images} onClick={() => setHow('rearrange')}>
            <b>Rearrange it</b>
            <span>{snap.ai.images ? 'The text, logos and pictures are laid out again for the new shape. Nothing is left out.' : 'Needs an image AI key. Add one in Settings.'}</span>
          </button>
          <button type="button" className="choice" data-on={how === 'fill' ? '' : undefined} onClick={() => setHow('fill')}>
            <b>Fit it with soft edges</b>
            <span>The whole graphic, untouched, over a blurred copy of itself. Works without AI.</span>
          </button>
        </div>
      </Field>
    </Dialog>
  )
}

const SHAPES: { label: string; ratio: number | null }[] = [
  { label: 'Free', ratio: null },
  { label: 'TV (16:9)', ratio: 16 / 9 },
  { label: 'Tall TV (9:16)', ratio: 9 / 16 },
  { label: 'Square', ratio: 1 },
  { label: 'Photo (4:3)', ratio: 4 / 3 },
]

const SIZES = [
  { value: 0, label: 'Keep its size' },
  { value: 3840, label: '4K TV' },
  { value: 1920, label: 'HD TV' },
  { value: 1280, label: 'Small' },
]

interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** Crop by dragging, to a TV shape if wanted, and shrink a file that is larger than any screen. */
export function CropDialog({ media, onUse, onClose }: { media: Media; onUse?: (media: Media) => void; onClose: () => void }) {
  const [box, setBox] = useState<Box>({ x: 0, y: 0, w: 1, h: 1 })
  const [ratio, setRatio] = useState<number | null>(null)
  const [maxSide, setMaxSide] = useState(0)
  const [turns, setTurns] = useState(0)
  const [busy, setBusy] = useState(false)
  const [replace, setReplace] = useState(true)
  const frame = useRef<HTMLDivElement>(null)
  const aspect = media.width / media.height

  // Snap the box to the chosen shape, as large as fits, centred where it was.
  useEffect(() => {
    if (ratio === null) return
    const wanted = ratio / aspect
    let w = 1
    let h = 1 / wanted
    if (h > 1) {
      h = 1
      w = wanted
    }
    setBox((b) => {
      const cx = b.x + b.w / 2
      const cy = b.y + b.h / 2
      return { w, h, x: Math.min(1 - w, Math.max(0, cx - w / 2)), y: Math.min(1 - h, Math.max(0, cy - h / 2)) }
    })
  }, [ratio, aspect])

  const drag = (mode: 'move' | 'size') => (event: ReactPointerEvent) => {
    event.preventDefault()
    event.stopPropagation()
    const rect = frame.current!.getBoundingClientRect()
    const start = { x: event.clientX, y: event.clientY, box }
    const move = (e: PointerEvent) => {
      const dx = (e.clientX - start.x) / rect.width
      const dy = (e.clientY - start.y) / rect.height
      if (mode === 'move') {
        setBox({ ...start.box, x: Math.min(1 - start.box.w, Math.max(0, start.box.x + dx)), y: Math.min(1 - start.box.h, Math.max(0, start.box.y + dy)) })
        return
      }
      let w = Math.min(1 - start.box.x, Math.max(0.08, start.box.w + dx))
      let h = Math.min(1 - start.box.y, Math.max(0.08, start.box.h + dy))
      if (ratio !== null) {
        h = (w * aspect) / ratio
        if (start.box.y + h > 1) {
          h = 1 - start.box.y
          w = (h * ratio) / aspect
        }
      }
      setBox({ ...start.box, w, h })
    }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
  }

  const whole = box.w > 0.995 && box.h > 0.995
  const pixels = { w: Math.round(media.width * box.w), h: Math.round(media.height * box.h) }
  const save = async () => {
    setBusy(true)
    const made = await act<Media>('media.edit', { id: media.id, crop: whole ? undefined : box, turns: turns || undefined, maxSide: maxSide || undefined })
    setBusy(false)
    if (made && replace && onUse) onUse(made)
    onClose()
  }
  return (
    <Dialog
      title="Crop and resize"
      size="wide"
      onClose={onClose}
      footer={
        <Button variant="primary" icon="check" busy={busy} disabled={whole && !turns && !maxSide} onClick={() => void save()}>
          Save as a new picture
        </Button>
      }
    >
      <div className="crop">
        <div className="crop-frame" ref={frame} style={{ aspectRatio: `${media.width} / ${media.height}` }}>
          <img src={pickUrl(media, 'lg')} alt="" draggable={false} />
          <div className="crop-box" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} onPointerDown={drag('move')}>
            <i onPointerDown={drag('size')} />
          </div>
        </div>
      </div>
      <div className="fields">
        <Field label="Shape" hint="Drag the box to move it; drag its corner to resize.">
          <Segmented value={ratio ?? 0} onChange={(v) => setRatio(v === 0 ? null : v)} options={SHAPES.map((s) => ({ value: s.ratio ?? 0, label: s.label }))} />
        </Field>
        <Field label="Size" hint={`The crop is ${pixels.w} × ${pixels.h} pixels.${Math.max(pixels.w, pixels.h) < 1000 ? ' That is small for a full-screen picture; it may look soft.' : ''}`}>
          <Segmented value={maxSide} onChange={setMaxSide} options={SIZES} />
        </Field>
        <div className="row-gap">
          <Button icon="rotate" onClick={() => setTurns((turns + 1) % 4)}>
            Turn it{turns ? ` (${turns * 90}°)` : ''}
          </Button>
          <span className="muted small">Your original is kept. The result is saved beside it.</span>
        </div>
        {onUse && <Switch checked={replace} onChange={setReplace} label="Use the result wherever the original is used now" />}
      </div>
    </Dialog>
  )
}
