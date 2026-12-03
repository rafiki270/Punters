import {
  type Frame,
  type Item,
  type Look,
  type Media,
  type Section,
  type Venue,
  LOGO_H,
  chrome,
  configFor,
  lightness,
  resolveLook,
} from '@punters/shared'
import { type CSSProperties, useMemo } from 'react'
import { PanelsSlide, CardsSlide, FeatureSlide, type LayoutProps, MediaSlide, MenuMediaSlide, MenuSlide, MessageSlide, PicturesSlide } from './Layouts.tsx'
import { pickUrl } from './Picture.tsx'
import './fonts.ts'
import './stage.css'

/** The venue data a stage draws from. The admin and the TV both supply this. */
export interface StageData {
  venue: Venue
  sections: Section[]
  items: Item[]
  media: Media[]
}

interface Props {
  data: StageData
  /** What to show. Null draws the bare design: background, texture and logo. */
  frame: Frame | null
  portrait: boolean
  /** Replaces the saved look, so changes can be previewed before they are saved. */
  look?: Look
  editing?: boolean
  small?: boolean
  /** Where this frame sits in the rotation, for the page dots. */
  dots?: { index: number; total: number }
  className?: string
  style?: CSSProperties
}

/** How divider lines are drawn once the design's own habit and the venue's choice are combined. */
function lineStyle(look: Look, design: 'lines' | 'open' | 'dotted'): string {
  if (look.lines !== 'design') return look.lines
  return design === 'lines' ? 'rows' : design === 'dotted' ? 'dotted' : 'none'
}

export function Stage({ data, frame, portrait, look: lookOverride, editing = false, small = false, dots, className, style }: Props) {
  const look = lookOverride ?? data.venue.look
  const resolved = resolveLook(look)
  const media = useMemo(() => new Map(data.media.map((m) => [m.id, m])), [data.media])
  const layout = frame?.slide.layout
  // Pictures run edge to edge and carry the logo only when asked; lists always make room for it.
  const fullBleed = layout === 'panels' || layout === 'media' || layout === 'pictures' || layout === 'message' || layout === 'feature'
  const config = frame ? (configFor(frame.slide) as { logo?: boolean }) : null
  const showLogo = look.logoId !== null && look.logoPosition !== 'none' && (!fullBleed || config?.logo === true || frame === null)
  const logo = showLogo ? media.get(look.logoId!) : undefined
  const background = look.backgroundId ? media.get(look.backgroundId) : undefined
  const edge = chrome(look)
  const vars = {
    '--bg': resolved.background,
    '--fg': resolved.text,
    '--accent': resolved.accent,
    '--on-accent': lightness(resolved.accent) > 0.55 ? '#141414' : '#ffffff',
    '--line': look.line ?? `color-mix(in oklab, ${resolved.text} 20%, ${resolved.background})`,
    '--font-head': resolved.headFont.family,
    '--font-body': resolved.bodyFont.family,
    // Photo cards keep a band clear for a top logo; lists step around it instead (see the fit engine).
    '--top': layout === 'cards' ? edge.top : 0,
    '--bottom': fullBleed ? 0 : edge.bottom,
    '--logo-h': LOGO_H[look.logoSize],
    ...style,
  } as CSSProperties
  const props: LayoutProps | null = frame ? { frame, venue: data.venue, items: data.items, sections: data.sections, media, portrait, editing, small } : null
  return (
    <div
      className={`stage${className ? ` ${className}` : ''}`}
      style={vars}
      data-slide-id={frame?.slide.id}
      data-page={frame?.page}
      data-heads={resolved.template.heads}
      data-lines={lineStyle(look, resolved.template.rows)}
      data-texture={resolved.template.texture}
      data-caps={resolved.template.caps ? '' : undefined}
      data-portrait={portrait ? '' : undefined}
      data-editing={editing ? '' : undefined}
    >
      <div className="stage-inner">
        {background && !fullBleed && <img className="stage-bg" src={pickUrl(background, small ? 'sm' : 'lg')} alt="" />}
        {background && !fullBleed && <div className="stage-dim" style={{ opacity: look.backgroundDim / 100 }} />}
        <div className="stage-texture" />
        {props && frame && <Slide props={props} />}
        {logo && (
          <div className="logo" data-at={look.logoPosition} data-plate={look.logoPlate}>
            <img src={pickUrl(logo, small ? 'sm' : 'md')} alt="" />
          </div>
        )}
        {look.dots && dots && dots.total > 1 && (
          <div className="dots" data-over={fullBleed ? '' : undefined}>
            {Array.from({ length: Math.min(dots.total, 24) }, (_, i) => (
              <i key={i} data-on={i === dots.index % 24 ? '' : undefined} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Slide({ props }: { props: LayoutProps }) {
  const { slide } = props.frame
  switch (slide.layout) {
    case 'panels':
      return <PanelsSlide {...props} config={configFor({ ...slide, layout: 'panels' })} />
    case 'menu':
      return <MenuSlide {...props} config={configFor({ ...slide, layout: 'menu' })} />
    case 'menu-media':
      return <MenuMediaSlide {...props} config={configFor({ ...slide, layout: 'menu-media' })} />
    case 'cards':
      return <CardsSlide {...props} config={configFor({ ...slide, layout: 'cards' })} />
    case 'feature':
      return <FeatureSlide {...props} config={configFor({ ...slide, layout: 'feature' })} />
    case 'media':
      return <MediaSlide {...props} config={configFor({ ...slide, layout: 'media' })} />
    case 'pictures':
      return <PicturesSlide {...props} config={configFor({ ...slide, layout: 'pictures' })} />
    case 'message':
      return <MessageSlide {...props} config={configFor({ ...slide, layout: 'message' })} />
  }
}
