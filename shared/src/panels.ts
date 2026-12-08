import { z } from 'zod'

export const PANEL_SHAPES = ['single', 'side', 'stack', 'big-left', 'big-right', 'big-top', 'big-bottom', 'three', 'three-stack', 'grid'] as const
export type PanelShape = (typeof PANEL_SHAPES)[number]

export const SHAPE_NAMES: Record<PanelShape, string> = {
  single: 'One panel', side: 'Left and right', stack: 'Top and bottom',
  'big-left': 'One left, two right', 'big-right': 'Two left, one right',
  'big-top': 'One above, two below', 'big-bottom': 'Two above, one below',
  three: 'Three across', 'three-stack': 'Three stacked', grid: 'Four panels',
}

export interface PanelRect { label: string; x: number; y: number; w: number; h: number }
const box = (label: string, x: number, y: number, w: number, h: number): PanelRect => ({ label, x, y, w, h })

/** Fractions of the actual slide. The chosen direction is literal on portrait TVs too. */
export function panelRects(shape: PanelShape, share = 50): PanelRect[] {
  const a = share / 100, b = 1 - a
  switch (shape) {
    case 'single': return [box('Full screen', 0, 0, 1, 1)]
    case 'side': return [box('Left', 0, 0, a, 1), box('Right', a, 0, b, 1)]
    case 'stack': return [box('Top', 0, 0, 1, a), box('Bottom', 0, a, 1, b)]
    case 'big-left': return [box('Left', 0, 0, a, 1), box('Top right', a, 0, b, .5), box('Bottom right', a, .5, b, .5)]
    case 'big-right': return [box('Right', b, 0, a, 1), box('Top left', 0, 0, b, .5), box('Bottom left', 0, .5, b, .5)]
    case 'big-top': return [box('Top', 0, 0, 1, a), box('Bottom left', 0, a, .5, b), box('Bottom right', .5, a, .5, b)]
    case 'big-bottom': return [box('Bottom', 0, b, 1, a), box('Top left', 0, 0, .5, b), box('Top right', .5, 0, .5, b)]
    case 'three': return ['Left', 'Middle', 'Right'].map((label, i) => box(label, i / 3, 0, 1 / 3, 1))
    case 'three-stack': return ['Top', 'Middle', 'Bottom'].map((label, i) => box(label, 0, i / 3, 1, 1 / 3))
    case 'grid': return ['Top left', 'Top right', 'Bottom left', 'Bottom right'].map((label, i) => box(label, i % 2 / 2, Math.floor(i / 2) / 2, .5, .5))
  }
}

export const PANEL_PAD = 18
