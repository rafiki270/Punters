import { ITEM_TAGS, servingKeys, servingName, type Item, type ItemTag, SECTION_KINDS, SECTION_KIND_INFO, type Section, type Snapshot, parsePrice, priceInput } from '@punters/shared'
import { useState } from 'react'
import { act, toast } from '../lib/store.ts'
import { pickUrl } from '../stage/Picture.tsx'
import { Button, Confirm, Dialog, Field, Input, Segmented } from '../ui/kit.tsx'
import { BeerBadge, ServingFields } from './BeerDetails.tsx'
import { MediaPicker } from './MediaPicker.tsx'
import { EnhanceDialog, useJob } from './MediaTools.tsx'
import { PriceBoxes, StatusSwitch, lookUp } from './MenuPage.tsx'

const TAG_NAME: Record<ItemTag, string> = {
  vegan: 'Vegan',
  vegetarian: 'Vegetarian',
  'gluten-free': 'Gluten-free',
  'dairy-free': 'Dairy-free',
  'alcohol-free': 'Alcohol-free',
  spicy: 'Spicy',
  new: 'New',
  guest: 'Guest',
}

interface Props {
  snap: Snapshot
  section: Section
  item: Item
  onClose: () => void
}

export function ItemEditor({ snap, section, item, onClose }: Props) {
  const info = SECTION_KIND_INFO[section.kind]
  const [picking, setPicking] = useState(false)
  const [enhancing, setEnhancing] = useState(false)
  const [looking, setLooking] = useState(false)
  const [found, setFound] = useState<{ known: boolean; glass: string; garnish: string; appearance: string } | null>(null)
  const [confirm, setConfirm] = useState(false)
  const photo = snap.media.find((m) => m.id === item.imageId)
  const generating = useJob(snap, (j) => j.type === 'generate' && j.itemId === item.id)
  const save = (patch: Partial<Item>) => void act('menu.update_item', { id: item.id, ...patch })

  const research = async () => {
    setLooking(true)
    const result = await lookUp(item)
    setLooking(false)
    if (result) setFound(result)
  }

  return (
    <Dialog title={item.name} size="wide" onClose={onClose}>
      <div className="item-edit">
        <div className="item-photo">
          {section.kind === 'tap' && <BeerBadge snap={snap} item={item} />}
          <div className="photo-box" data-busy={generating.running ? '' : undefined}>
            {photo ? <img src={pickUrl(photo, 'md')} alt="" /> : <span className="muted">No photo</span>}
            {generating.running && <div className="photo-busy"><span className="spin" /> Making a picture…</div>}
          </div>
          <div className="row-gap">
            <Button small icon="image" onClick={() => setPicking(true)}>
              {photo ? 'Change' : 'Choose or upload'}
            </Button>
            {photo && (
              <Button small icon="wand" onClick={() => setEnhancing(true)}>
                Make it look better
              </Button>
            )}
            {photo && <Button small variant="quiet" onClick={() => save({ imageId: null })}>Remove</Button>}
          </div>
          <Button
            icon="sparkle"
            busy={generating.running}
            disabled={!snap.ai.images}
            title={snap.ai.images ? 'Looks up what it looks like, then makes an original photo' : 'Needs an image AI key. Add one in Settings.'}
            onClick={() => void act('ai.generate_item_photo', { itemId: item.id })}
          >
            Generate picture
          </Button>
          {!snap.ai.images && <p className="muted small">Generating pictures needs an image AI key. Add one in Settings.</p>}
          {generating.failed && <p className="error-text small">{generating.failed}</p>}
        </div>

        <div className="fields">
          <Field label="Name">
            <Input value={item.name} onCommit={(name) => name.trim() && save({ name })} />
          </Field>
          {info.makerLabel && (
            <div className="fields fields-2">
              <Field label={info.makerLabel}>
                <Input value={item.maker} onCommit={(maker) => save({ maker })} />
              </Field>
              <Field label="Style">
                <Input value={item.style} onCommit={(style) => save({ style })} placeholder={section.kind === 'tap' ? 'Pale ale' : ''} />
              </Field>
            </div>
          )}
          {info.showsStrength && (
            <div className="fields fields-2">
              <Field label="Strength (% ABV)">
                <Input inputMode="decimal" value={item.abv === null ? '' : String(item.abv)} onCommit={(v) => save({ abv: v.trim() === '' || Number.isNaN(Number(v)) ? null : Math.min(100, Math.max(0, Number(v))) })} />
              </Field>
              <Field label="From">
                <Input value={item.origin} onCommit={(origin) => save({ origin })} placeholder="Where it is made" />
              </Field>
            </div>
          )}
          <Field
            label={info.descriptionLabel}
            hint={
              snap.ai.research ? (
                <Button small variant="quiet" icon="search" busy={looking} onClick={() => void research()}>
                  Look it up
                </Button>
              ) : section.kind === 'cocktail' ? (
                'With an Anthropic key (Settings), Punters looks a cocktail up and fills this in.'
              ) : undefined
            }
          >
            <Input multiline value={item.description} onCommit={(description) => save({ description })} />
          </Field>
          {found?.known && (
            <div className="found">
              <b>What we found</b>
              <span>{found.appearance}</span>
              <span className="muted">{[found.glass && `Glass: ${found.glass}`, found.garnish && `Garnish: ${found.garnish}`].filter(Boolean).join(' · ')}</span>
            </div>
          )}
          {section.kind === 'tap' && <ServingFields section={section} item={item} />}
          <Field label={section.priceLabels.length > 0 ? 'Prices' : 'Price'}>
            <PriceBoxes snap={snap} section={section} item={item} />
          </Field>
          <Field label="Tags">
            <div className="chips">
              {ITEM_TAGS.map((tag) => (
                <button type="button" key={tag} className="chip-btn" data-on={item.tags.includes(tag) ? '' : undefined} onClick={() => save({ tags: item.tags.includes(tag) ? item.tags.filter((t) => t !== tag) : [...item.tags, tag] })}>
                  {TAG_NAME[tag]}
                </button>
              ))}
            </div>
          </Field>
          {section.kind === 'tap' ? (
            <div className="fields fields-2">
              <Field label="Colour of the beer" hint="Shown as a dot beside the name.">
                <div className="row-gap">
                  <input type="color" className="color-input" value={item.color ?? '#d9a441'} onChange={(e) => save({ color: e.target.value })} aria-label="Beer colour" />
                  {item.color && <Button small variant="quiet" onClick={() => save({ color: null })}>No dot</Button>}
                </div>
              </Field>
              <Field label="On the bar">
                <span className="pill">{item.tap ? `On tap ${item.tap}` : 'Not on a tap'}</span>
              </Field>
            </div>
          ) : (
            <Field label="On the menu?">
              <StatusSwitch item={item} />
            </Field>
          )}
          {snap.sections.length > 1 && (
            <Field label="Section">
              <select className="input" value={item.sectionId} onChange={(e) => { save({ sectionId: e.target.value }); onClose() }}>
                {snap.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div>
            <Button variant="danger" icon="trash" onClick={() => setConfirm(true)}>
              Delete
            </Button>
          </div>
        </div>
      </div>
      {picking && (
        <MediaPicker snap={snap} imagesOnly title={`A photo of ${item.name}`} onPick={(media) => { save({ imageId: media.id }); setPicking(false) }} onClose={() => setPicking(false)} />
      )}
      {enhancing && photo && (
        <EnhanceDialog snap={snap} media={photo} onUse={(media) => { save({ imageId: media.id }); toast('The better photo is on the menu.') }} onClose={() => setEnhancing(false)} />
      )}
      {confirm && (
        <Confirm
          title={`Delete ${item.name}?`}
          body="It is removed for good. To take it off the screens but keep it, switch it Off instead."
          action="Delete"
          onConfirm={() => { void act('menu.delete_item', { id: item.id }); onClose() }}
          onClose={() => setConfirm(false)}
        />
      )}
    </Dialog>
  )
}

export function SectionSettings({ snap, section, onClose }: { snap: Snapshot; section: Section; onClose: () => void }) {
  const [confirm, setConfirm] = useState(false)
  const [label, setLabel] = useState('')
  const save = (patch: Partial<Section>) => void act('menu.update_section', { id: section.id, ...patch })
  const count = snap.items.filter((i) => i.sectionId === section.id).length
  const addLabel = () => {
    const value = label.trim()
    if (!value || section.priceLabels.includes(value) || section.priceLabels.length >= 4) return
    save({ priceLabels: [...section.priceLabels, value] })
    setLabel('')
  }
  return (
    <Dialog title={`${section.name}: settings`} onClose={onClose}>
      <div className="fields">
        <Field label="What kind of section is it?" hint="Decides which details an item can have.">
          <select className="input" value={section.kind} onChange={(e) => save({ kind: e.target.value as Section['kind'] })}>
            {SECTION_KINDS.map((k) => (
              <option key={k} value={k}>
                {SECTION_KIND_INFO[k].label}
              </option>
            ))}
          </select>
        </Field>
        {section.kind === 'tap' && (
          <Field label="Taps on the bar">
            <Input className="input-short" type="number" inputMode="numeric" value={String(section.taps)} onCommit={(v) => save({ taps: Math.min(400, Math.max(0, Math.round(Number(v) || 0))) })} />
          </Field>
        )}
        {section.kind === 'tap' ? <ServingFields section={section} /> : <Field label="Price columns" hint="One price per item? Leave this empty. Sizes such as Pint and Half, or Single and Meal, each get a column.">
          <div className="chips">
            {section.priceLabels.map((l) => (
              <button type="button" key={l} className="chip-btn" data-on="" onClick={() => save({ priceLabels: section.priceLabels.filter((x) => x !== l) })} title="Remove this column">
                {l} ×
              </button>
            ))}
            {section.priceLabels.length < 4 && (
              <input className="input input-short" value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addLabel()} onBlur={addLabel} placeholder="Add a size" aria-label="New price column" />
            )}
          </div>
        </Field>}
        <Field label="Usual prices" hint="A new item starts with these, so only the odd ones need typing.">
          <span className="price-boxes">
            {servingKeys(section).map((l) => (
              <label key={l} className="price-box">
                <span>{servingName(section, l)}</span>
                <Input
                  className="input-price"
                  inputMode="decimal"
                  placeholder="0.00"
                  ariaLabel={`Usual price ${l}`}
                  value={priceInput(section.defaultPrices[l], snap.venue.currency)}
                  onCommit={(text) => {
                    const parsed = parsePrice(text, snap.venue.currency)
                    if (parsed === undefined) return toast('That price could not be read. Use numbers, like 6.50.', 'error')
                    const defaultPrices = { ...section.defaultPrices }
                    if (parsed === null) delete defaultPrices[l]
                    else defaultPrices[l] = parsed
                    save({ defaultPrices })
                  }}
                />
              </label>
            ))}
          </span>
        </Field>
        <Field label="When something runs out">
          <Segmented
            value={section.soldOut}
            onChange={(soldOut) => save({ soldOut })}
            options={[
              { value: 'strike', label: 'Cross it out on the screen' },
              { value: 'hide', label: 'Take it off the screen' },
            ]}
          />
        </Field>
        <div>
          <Button variant="danger" icon="trash" onClick={() => setConfirm(true)}>
            Delete this section
          </Button>
        </div>
      </div>
      {confirm && (
        <Confirm
          title={`Delete ${section.name}?`}
          body={count > 0 ? `The section and the ${count} ${count === 1 ? 'item' : 'items'} in it are removed for good.` : 'The section is removed.'}
          action="Delete section"
          onConfirm={() => { void act('menu.delete_section', { id: section.id }); onClose() }}
          onClose={() => setConfirm(false)}
        />
      )}
    </Dialog>
  )
}
