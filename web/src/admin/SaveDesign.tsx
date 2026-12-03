import type { Look, Slide, Snapshot } from '@punters/shared'
import { useLayoutEffect, useRef, useState } from 'react'
import { act, toast } from '../lib/store.ts'
import { Button, Field } from '../ui/kit.tsx'
import { SlidePreview } from './Preview.tsx'

export interface DesignSource {
  snap: Snapshot
  slide: Slide
  page: number
  look: Look
  portrait: boolean
  name: string
}

/** Freeze the chosen page while the manager names it. Capture the TV at full HD even on a phone. */
export function SaveDesign({ source, onClose }: { source: DesignSource; onClose: () => void }) {
  const { snap, slide, page, look, portrait } = source
  const [name, setName] = useState(source.name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ref = useRef<HTMLDialogElement>(null)
  const capture = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { ref.current?.showModal() }, [])
  const save = async () => {
    const node = capture.current?.querySelector<HTMLElement>('.preview')
    if (!node || !name.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const { domToJpeg } = await import('modern-screenshot')
      await document.fonts.ready
      // The SVG snapshot can paint before nested WebP images decode. Inline the
      // decoded pixels on the private export stage, including alpha in logos.
      for (const image of node.querySelectorAll('img')) {
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.naturalWidth
        canvas.height = image.naturalHeight
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Could not draw the pictures in this design.')
        context.drawImage(image, 0, 0)
        image.decoding = 'sync'
        image.src = canvas.toDataURL('image/png')
        await image.decode()
      }
      const url = await domToJpeg(node, { quality: 0.94, scale: 1, backgroundColor: '#ffffff' })
      const saved = await act('look.save_design', {
        name: name.trim(), look, portrait, page, layout: slide.layout, config: slide.config, jpeg: url.slice(url.indexOf(',') + 1),
      })
      if (!saved) throw new Error('The design could not be saved. Try again.')
      toast('Design saved to Look and Media.')
      ref.current?.close()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the JPG. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog ref={ref} className="save-design" aria-labelledby="save-design-title" onClose={onClose}
      onCancel={e => { if (busy) e.preventDefault() }}>
      <form onSubmit={e => { e.preventDefault(); void save() }}>
        <h2 id="save-design-title">Save design</h2>
        <Field label="Name"><input autoFocus className="input" maxLength={80} required value={name}
          onFocus={e => e.currentTarget.select()} onChange={e => setName(e.target.value)} /></Field>
        <p className="muted small">The editable design appears in Look. Its JPG appears in Media.</p>
        {error && <p className="error-text" role="alert">{error}</p>}
        <div className="row-gap">
          <Button disabled={busy} onClick={() => ref.current?.close()}>Cancel</Button>
          <button className="btn btn-primary" disabled={busy || !name.trim()} type="submit">{busy ? 'Saving…' : 'Save design'}</button>
        </div>
      </form>
      <div ref={capture} aria-hidden="true" className="design-export" style={{ width: portrait ? 1080 : 1920 }}>
        <SlidePreview snap={snap} slide={slide} page={page} portrait={portrait} look={look} small={false} />
      </div>
    </dialog>
  )
}
