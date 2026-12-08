import type { Item, Section, Snapshot } from '@punters/shared'
import { type CSSProperties, useMemo, useRef, useState } from 'react'
import { act } from '../lib/store.ts'
import { Button } from '../ui/kit.tsx'
import { pickUrl } from '../stage/Picture.tsx'
import { PriceBoxes, PriceHead, StatusSwitch } from './MenuPage.tsx'

interface Props {
  snap: Snapshot
  section: Section
  items: Item[]
  onOpen: (id: string) => void
}

/**
 * Every tap on the bar, in order. Click a tap, start typing, pick a beer:
 * that beer is on that tap. Whatever was there steps back into the list.
 */
export function TapBoard({ snap, section, items, onOpen }: Props) {
  const byTap = useMemo(() => new Map(items.flatMap((i) => (i.tap !== null ? [[i.tap, i] as const] : []))), [items])
  if (section.taps === 0) {
    return (
      <div className="items-empty">
        <p className="muted">How many taps are on the bar?</p>
        <div className="row-gap">
          {[4, 6, 8, 12, 20, 34].map((n) => (
            <Button key={n} onClick={() => void act('menu.update_section', { id: section.id, taps: n })}>
              {n}
            </Button>
          ))}
        </div>
      </div>
    )
  }
  const half = Math.ceil(section.taps / 2)
  return (
    // Taps read down the first column and then down the second, like the bar itself.
    <div className="taps" style={{ '--half': half + 1 } as CSSProperties}>
      {Array.from({ length: section.taps }, (_, i) => i + 1).flatMap((tap) => {
        const beer = byTap.get(tap)
        const badge = beer?.badgeId ? snap.media.find((m) => m.id === beer.badgeId) : undefined
        const row = (
          <div className="tap-row" key={tap} data-empty={beer ? undefined : ''} data-status={beer?.status}>
            <b className="tap-number">{tap}</b>
            {badge && <img className="beer-badge" width={beer?.badgeSize} height={beer?.badgeSize} src={pickUrl(badge, 'thumb')} alt="" />}
            <BeerPicker section={section} items={items} tap={tap} current={beer} />
            {beer && (
              <>
                <PriceBoxes snap={snap} section={section} item={beer} />
                <span className="row-end" data-end="tap">
                  <StatusSwitch item={beer} tap />
                  <Button small variant="quiet" icon="sliders" className="tap-edit" aria-label={`Edit ${beer.name}`} title="Edit this beer" onClick={() => onOpen(beer.id)} />
                  <Button small variant="quiet" icon="close" aria-label={`Take ${beer.name} off tap ${tap}`} title="Take it off this tap" onClick={() => void act('taps.clear', { sectionId: section.id, tap })} />
                </span>
              </>
            )}
          </div>
        )
        // One row of price headings at the top of each column.
        return tap === 1 || tap === half + 1 ? [<PriceHead key={`head-${tap}`} section={section} end="tap" />, row] : [row]
      })}
    </div>
  )
}

function BeerPicker({ section, items, tap, current }: { section: Section; items: Item[]; tap: number; current: Item | undefined }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const needle = query.trim().toLowerCase()
  const matches = items
    .filter((i) => i.id !== current?.id && (!needle || `${i.name} ${i.maker} ${i.style}`.toLowerCase().includes(needle)))
    // Beers that are not pouring come first: they are the likely choice.
    .sort((a, b) => Number(a.tap !== null) - Number(b.tap !== null) || a.name.localeCompare(b.name))
    .slice(0, 40)
  const exact = items.some((i) => i.name.toLowerCase() === needle)
  const options: ({ kind: 'beer'; item: Item } | { kind: 'new' })[] = [...matches.map((item) => ({ kind: 'beer' as const, item })), ...(needle && !exact ? [{ kind: 'new' as const }] : [])]

  const close = () => {
    setOpen(false)
    setQuery('')
    setCursor(0)
    input.current?.blur()
  }
  const choose = (option: (typeof options)[number] | undefined) => {
    if (!option) return
    if (option.kind === 'beer') void act('taps.assign', { sectionId: section.id, tap, itemId: option.item.id })
    else void act('taps.assign', { sectionId: section.id, tap, name: query.trim() })
    close()
  }

  return (
    <div className="beer-pick">
      <input
        ref={input}
        className="input input-bare beer-input"
        value={open ? query : (current?.name ?? '')}
        placeholder={current ? current.name : 'Empty. Click to put a beer on'}
        aria-label={`Tap ${tap}`}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(close, 120)}
        onChange={(e) => {
          setQuery(e.target.value)
          setCursor(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(Math.min(cursor + 1, options.length - 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(Math.max(cursor - 1, 0)) }
          if (e.key === 'Enter') choose(options[cursor])
          if (e.key === 'Escape') close()
        }}
      />
      {!open && current?.description && <span className="beer-sub">{current.description}</span>}
      {!open && current && <span className="beer-sub muted">{[current.maker, current.style, current.abv !== null ? `${current.abv}%` : ''].filter(Boolean).join(' · ')}</span>}
      {open && (
        <div className="beer-list" role="listbox">
          {options.length === 0 && <div className="beer-none muted">No beers in the list yet. Type a name to add one.</div>}
          {options.map((option, index) =>
            option.kind === 'beer' ? (
              <button type="button" role="option" aria-selected={index === cursor} key={option.item.id} data-on={index === cursor ? '' : undefined} onMouseDown={(e) => { e.preventDefault(); choose(option) }}>
                <b>{option.item.name}</b>
                <span className="muted">{[option.item.maker, option.item.style].filter(Boolean).join(' · ')}</span>
                {option.item.tap !== null && <span className="pill">on tap {option.item.tap}</span>}
              </button>
            ) : (
              <button type="button" role="option" aria-selected={index === cursor} key="new" data-on={index === cursor ? '' : undefined} onMouseDown={(e) => { e.preventDefault(); choose(option) }}>
                <b>Add “{query.trim()}” as a new beer</b>
              </button>
            ),
          )}
        </div>
      )}
    </div>
  )
}
