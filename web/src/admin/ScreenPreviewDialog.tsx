import { isPortrait, type Screen, type Snapshot } from '@punters/shared'
import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../ui/kit.tsx'
import { SaveDesign, type DesignSource } from './SaveDesign.tsx'
import { ScreenPreview } from './Preview.tsx'

export function ScreenPreviewDialog({ snap, screen, onClose }: { snap: Snapshot; screen: Screen; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [source, setSource] = useState<DesignSource | null>(null)
  const saveCurrent = () => {
    const stage = ref.current?.querySelector<HTMLElement>('.stage[data-slide-id]')
    const slide = snap.slides.find(s => s.id === stage?.dataset.slideId)
    if (stage && slide) setSource({ snap, slide, page: Number(stage.dataset.page), portrait: isPortrait(screen), look: snap.venue.look, name: screen.name })
  }
  useLayoutEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="screen-inspect" aria-labelledby="screen-inspect-title"
      data-portrait={isPortrait(screen) ? '' : undefined} onClose={e => { if (e.target === e.currentTarget) onClose() }}
      onClick={e => { if (e.target === e.currentTarget) ref.current?.close() }}>
      <header className="dialog-head">
        <h2 id="screen-inspect-title">{screen.name}</h2>
        <Button small onClick={saveCurrent} disabled={!snap.slides.some(s => s.playlistId === screen.playlistId && s.enabled)}>Save design</Button>
        <Button variant="quiet" icon="close" aria-label="Close preview" onClick={() => ref.current?.close()} />
      </header>
      <ScreenPreview snap={snap} screen={screen} small={false} />
      {source && <SaveDesign source={source} onClose={() => setSource(null)} />}
    </dialog>
  )
}
