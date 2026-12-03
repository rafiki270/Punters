import { type Frame, type Look, type Screen, type Slide, type Snapshot, isPortrait, slideFrames } from '@punters/shared'
import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store.ts'
import { Stage, type StageData } from '../stage/Stage.tsx'
import { usePlayback } from '../stage/usePlayback.ts'

export const stageData = (snap: Snapshot): StageData => ({ venue: snap.venue, sections: snap.sections, items: snap.items, media: snap.media })

/** The screens that share a screen's slides, in wall order. */
export const sharing = (snap: Snapshot, screen: Screen): Screen[] =>
  snap.screens.filter((s) => s.playlistId !== null && s.playlistId === screen.playlistId).sort((a, b) => a.position - b.position)

/**
 * Thumbnails are drawn at TV size and shrunk as a picture, so the smallest
 * preview has exactly the layout of the TV and no browser can round its tiny
 * text into mush.
 */
function Frame({ portrait, small, children }: { portrait: boolean; small: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  const width = portrait ? 720 : 1280
  useLayoutEffect(() => {
    const node = box.current
    if (!node || !small) return
    const measure = () => setScale(node.clientWidth / width)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [small, width])
  if (!small) {
    return (
      <div className="preview" data-portrait={portrait ? '' : undefined}>
        {children}
      </div>
    )
  }
  return (
    <div className="preview" data-portrait={portrait ? '' : undefined} ref={box}>
      <div className="preview-scale" style={{ width, height: portrait ? 1280 : 720, transform: `scale(${scale})`, visibility: scale ? 'visible' : 'hidden' }}>
        {children}
      </div>
    </div>
  )
}

interface ScreenProps {
  snap: Snapshot
  screen: Screen
  small?: boolean
  look?: Look
}

/**
 * A screen exactly as its TV shows it, moving in step with the TV. It runs the
 * same code on the same clock, so this is a simulator rather than a mock-up.
 */
export function ScreenPreview({ snap, screen, small = true, look }: ScreenProps) {
  const { offsetMs } = useStore()
  const data = useMemo(() => stageData(snap), [snap])
  const linked = sharing(snap, screen)
  const slides = useMemo(() => snap.slides.filter((s) => s.playlistId === screen.playlistId), [snap.slides, screen.playlistId])
  const portrait = isPortrait(screen)
  const playback = usePlayback({
    data,
    slides,
    playlist: snap.playlists.find((p) => p.id === screen.playlistId) ?? null,
    ordinal: Math.max(0, linked.findIndex((s) => s.id === screen.id)),
    count: Math.max(1, linked.length),
    portrait,
    offsetMs,
    look,
  })
  const dots = playback.rotating ? { index: playback.index, total: playback.frames.length } : undefined
  return (
    <Frame portrait={portrait} small={small}>
      <Stage data={data} frame={playback.frame} portrait={portrait} small={small} dots={dots} look={look} />
    </Frame>
  )
}

interface SlideProps {
  snap: Snapshot
  slide: Slide
  portrait: boolean
  /** Which page of a multi-page slide to show. */
  page?: number
  look?: Look
  editing?: boolean
  small?: boolean
}

/** One slide, held still, for thumbnails and for the editor. */
export function SlidePreview({ snap, slide, portrait, page = 0, look, editing, small = true }: SlideProps) {
  const data = useMemo(() => stageData(snap), [snap])
  const frames = useSlideFrames(snap, slide, portrait, look)
  const frame = frames[Math.min(page, frames.length - 1)] ?? null
  return (
    <Frame portrait={portrait} small={small}>
      <Stage data={data} frame={frame} portrait={portrait} small={small} editing={editing} look={look} dots={frames.length > 1 ? { index: page, total: frames.length } : undefined} />
    </Frame>
  )
}

export function useSlideFrames(snap: Snapshot, slide: Slide, portrait: boolean, look?: Look): Frame[] {
  return useMemo(
    () => slideFrames(slide, { sections: snap.sections, items: snap.items, portrait, look: look ?? snap.venue.look }),
    [slide, snap.sections, snap.items, snap.venue.look, portrait, look],
  )
}
