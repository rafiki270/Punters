import { type PointerEvent as ReactPointerEvent, useCallback, useRef, useState } from 'react'

/**
 * Drag to reorder, by mouse or finger. The list rearranges as you drag, so
 * what you see when you let go is what you get.
 */
export function useSortable<T extends { id: string }>(items: T[], onDrop: (ids: string[]) => void) {
  const [order, setOrder] = useState<string[] | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const nodes = useRef(new Map<string, HTMLElement>())
  const live = useRef<string[]>([])

  const shown = order ? order.flatMap((id) => items.find((i) => i.id === id) ?? []) : items

  const start = useCallback(
    (id: string, event: ReactPointerEvent) => {
      if (event.button !== 0) return
      event.preventDefault()
      const startX = event.clientX
      const startY = event.clientY
      let moved = false
      live.current = items.map((i) => i.id)

      const move = (e: PointerEvent) => {
        if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) < 6) return
        if (!moved) {
          moved = true
          setDragging(id)
          setOrder(live.current)
        }
        // The item whose centre is nearest the pointer is where the dragged one goes.
        let nearest: { id: string; distance: number; after: boolean } | null = null
        for (const other of live.current) {
          if (other === id) continue
          const rect = nodes.current.get(other)?.getBoundingClientRect()
          if (!rect) continue
          const cx = rect.left + rect.width / 2
          const cy = rect.top + rect.height / 2
          const distance = Math.hypot(e.clientX - cx, e.clientY - cy)
          const sameRow = e.clientY > rect.top && e.clientY < rect.bottom
          const after = sameRow ? e.clientX > cx : e.clientY > cy
          if (!nearest || distance < nearest.distance) nearest = { id: other, distance, after }
        }
        if (!nearest) return
        const next = live.current.filter((x) => x !== id)
        next.splice(next.indexOf(nearest.id) + (nearest.after ? 1 : 0), 0, id)
        if (next.join() !== live.current.join()) {
          live.current = next
          setOrder(next)
        }
      }
      const end = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', end)
        window.removeEventListener('pointercancel', end)
        setDragging(null)
        if (moved && live.current.join() !== items.map((i) => i.id).join()) onDrop(live.current)
        // Keep the dropped order on screen until the saved order arrives.
        setTimeout(() => setOrder(null), 400)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', end)
      window.addEventListener('pointercancel', end)
    },
    [items, onDrop],
  )

  return {
    items: shown,
    dragging,
    /** Spread onto each item's outer element. */
    item: (id: string) => ({
      ref: (node: HTMLElement | null) => {
        if (node) nodes.current.set(id, node)
        else nodes.current.delete(id)
      },
      'data-dragging': dragging === id ? '' : undefined,
    }),
    /** Spread onto the part you grab. */
    handle: (id: string) => ({
      onPointerDown: (event: ReactPointerEvent) => start(id, event),
      style: { touchAction: 'none' as const, cursor: dragging ? 'grabbing' : 'grab' },
    }),
  }
}
