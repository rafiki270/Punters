import { servingKeys, servingName } from '@punters/shared'
import {
  type Item,
  type ItemStatus,
  SECTION_KINDS,
  SECTION_KIND_INFO,
  type Section,
  type SectionKind,
  type Snapshot,
  parsePrice,
  priceInput,
} from '@punters/shared'
import { useState } from 'react'
import { navigate, usePath } from '../lib/router.ts'
import { act, toast, useVenue } from '../lib/store.ts'
import { Button, Confirm, Dialog, Empty, Input, Menu, Segmented } from '../ui/kit.tsx'
import { useSortable } from '../ui/Sortable.tsx'
import { Icon } from '../ui/icons.tsx'
import { ItemEditor, SectionSettings } from './ItemEditor.tsx'
import { Thumb } from './MediaPicker.tsx'
import { TapBoard } from './TapBoard.tsx'

export function MenuPage() {
  const snap = useVenue()
  const [, sectionId] = usePath()
  const [adding, setAdding] = useState(false)
  const sortable = useSortable(snap.sections, (ids) => void act('menu.order_sections', { ids }))
  const section = snap.sections.find((s) => s.id === sectionId) ?? snap.sections[0]

  return (
    <>
      <div className="page-head">
        <h1>Menu</h1>
        <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
          Add a section
        </Button>
      </div>
      {snap.sections.length === 0 ? (
        <Empty icon="list" title="Your menu is empty">
          <p>A section is a part of your menu with its own heading: On tap, Cocktails, Burgers, Coffee.</p>
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Add a section
          </Button>
        </Empty>
      ) : (
        <>
          <div className="tabs" role="tablist">
            {sortable.items.map((s) => {
              const count = snap.items.filter((i) => i.sectionId === s.id && i.status !== 'off').length
              return (
                <button type="button" role="tab" key={s.id} className="tab" aria-selected={s.id === section?.id} {...sortable.item(s.id)} {...sortable.handle(s.id)} onClick={() => navigate(`/menu/${s.id}`)}>
                  {s.name}
                  <span className="tab-count">{count}</span>
                </button>
              )
            })}
          </div>
          {section && <SectionView key={section.id} snap={snap} section={section} />}
        </>
      )}
      {adding && <AddSection onClose={() => setAdding(false)} />}
    </>
  )
}

const KIND_HINT: Record<SectionKind, string> = {
  tap: 'Numbered taps. Put any beer on any tap.',
  drink: 'Wine, spirits, bottles: producer, strength, a price per measure.',
  cocktail: 'Ingredients, one price, a photo.',
  food: 'Description, dietary tags, a photo.',
  other: 'Just names and prices. Coffee, sides, anything.',
}

function AddSection({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<SectionKind>('food')
  const [name, setName] = useState('')
  const create = async () => {
    const made = await act<Section>('menu.add_section', { name, kind })
    if (made) navigate(`/menu/${made.id}`)
    onClose()
  }
  return (
    <Dialog
      title="Add a section"
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={() => void create()}>
          Add section
        </Button>
      }
    >
      <div className="fields">
        <div className="choice-list">
          {SECTION_KINDS.map((k) => (
            <button type="button" key={k} className="choice" data-on={kind === k ? '' : undefined} onClick={() => setKind(k)}>
              <b>{SECTION_KIND_INFO[k].label}</b>
              <span>{KIND_HINT[k]}</span>
            </button>
          ))}
        </div>
        <label className="field">
          <span className="field-label">What is it called on the screen?</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={SECTION_KIND_INFO[kind].suggest} onKeyDown={(e) => e.key === 'Enter' && void create()} />
        </label>
      </div>
    </Dialog>
  )
}

function SectionView({ snap, section }: { snap: Snapshot; section: Section }) {
  const [settings, setSettings] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const isTap = section.kind === 'tap'
  const [view, setView] = useState<'taps' | 'all'>('taps')
  const items = snap.items.filter((i) => i.sectionId === section.id).sort((a, b) => a.position - b.position)
  const editingItem = items.find((i) => i.id === editing)
  return (
    <section className="card">
      <header className="panel-head">
        <Input className="input-bare panel-name" value={section.name} onCommit={(name) => void act('menu.update_section', { id: section.id, name })} ariaLabel="Section name" />
        <span className="panel-space" />
        {isTap && (
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: 'taps', label: 'Taps' },
              { value: 'all', label: `All beers (${items.length})` },
            ]}
          />
        )}
        <Button small icon="sliders" onClick={() => setSettings(true)}>
          Section settings
        </Button>
      </header>
      {isTap && view === 'taps' ? (
        <TapBoard snap={snap} section={section} items={items} onOpen={setEditing} />
      ) : (
        <ItemList snap={snap} section={section} items={items} onOpen={setEditing} />
      )}
      {settings && <SectionSettings snap={snap} section={section} onClose={() => setSettings(false)} />}
      {editingItem && <ItemEditor snap={snap} section={section} item={editingItem} onClose={() => setEditing(null)} />}
    </section>
  )
}

/** One box per price column. Empty means that size is not sold. */
export function PriceBoxes({ snap, section, item }: { snap: Snapshot; section: Section; item: Item }) {
  const labels = servingKeys(section)
  const { currency } = snap.venue
  return (
    <span className="price-boxes" data-beer={section.kind === 'tap' ? '' : undefined}>
      {labels.map((label) => (
        <label key={label} className="price-box">
          <span>{servingName(section, label, item)}</span>
          <Input
            className="input-price"
            inputMode="decimal"
            value={priceInput(item.prices[label], currency)}
            placeholder="0.00"
            ariaLabel={`${item.name} ${servingName(section, label, item) || 'price'}`}
            onCommit={(text) => {
              const parsed = parsePrice(text, currency)
              if (parsed === undefined) return toast('That price could not be read. Use numbers, like 6.50.', 'error')
              const prices = { ...item.prices }
              if (parsed === null) delete prices[label]
              else prices[label] = parsed
              void act('menu.update_item', { id: item.id, prices })
            }}
          />
        </label>
      ))}
    </span>
  )
}

/** The price column headings, shown once above a list rather than on every row. */
export function PriceHead({ section, end }: { section: Section; end: 'tap' | 'item' }) {
  if (section.kind === 'tap') return <div className="tap-column-spacer" aria-hidden />
  if (section.priceLabels.length === 0) return null
  return (
    <div className="list-head" aria-hidden>
      <span className="price-boxes">
        {section.priceLabels.map((label) => (
          <span key={label} className="price-head">
            {label}
          </span>
        ))}
      </span>
      <span className="row-end" data-end={end} />
    </div>
  )
}

const STATUS_HELP = {
  on: 'Showing on the screens',
  out: 'Run out for now. Customers see it crossed out, or not at all: Section settings decides.',
  off: 'Kept here, not shown on any screen',
}

/** On the menu, sold out for now, or off the menu: one tap each. The same switch everywhere. */
export function StatusSwitch({ item, tap }: { item: Item; tap?: boolean }) {
  const set = (status: ItemStatus) =>
    void act('menu.set_status', { id: item.id, status }, (s) => ({ ...s, items: s.items.map((i) => (i.id === item.id ? { ...i, status } : i)) }))
  const options: { value: ItemStatus; label: string; title: string }[] = [
    { value: 'on', label: 'On', title: STATUS_HELP.on },
    { value: 'out', label: 'Sold out', title: STATUS_HELP.out },
  ]
  // A beer comes off the screens by coming off its tap, so a tap has no "Off".
  if (!tap) options.push({ value: 'off', label: 'Off', title: STATUS_HELP.off })
  return <Segmented ariaLabel={`${item.name}: on the menu?`} value={item.status} onChange={set} options={options} />
}

function ItemList({ snap, section, items, onOpen }: { snap: Snapshot; section: Section; items: Item[]; onOpen: (id: string) => void }) {
  const [name, setName] = useState('')
  const [deleting, setDeleting] = useState<Item | null>(null)
  const sortable = useSortable(items, (ids) => void act('menu.order_items', { ids }))
  const info = SECTION_KIND_INFO[section.kind]
  const add = async () => {
    const value = name.trim()
    if (!value) return
    setName('')
    const made = await act<Item>('menu.add_item', { sectionId: section.id, name: value })
    // A new cocktail is looked up straight away, so its ingredients arrive by themselves.
    if (made && section.kind === 'cocktail' && snap.ai.research) void lookUp(made)
  }
  const adder = (
    <div className="item-add">
      <Icon name="plus" />
      <input className="input input-bare" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void add()} placeholder={section.kind === 'tap' ? 'Add a beer to the list' : `Add to ${section.name}`} aria-label="Name of a new item" />
      {name.trim() && (
        <Button small variant="primary" onClick={() => void add()}>
          Add
        </Button>
      )}
    </div>
  )
  return (
    <div className="items">
      {adder}
      {items.length === 0 && <p className="muted items-empty">Nothing here yet. Type a name above and press Enter.</p>}
      {items.length > 0 && <PriceHead section={section} end="item" />}
      {sortable.items.map((item) => {
        const media = snap.media.find((m) => m.id === item.imageId)
        const unpriced = Object.keys(item.prices).length === 0
        return (
          <div className="item-row" key={item.id} data-status={item.status} {...sortable.item(item.id)}>
            <span className="grip" {...sortable.handle(item.id)} title="Drag to reorder">
              <Icon name="grip" />
            </span>
            <button type="button" className="item-thumb" onClick={() => onOpen(item.id)} title="Open">
              {media ? <Thumb media={media} /> : <Icon name="image" />}
            </button>
            <button type="button" className="item-main" onClick={() => onOpen(item.id)}>
              <b>
                {item.name}
                {unpriced && item.status === 'on' && <span className="pill pill-warn">No price yet</span>}
              </b>
              <span className="muted">{[item.maker, item.style, item.abv !== null ? `${item.abv}%` : ''].filter(Boolean).join(' · ') || item.description || `Add ${info.descriptionLabel.toLowerCase()}`}</span>
            </button>
            <PriceBoxes snap={snap} section={section} item={item} />
            <span className="row-end" data-end="item">
              {section.kind === 'tap' ? <span className="pill">{item.tap ? `Tap ${item.tap}` : 'Not on'}</span> : <StatusSwitch item={item} />}
              <Menu
                label={`More for ${item.name}`}
                items={[
                  { label: 'Edit', icon: 'sliders', onSelect: () => onOpen(item.id) },
                  { label: 'Delete', icon: 'trash', danger: true, onSelect: () => setDeleting(item) },
                ]}
              />
            </span>
          </div>
        )
      })}
      {deleting && (
        <Confirm
          title={`Delete ${deleting.name}?`}
          body="It is removed for good. To take it off the screens but keep it, switch it Off instead."
          action="Delete"
          onConfirm={() => void act('menu.delete_item', { id: deleting.id })}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  )
}

interface Research {
  known: boolean
  description: string
  glass: string
  garnish: string
  appearance: string
}

/** Looks an item up on the web and fills in what it finds. */
export async function lookUp(item: Item): Promise<Research | undefined> {
  const found = await act<Research>('ai.research_item', { name: item.name })
  if (!found) return undefined
  if (!found.known) {
    toast(`“${item.name}” is not one we could find. Describe it yourself.`)
    return found
  }
  if (!item.description && found.description) await act('menu.update_item', { id: item.id, description: found.description })
  return found
}
