import type { TvFeed } from '@punters/shared'
import { slidePictureIds } from '@punters/shared'
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { pickUrl } from '../stage/Picture.tsx'
import { Stage, type StageData } from '../stage/Stage.tsx'
import { usePlayback } from '../stage/usePlayback.ts'
import { outputNumber } from './identity.ts'
import { type Command, useFeed } from './useFeed.ts'
import './player.css'

/** The whole of what a TV runs. Open `/tv` once and leave it. */
export function Player() {
  const [identify, setIdentify] = useState(0)
  const onCommand = useCallback((command: Command) => {
    if (command.type === 'reload') location.reload()
    else setIdentify(Date.now() + command.seconds * 1000)
  }, [])
  const { feed, offsetMs, connected } = useFeed(onCommand)
  const viewport = useViewport()
  useHideCursor()

  useEffect(() => {
    if (!identify) return
    const timer = setTimeout(() => setIdentify(0), Math.max(0, identify - Date.now()))
    return () => clearTimeout(timer)
  }, [identify])

  if (!feed) return <div className="tv-wait">{connected ? '' : 'Connecting…'}</div>
  if (!feed.screen || !feed.venue) return <Pairing code={feed.code} connected={connected} />

  const turn = feed.screen.rotation
  const sideways = turn === 90 || turn === 270
  const portrait = sideways ? viewport.w > viewport.h : viewport.h > viewport.w
  // A TV mounted on its side: draw the picture turned, sized to the turned screen.
  const turned: CSSProperties = turn
    ? { width: sideways ? '100vh' : '100vw', height: sideways ? '100vw' : '100vh', transform: `translate(-50%, -50%) rotate(${turn}deg)`, top: '50%', left: '50%' }
    : { inset: 0 }
  return (
    <div className="tv" onDoubleClick={toggleFullscreen}>
      <div className="tv-turn" style={turned}>
        <Show feed={feed} offsetMs={offsetMs} portrait={portrait} />
        {identify > 0 && (
          <div className="tv-identify" style={{ '--hue': (feed.screen.position * 67) % 360 } as CSSProperties}>
            <b>{feed.screen.position + 1}</b>
            <span>{feed.screen.name}</span>
          </div>
        )}
      </div>
    </div>
  )
}

function Show({ feed, offsetMs, portrait }: { feed: TvFeed; offsetMs: number; portrait: boolean }) {
  const data: StageData = useMemo(
    () => ({ venue: feed.venue!, sections: feed.sections, items: feed.items, media: feed.media }),
    [feed.venue, feed.sections, feed.items, feed.media],
  )
  const playback = usePlayback({
    data,
    slides: feed.slides,
    playlist: feed.playlist,
    ordinal: feed.ordinal,
    count: feed.linkedCount,
    portrait,
    offsetMs,
  })
  usePreload(feed)
  const key = playback.frame ? `${playback.frame.slide.id}:${playback.frame.page}` : 'empty'
  // Keep the outgoing picture underneath while the new one fades in.
  const last = useRef({ key, frame: playback.frame })
  const [leaving, setLeaving] = useState<typeof last.current | null>(null)
  useEffect(() => {
    if (last.current.key === key) {
      last.current = { key, frame: playback.frame }
      return
    }
    setLeaving(last.current)
    last.current = { key, frame: playback.frame }
    const timer = setTimeout(() => setLeaving(null), 700)
    return () => clearTimeout(timer)
  }, [key, playback.frame])
  const dots = playback.rotating ? { index: playback.index, total: playback.frames.length } : undefined
  return (
    <div className="frames">
      {leaving && <Stage key={leaving.key} data={data} frame={leaving.frame} portrait={portrait} />}
      <Stage key={key} className="tv-enter" data={data} frame={playback.frame} portrait={portrait} dots={dots} />
    </div>
  )
}

/** Fetch every picture the slides use ahead of time, so a change never shows a blank. */
function usePreload(feed: TvFeed) {
  useEffect(() => {
    const ids = new Set(feed.slides.flatMap(slidePictureIds))
    for (const media of feed.media) {
      if (!ids.has(media.id) || media.kind !== 'image') continue
      const image = new Image()
      image.src = pickUrl(media, 'lg')
    }
  }, [feed.slides, feed.media])
}

function Pairing({ code, connected }: { code: string; connected: boolean }) {
  const output = outputNumber()
  const groups = [code.slice(0, 4), code.slice(4)]
  return (
    <div className="tv-pair" onDoubleClick={toggleFullscreen}>
      <div className="tv-pair-brand">Punters</div>
      <h1>Add this TV to your screens</h1>
      <div className="tv-code" aria-label={`Code ${code}`}>
        {groups.map((group, g) => (
          <div className="tv-code-group" key={g}>
            {[...group].map((char, i) => (
              <span key={i}>{char}</span>
            ))}
          </div>
        ))}
      </div>
      <p>
        In Punters, open <b>Screens</b>, choose <b>Add TV</b> and type this code.
      </p>
      <p className="tv-pair-foot">
        {connected ? `This TV will remember itself after a restart.` : 'Not connected. Trying again…'}
        {output > 1 ? ` Display ${output}.` : ''}
      </p>
      <OtherDisplays />
    </div>
  )
}

interface ScreenDetails {
  screens: { availLeft: number; availTop: number; availWidth: number; availHeight: number }[]
  currentScreen: unknown
}

/** On a computer driving several TVs, offer to open a window on each of the others. */
function OtherDisplays() {
  const [message, setMessage] = useState('')
  const api = (window as unknown as { getScreenDetails?: () => Promise<ScreenDetails> }).getScreenDetails
  if (!api || outputNumber() !== 1) return null
  const open = async () => {
    try {
      const details = await api.call(window)
      const others = details.screens.filter((s) => s !== details.currentScreen)
      if (others.length === 0) return setMessage('Only one display is connected to this computer.')
      others.forEach((s, i) => {
        window.open(`/tv?output=${i + 2}`, `punters-tv-${i + 2}`, `left=${s.availLeft},top=${s.availTop},width=${s.availWidth},height=${s.availHeight}`)
      })
      setMessage(`Opened ${others.length} more. Double-click each one to fill its display.`)
    } catch {
      setMessage('The browser did not allow that. Open this address in a window on each display instead, ending in ?output=2, ?output=3…')
    }
  }
  return (
    <div className="tv-pair-more">
      <button type="button" onClick={() => void open()}>
        This computer drives more than one TV
      </button>
      {message && <span>{message}</span>}
    </div>
  )
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen?.().catch(() => undefined)
}

function useViewport() {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight })
  useEffect(() => {
    const update = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return size
}

function useHideCursor() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const wake = () => {
      document.body.style.cursor = ''
      clearTimeout(timer)
      timer = setTimeout(() => (document.body.style.cursor = 'none'), 3000)
    }
    wake()
    window.addEventListener('mousemove', wake)
    return () => {
      window.removeEventListener('mousemove', wake)
      clearTimeout(timer)
      document.body.style.cursor = ''
    }
  }, [])
}
