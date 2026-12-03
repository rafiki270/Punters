/**
 * Turns a playlist's slides into frames. A frame is one thing a screen shows
 * for a while: a slide, or one page of a slide whose list ran past one page.
 * The admin preview and the TV both build frames with this, from the same data.
 */
import { panelRects, PANEL_PAD, type PanelRect } from './panels.ts'
import { configFor } from './layouts.ts'
import type { MenuConfig } from './layouts.ts'
import type { Item, Look, Screen, Section, Slide } from './types.ts'
import {
  type Area,
  type CardsFit,
  type Corner,
  type MenuFit,
  STAGE_PAD,
  TITLE_H,
  fitCards,
  fitMenu,
  menuRows,
  pickSections,
  stageSize,
  visibleItems,
} from './fit.ts'

export interface FrameContext {
  sections: Section[]
  items: Item[]
  portrait: boolean
  /** The venue look, when its logo and page dots should be allowed for. */
  look?: Look
}

export interface Frame {
  slide: Slide
  /** Zero-based page within the slide. */
  page: number
  pages: number
  durationSec: number
  menu?: MenuFit
  panels?: (MenuFit | null)[]
  cards?: CardsFit
}

/** Whether a screen is taller than it is wide, once any turn of the picture is allowed for. */
export const isPortrait = (s: Pick<Screen, 'width' | 'height' | 'rotation'>): boolean =>
  s.rotation === 90 || s.rotation === 270 ? s.width > s.height : s.height > s.width

/** Logo height by size, in stage units. */
export const LOGO_H = { s: 60, m: 88, l: 124 } as const
/** Distance of the logo from the top or bottom edge. */
export const LOGO_INSET = 30
/** Height kept clear for the page dots. */
export const DOTS_H = 30

const logoShown = (look: Look | undefined): look is Look => Boolean(look?.logoId && look.logoPosition !== 'none')

/**
 * Space kept clear across the whole top and bottom of a slide. A list keeps
 * only the bottom clear and steps around a top logo instead (see `corner`).
 */
export function chrome(look: Look | undefined): { top: number; bottom: number } {
  if (!look) return { top: 0, bottom: 0 }
  const logo = logoShown(look) ? LOGO_H[look.logoSize] + 14 : 0
  return {
    top: look.logoPosition.startsWith('top') ? logo : 0,
    bottom: Math.max(look.logoPosition.startsWith('bottom') ? logo : 0, look.dots ? DOTS_H : 0),
  }
}

/** Whether the pictures of a menu-and-pictures slide sit above or below the menu. */
export function splitsVertically(side: 'left' | 'right' | 'top' | 'bottom', portrait: boolean): boolean {
  // On a tall screen, "beside" would leave two thin strips: stack instead.
  return portrait || side === 'top' || side === 'bottom'
}

export interface Split {
  share: number
  side: 'left' | 'right' | 'top' | 'bottom'
}

/** Where the pictures really go on this screen. */
export function splitSide(split: Split, portrait: boolean): Split['side'] {
  if (portrait && split.side === 'left') return 'top'
  if (portrait && split.side === 'right') return 'bottom'
  return split.side
}

/** The part of the stage a menu list may use, in stage units. */
export function menuArea(portrait: boolean, opts: { title: boolean; split?: Split; look?: Look }): Area {
  const stage = stageSize(portrait)
  const edge = chrome(opts.look)
  let w = stage.w - STAGE_PAD * 2
  let h = stage.h - STAGE_PAD * 2 - edge.bottom
  if (opts.split) {
    const keep = 1 - opts.split.share / 100
    if (splitsVertically(opts.split.side, portrait)) h = stage.h * keep - STAGE_PAD * 2 - edge.bottom
    else w = stage.w * keep - STAGE_PAD * 2
  }
  if (opts.title) h -= TITLE_H
  return { w, h: Math.max(120, h) }
}

/** The top corner of the list that the logo covers, if any. */
export function menuCorner(portrait: boolean, opts: { title: boolean; split?: Split; look?: Look }): Corner | undefined {
  const look = opts.look
  if (!logoShown(look) || !look.logoPosition.startsWith('top')) return undefined
  let at = look.logoPosition.slice(4) as Corner['at']
  if (opts.split) {
    const side = splitSide(opts.split, portrait)
    // Pictures along the top carry the logo themselves.
    if (side === 'top') return undefined
    if (side === 'left') {
      if (at === 'left') return undefined
      if (at === 'center') at = 'left'
    }
    if (side === 'right') {
      if (at === 'right') return undefined
      if (at === 'center') at = 'right'
    }
  }
  // The list starts below the slide margin and any title; the logo reaches down from the edge.
  const height = LOGO_INSET + LOGO_H[look.logoSize] + 12 - STAGE_PAD - (opts.title ? TITLE_H : 0)
  return height > 0 ? { at, height } : undefined
}

export function fitMenuSlide(config: MenuConfig, ctx: FrameContext, split?: Split, panelArea?: Area): MenuFit {
  const sections = pickSections(ctx.sections, config.sections)
  const rows = menuRows(sections, ctx.items)
  const anyPhoto = rows.some((r) => r.type === 'item' && r.item.imageId)
  const where = { title: config.title !== '', split, look: ctx.look }
  return fitMenu({
    rows,
    area: panelArea ?? menuArea(ctx.portrait, where),
    corner: panelArea ? undefined : menuCorner(ctx.portrait, where),
    size: config.size,
    columns: config.columns,
    twoLine: config.details,
    photos: config.photos && anyPhoto,
  })
}

export function cardItems(sections: Section[], items: Item[], pick: 'all' | string[]): Item[] {
  return pickSections(sections, pick).flatMap((s) => visibleItems(s, items))
}

/** Reserve only the panel edges that can intersect the venue logo or page dots. */
export function panelInsets(rect: PanelRect, look?: Look, showLogo = true) {
  let top = PANEL_PAD
  let bottom = rect.y + rect.h >= .999 && look?.dots ? DOTS_H + 4 : PANEL_PAD
  if (showLogo && logoShown(look)) {
    const at = look.logoPosition
    const left = at.endsWith('left') ? 0 : at.endsWith('right') ? .57 : .3
    if (rect.x < left + .43 && rect.x + rect.w > left) {
      const reserve = LOGO_INSET + LOGO_H[look.logoSize] + 12
      if (at.startsWith('top') && rect.y === 0) top = reserve
      if (at.startsWith('bottom') && rect.y + rect.h >= .999) bottom = Math.max(bottom, reserve)
    }
  }
  return { top, bottom }
}

export function slideFrames(slide: Slide, ctx: FrameContext): Frame[] {
  const base = { slide, durationSec: slide.durationSec }
  if (slide.layout === 'menu' || slide.layout === 'menu-media') {
    const side = slide.layout === 'menu-media' ? configFor({ ...slide, layout: 'menu-media' }) : null
    const split = side ? { share: side.share, side: side.side } : undefined
    const menu = fitMenuSlide(configFor({ ...slide, layout: 'menu' }), ctx, split)
    const pages = Math.max(1, menu.pages.length)
    return Array.from({ length: pages }, (_, page) => ({ ...base, page, pages, menu }))
  }
  if (slide.layout === 'panels') {
    const config = configFor({ ...slide, layout: 'panels' })
    const stage = stageSize(ctx.portrait)
    const panels = panelRects(config.shape, config.share).map((rect, i) => {
      const panel = config.panels[i]!
      if (panel.type === 'picture') return null
      const inset = panelInsets(rect, ctx.look, config.logo)
      return fitMenuSlide(panel, ctx, undefined, {
        w: rect.w * stage.w - 2 * PANEL_PAD,
        h: Math.max(50, rect.h * stage.h - inset.top - inset.bottom - (panel.title ? TITLE_H : 0)),
      })
    })
    const pages = Math.max(1, ...panels.map((fit) => fit?.pages.length ?? 0))
    return Array.from({ length: pages }, (_, page) => ({ ...base, page, pages, panels }))
  }
  if (slide.layout === 'cards') {
    const config = configFor({ ...slide, layout: 'cards' })
    const cards = fitCards(cardItems(ctx.sections, ctx.items, config.sections), ctx.portrait, config.size)
    const pages = Math.max(1, cards.pages.length)
    return Array.from({ length: pages }, (_, page) => ({ ...base, page, pages, cards }))
  }
  return [{ ...base, page: 0, pages: 1 }]
}

/** Slides that are in play at `nowMs`: switched on and not past their time. */
export function activeSlides(slides: Slide[], nowMs: number): Slide[] {
  const live = slides.filter((s) => s.enabled && (s.expiresAt === null || s.expiresAt > nowMs))
  // A temporary slide marked solo takes the screen to itself while it lasts.
  const solo = live.filter((s) => s.until !== null && s.solo)
  return (solo.length > 0 ? solo : live).sort((a, b) => a.position - b.position)
}

export function buildFrames(slides: Slide[], ctx: FrameContext, nowMs = Date.now()): Frame[] {
  return activeSlides(slides, nowMs).flatMap((slide) => slideFrames(slide, ctx))
}
