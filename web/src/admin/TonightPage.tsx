import type { Job, Media, Slide } from '@punters/shared'
import { useRef, useState } from 'react'
import { act, toast, useVenue } from '../lib/store.ts'
import { pickUrl } from '../stage/Picture.tsx'
import { Button, Field, Input, Segmented } from '../ui/kit.tsx'
import { MediaPicker, uploadFiles } from './MediaPicker.tsx'
import { useJob } from './MediaTools.tsx'

const FUN = [
  { id: 'poster', name: 'Gig poster' },
  { id: 'cartoon', name: 'Cartoon' },
  { id: 'superhero', name: 'Superhero' },
  { id: 'royal', name: 'Royal portrait' },
  { id: 'astronaut', name: 'Astronaut' },
  { id: 'pirate', name: 'Pirate captain' },
  { id: 'pixel', name: 'Pixel art' },
  { id: 'film', name: 'Film star' },
]

/** The end of tonight: four in the morning, when even the late bars have closed. */
function endOfTonight(): number {
  const end = new Date()
  end.setHours(4, 0, 0, 0)
  if (end.getTime() <= Date.now()) end.setDate(end.getDate() + 1)
  return end.getTime()
}

/**
 * For the staff, on a phone: take a photo of a customer, have some fun with
 * it if they like, and put it on the screens for the evening.
 */
export function TonightPage() {
  const snap = useVenue()
  const [photoId, setPhotoId] = useState<string | null>(null)
  const [funId, setFunId] = useState<string | null>(null)
  const [useFun, setUseFun] = useState(false)
  const [jobId, setJobId] = useState<string | null>(null)
  const [custom, setCustom] = useState('')
  const [screens, setScreens] = useState<string[] | null>(null)
  const [until, setUntil] = useState<'tonight' | 'next'>('tonight')
  const [solo, setSolo] = useState(false)
  const [fit, setFit] = useState<'contain' | 'cover'>('contain')
  const [caption, setCaption] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [picking, setPicking] = useState(false)
  const camera = useRef<HTMLInputElement>(null)

  const photo = snap.media.find((m) => m.id === photoId)
  const job = useJob(snap, (j) => j.type === 'fun' && j.mediaId === photoId, jobId)
  const fun = jobId && job.result ? job.result : snap.media.find((m) => m.id === funId)
  const chosen: Media | undefined = useFun && fun ? fun : photo
  const targets = screens ?? snap.screens.map((s) => s.id)
  const endLabel = new Date(endOfTonight()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const up = snap.slides.filter((s) => s.until !== null)

  const take = async (files: File[]) => {
    const [added] = await uploadFiles(files.slice(0, 1), setProgress)
    if (added) choose(added)
  }
  const choose = (media: Media) => {
    setPhotoId(media.id)
    setFunId(null)
    setJobId(null)
    setUseFun(false)
  }
  const makeFun = async (style: string) => {
    if (!photo) return
    const started = await act<Job>('ai.fun_photo', { mediaId: photo.id, style, custom: style === 'custom' ? custom : '' })
    if (started) {
      setJobId(started.id)
      setUseFun(true)
    }
  }
  const show = async () => {
    if (!chosen) return
    const shown = await act<Slide[]>('spotlight.show', {
      mediaId: chosen.id,
      screenIds: targets,
      until,
      expiresAt: until === 'tonight' ? endOfTonight() : undefined,
      solo,
      fit,
      caption,
    })
    if (shown) {
      toast(until === 'tonight' ? `It is up until ${endLabel}.` : 'It is up until you put the next one on.')
      setPhotoId(null)
      setCaption('')
    }
  }

  if (snap.screens.length === 0) {
    return (
      <>
        <div className="page-head"><h1>Tonight</h1></div>
        <p className="muted">Add a screen first, then come back here to put a photo up for the evening.</p>
      </>
    )
  }
  return (
    <div className="tonight">
      <div className="page-head">
        <h1>Tonight</h1>
      </div>
      <p className="muted">Put a photo on the screens for now: a birthday, a quiz winner, a regular. The screens go back to normal by themselves.</p>

      {up.length > 0 && (
        <section className="card card-pad">
          <h3 className="section-title">Up now</h3>
          <div className="up-list">
            {up.map((slide) => {
              const media = snap.media.find((m) => m.id === (slide.config.pictures as { id: string | null }[] | undefined)?.[0]?.id)
              const where = snap.screens.filter((s) => s.playlistId === slide.playlistId).map((s) => s.name).join(', ')
              return (
                <div className="up-row" key={slide.id}>
                  {media && <img src={pickUrl(media, 'thumb')} alt="" />}
                  <span>
                    <b>{where}</b>
                    <span className="muted">{slide.until === 'tonight' && slide.expiresAt ? `Until ${new Date(slide.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Until the next one'}</span>
                  </span>
                  <Button small onClick={() => void act('slides.delete', { id: slide.id })}>
                    Take down
                  </Button>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <section className="card card-pad">
        <h3 className="section-title">The photo</h3>
        {photo ? (
          <div className="tonight-photo">
            <img src={pickUrl(chosen ?? photo, 'md')} alt="" />
            <Button small onClick={() => setPhotoId(null)}>
              Use a different photo
            </Button>
          </div>
        ) : (
          <div className="row-gap">
            <Button variant="primary" icon="camera" busy={progress !== null} onClick={() => camera.current?.click()}>
              Take a photo
            </Button>
            <Button icon="image" onClick={() => setPicking(true)}>
              Choose from the library
            </Button>
            <input ref={camera} type="file" hidden accept="image/*" capture="environment" onChange={(e) => { void take([...(e.target.files ?? [])]); e.target.value = '' }} />
          </div>
        )}
        <p className="muted small">Check they are happy to be on the screens before you put them up.</p>
      </section>

      {photo && snap.ai.images && (
        <section className="card card-pad">
          <h3 className="section-title">Have some fun with it, if they are up for it</h3>
          <div className="fields">
            <div className="chips">
              {FUN.map((style) => (
                <button type="button" key={style.id} className="chip-btn" disabled={job.running} onClick={() => void makeFun(style.id)}>
                  {style.name}
                </button>
              ))}
            </div>
            <div className="row-gap">
              <input className="input tonight-idea" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Or say what you want: “as a medieval knight”" />
              <Button disabled={!custom.trim() || job.running} onClick={() => void makeFun('custom')}>
                Try it
              </Button>
            </div>
            {job.running && (
              <p className="muted row-gap">
                <span className="spin" /> Making it. This takes up to a minute.
              </p>
            )}
            {job.failed && <p className="error-text">{job.failed}</p>}
            {fun && (
              <Segmented
                value={useFun ? 'fun' : 'plain'}
                onChange={(v) => setUseFun(v === 'fun')}
                options={[
                  { value: 'plain', label: 'Use the photo as it is' },
                  { value: 'fun', label: 'Use the fun one' },
                ]}
              />
            )}
          </div>
        </section>
      )}

      {photo && (
        <section className="card card-pad">
          <h3 className="section-title">Where and for how long</h3>
          <div className="fields">
            <Field label="Which screens">
              <div className="chips">
                {snap.screens.map((screen) => (
                  <button type="button" key={screen.id} className="chip-btn" data-on={targets.includes(screen.id) ? '' : undefined} onClick={() => setScreens(targets.includes(screen.id) ? targets.filter((id) => id !== screen.id) : [...targets, screen.id])}>
                    {screen.name}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="How long">
              <Segmented
                value={until}
                onChange={setUntil}
                options={[
                  { value: 'tonight', label: `Just for tonight (until ${endLabel})` },
                  { value: 'next', label: 'Until the next one' },
                ]}
              />
            </Field>
            <Field label="How it shows">
              <Segmented
                value={solo ? 'solo' : 'join'}
                onChange={(v) => setSolo(v === 'solo')}
                options={[
                  { value: 'join', label: 'Takes turns with the menu' },
                  { value: 'solo', label: 'Only this' },
                ]}
              />
            </Field>
            <Field label="The photo on the TV">
              <Segmented
                value={fit}
                onChange={setFit}
                options={[
                  { value: 'contain', label: 'Show all of it', title: 'The whole photo, with a border where the shapes differ' },
                  { value: 'cover', label: 'Fill the screen', title: 'Fills the TV. The edges of the photo are cropped.' },
                ]}
              />
            </Field>
            <Field label="Words across the foot (optional)">
              <Input value={caption} onCommit={setCaption} placeholder="Happy birthday Sam" />
            </Field>
            <div>
              <Button variant="primary" icon="tv" disabled={targets.length === 0 || job.running} onClick={() => void show()}>
                Put it on
              </Button>
            </div>
          </div>
        </section>
      )}
      {picking && <MediaPicker snap={snap} imagesOnly title="Choose a photo" onPick={(media) => { choose(media); setPicking(false) }} onClose={() => setPicking(false)} />}
    </div>
  )
}
