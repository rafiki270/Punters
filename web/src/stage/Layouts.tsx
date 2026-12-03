import {
  type ConfigOf,
  type Frame,
  type Item,
  type Media,
  type Picture as PictureArea,
  type Venue,
  STAGE_LONG,
  STAGE_SHORT,
  formatPrice,
  needsDecimals,
} from '@punters/shared'
import type { CSSProperties } from 'react'
import { MenuList } from './MenuList.tsx'
import { Picture, type Want } from './Picture.tsx'

export interface LayoutProps {
  frame: Frame
  venue: Venue
  items: Item[]
  media: Map<string, Media>
  portrait: boolean
  /** In the admin, empty areas say what belongs in them. */
  editing: boolean
  /** Small previews use small pictures and do not play video. */
  small: boolean
}

function Area({ area, props, want, label }: { area: PictureArea | undefined; props: LayoutProps; want: Want; label: string }) {
  return (
    <div className="area">
      <Picture
        media={area?.id ? props.media.get(area.id) : undefined}
        fit={area?.fit ?? 'cover'}
        want={props.small ? 'sm' : want}
        play={!props.small}
        placeholder={props.editing ? label : undefined}
      />
    </div>
  )
}

function Title({ text }: { text: string }) {
  return text ? <div className="s-title">{text}</div> : null
}

export function MenuSlide(props: LayoutProps & { config: ConfigOf['menu'] }) {
  const { frame, config } = props
  if (!frame.menu) return null
  return (
    <div className="s-pad">
      <Title text={config.title} />
      <div className="s-body">
        <MenuList fit={frame.menu} page={frame.page} venue={props.venue} media={props.media} photos={config.photos} />
      </div>
    </div>
  )
}

export function MenuMediaSlide(props: LayoutProps & { config: ConfigOf['menu-media'] }) {
  const { config, portrait } = props
  // On a tall screen "beside" would leave two thin strips, so the pictures go above or below.
  const side = portrait && (config.side === 'left' || config.side === 'right') ? (config.side === 'left' ? 'top' : 'bottom') : config.side
  return (
    <div className="split" data-side={side} style={{ '--share': config.share } as CSSProperties}>
      <div className="split-pics">
        {config.pictures.map((area, index) => (
          <Area key={index} area={area} props={props} want="lg" label={config.pictures.length > 1 ? `Picture ${index + 1}` : 'Choose a picture'} />
        ))}
      </div>
      <div className="split-menu">
        <MenuSlide {...props} config={config} />
      </div>
    </div>
  )
}

export function CardsSlide(props: LayoutProps & { config: ConfigOf['cards'] }) {
  const { frame, config, venue, portrait } = props
  const fit = frame.cards
  if (!fit) return null
  const page = fit.pages[frame.page] ?? []
  // Card text scales with the card: more cards across, smaller words.
  const cardFont = Math.max(15, Math.min(34, (((portrait ? STAGE_SHORT : STAGE_LONG) - 88) / fit.columns) * 0.085))
  const style = { '--cols': fit.columns, '--rows': fit.rowsPerPage, '--card-font': cardFont } as CSSProperties
  const decimals = needsDecimals(fit.pages.flat().flatMap((item) => Object.values(item.prices).slice(0, 1)), venue.currency)
  return (
    <div className="s-pad">
      <Title text={config.title} />
      <div className="s-body">
        {page.length === 0 ? (
          <div className="menu-empty">Nothing on the menu here yet</div>
        ) : (
          <div className="cards" style={style}>
            {page.map((item) => {
              const price = Object.values(item.prices)[0]
              const photo = item.imageId ? props.media.get(item.imageId) : undefined
              const detail = item.description || [item.maker, item.style].filter(Boolean).join(' · ')
              return (
                <div className={`card${photo ? '' : ' card-plain'}${item.status === 'out' ? ' sold' : ''}`} key={item.id}>
                  {photo && (
                    <div className="area">
                      <Picture media={photo} fit="cover" want={props.small ? 'thumb' : 'sm'} play={false} />
                    </div>
                  )}
                  <div className="card-text">
                    <span className="card-name">{item.name}</span>
                    {!photo && detail && <span className="card-desc">{detail}</span>}
                    {price !== undefined && <span className="card-price">{formatPrice(price, venue.currency, venue.locale, decimals)}</span>}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export function FeatureSlide(props: LayoutProps & { config: ConfigOf['feature'] }) {
  const { config, venue } = props
  const item = props.items.find((i) => i.id === config.itemId)
  if (!item) return props.editing ? <div className="message"><div className="message-body">Choose the item to feature</div></div> : null
  const facts = [item.maker, item.style, item.abv !== null ? `${item.abv}%` : ''].filter(Boolean).join(' · ')
  return (
    <div className="feature">
      <div className="area">
        <Picture media={item.imageId ? props.media.get(item.imageId) : undefined} fit="cover" want={props.small ? 'sm' : 'lg'} placeholder={props.editing ? 'This item has no photo yet' : undefined} />
      </div>
      <div className="feature-text">
        {config.tagline && <div className="feature-tag">{config.tagline}</div>}
        <div className="feature-name">{item.name}</div>
        {(item.description || facts) && <div className="feature-desc">{item.description || facts}</div>}
        <div className="feature-prices">
          {Object.entries(item.prices).map(([label, amount]) => (
            <div className="feature-price" key={label}>
              {label && <small>{label}</small>}
              {formatPrice(amount, venue.currency, venue.locale, needsDecimals(Object.values(item.prices), venue.currency))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function MediaSlide(props: LayoutProps & { config: ConfigOf['media'] }) {
  const { config } = props
  return (
    <div className="s-fill">
      <Area area={config.pictures[0]} props={props} want="lg" label="Choose a picture or video" />
      {config.caption && <div className="caption">{config.caption}</div>}
    </div>
  )
}

export function PicturesSlide(props: LayoutProps & { config: ConfigOf['pictures'] }) {
  const { config } = props
  return (
    <div className="pics" data-arrange={config.arrange}>
      {config.pictures.map((area, index) => (
        <Area key={index} area={area} props={props} want={config.pictures.length > 2 ? 'md' : 'lg'} label={`Picture ${index + 1}`} />
      ))}
    </div>
  )
}

export function MessageSlide(props: LayoutProps & { config: ConfigOf['message'] }) {
  const { config } = props
  const behind = config.pictures[0]?.id ? config.pictures[0] : undefined
  const blank = !config.title && !config.body
  return (
    <div className="s-fill">
      {behind && <Area area={behind} props={props} want="lg" label="" />}
      <div className="message" data-over={behind ? '' : undefined}>
        {config.title && <div className="message-title">{config.title}</div>}
        {config.body && <div className="message-body">{config.body}</div>}
        {blank && props.editing && <div className="message-body">Write your message</div>}
      </div>
    </div>
  )
}
