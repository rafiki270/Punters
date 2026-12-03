import { type ItemRow, type Media, type MenuFit, type MenuRow, type Venue, formatPrice, needsDecimals, rowTracks } from '@punters/shared'
import type { CSSProperties } from 'react'
import { Picture } from './Picture.tsx'

const TAG_LABEL: Record<string, string> = {
  vegan: 'VG',
  vegetarian: 'V',
  'gluten-free': 'GF',
  'dairy-free': 'DF',
  'alcohol-free': '0%',
  spicy: 'HOT',
  new: 'NEW',
  guest: 'GUEST',
}

/** The line under a name: who made it and how strong, or what is in it. */
function detail(row: ItemRow): string {
  const { item } = row
  const facts = [item.maker, item.style, item.abv !== null ? `${item.abv.toFixed(1).replace(/\.0$/, '')}%` : '', item.origin].filter(Boolean)
  return facts.join(' · ') || (row.beerPrices ? '' : item.description)
}

interface Props {
  fit: MenuFit
  page: number
  venue: Venue
  media: Map<string, Media>
  photos: boolean
}

export function MenuList({ fit, page, venue, media, photos }: Props) {
  const columns = fit.pages[page] ?? []
  if (columns.length === 0) return <div className="menu-empty">Nothing on the menu here yet</div>
  const used = Math.max(...columns.map((c, i) => c.length + (fit.blocked[i] ?? 0)))
  // One style of price for the whole list: if any has pence, all show them.
  const decimals = needsDecimals(
    fit.pages.flat(2).flatMap((row) => (row.type === 'item' ? Object.values(row.item.prices) : [])),
    venue.currency,
  )
  const style = { '--rows': fit.rows, '--cols': fit.columns, '--font': fit.font, '--rowh': fit.rowHeight } as CSSProperties
  return (
    <div className="menu" style={style} data-sparse={used < fit.rows * 0.7 ? '' : undefined} data-single={fit.priceColumns === 1 ? '' : undefined}>
      {columns.map((column, index) => (
        <div className="menu-col" key={index}>
          {/* Rows left empty where the logo sits over this column. */}
          {Array.from({ length: fit.blocked[index] ?? 0 }, (_, i) => (
            <div className="row" key={`gap-${i}`} aria-hidden />
          ))}
          {column.map((row) => (
            <Row capacity={fit.rows - (fit.blocked[index] ?? 0)} key={row.type === 'header' ? `h-${row.sectionId}` : row.item.id} row={row} fit={fit} venue={venue} media={media} photos={photos} decimals={decimals} />
          ))}
        </div>
      ))}
    </div>
  )
}

function Row({ row, fit, venue, media, photos, decimals, capacity }: { capacity: number; row: MenuRow; fit: MenuFit; venue: Venue; media: Map<string, Media>; photos: boolean; decimals: boolean }) {
  if (row.type === 'header') {
    return (
      <div className="row head">
        <span className="head-title">{row.title}</span>
        {row.priceLabels.length > 0 && (
          <span className="prices head-prices">
            {row.priceLabels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </span>
        )}
      </div>
    )
  }
  const { item } = row
  const tracks = Math.min(capacity, rowTracks(row, fit.rowHeight))
  const diameter = Math.max(1, Math.min(item.badgeSize ?? 56, tracks * fit.rowHeight - 4))
  const labels = row.priceLabels.length > 0 ? row.priceLabels : ['']
  const sub = fit.twoLine ? detail(row) : ''
  const badge = row.beerPrices && item.badgeId ? media.get(item.badgeId) : undefined
  const picture = !badge && photos && item.imageId ? media.get(item.imageId) : undefined
  return (
    <div className={`row item${row.soldOut ? ' sold' : ''}`} style={{ gridRow: `span ${tracks}` }}>
      {row.showTap && <span className="tap">{item.tap}</span>}
      {badge && <span className="pump-badge" style={{ width: `calc(var(--u) * ${diameter})` }}><Picture media={badge} fit="contain" want="thumb" play={false} /></span>}
      {picture && (
        <span className="thumb">
          <Picture media={picture} fit="cover" want="thumb" play={false} />
        </span>
      )}
      <span className="text">
        <span className="name-line">
          {item.color && <i className="swatch" style={{ background: item.color }} />}
          <span className="name">{item.name}</span>
          {item.tags.map((tag) => (
            <b className="chip" key={tag}>
              {TAG_LABEL[tag] ?? tag}
            </b>
          ))}
        </span>
        {fit.twoLine && row.beerPrices && item.description && <span className="sub">{item.description}</span>}
        {sub && <span className="sub">{sub}</span>}
      </span>
      {row.soldOut ? (
        <span className="gone">Sold out</span>
      ) : row.beerPrices ? (
        <span className="prices beer-prices">{row.beerPrices.map(({ key, label, amount }) => (
          <span key={key}>{label && <small>{label}</small>}{formatPrice(amount, venue.currency, venue.locale, decimals)}</span>
        ))}</span>
      ) : (
        <span className="prices">
          {labels.map((label) => (
            <span key={label}>{item.prices[label] !== undefined ? formatPrice(item.prices[label], venue.currency, venue.locale, decimals) : ''}</span>
          ))}
        </span>
      )}
    </div>
  )
}
