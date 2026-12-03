import { isPortrait, type Screen, type Snapshot } from '@punters/shared'
import { useLayoutEffect, useRef } from 'react'
import { Button } from '../ui/kit.tsx'
import { ScreenPreview } from './Preview.tsx'

export function ScreenPreviewDialog({ snap, screen, onClose }: { snap: Snapshot; screen: Screen; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="screen-inspect" aria-labelledby="screen-inspect-title"
      data-portrait={isPortrait(screen) ? '' : undefined} onClose={onClose}
      onClick={e => { if (e.target === e.currentTarget) ref.current?.close() }}>
      <header className="dialog-head">
        <h2 id="screen-inspect-title">{screen.name}</h2>
        <Button variant="quiet" icon="close" aria-label="Close preview" onClick={() => ref.current?.close()} />
      </header>
      <ScreenPreview snap={snap} screen={screen} small={false} />
    </dialog>
  )
}
