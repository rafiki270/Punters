import { servingKeys, servingName, type Item, type Section, type Snapshot } from '@punters/shared'
import { useState } from 'react'
import { act } from '../lib/store.ts'
import { pickUrl } from '../stage/Picture.tsx'
import { Button, Field, Input, Segmented } from '../ui/kit.tsx'
import { MediaPicker } from './MediaPicker.tsx'

export function ServingFields({ section, item }: { section: Section; item?: Item }) {
  const target = item ?? section
  const save = (names: Record<string, string>) => void act(item ? 'menu.update_item' : 'menu.update_section', { id: target.id, servingNames: names })
  return <div className="fields">
    <div className="fields fields-2">
      {servingKeys(section).map((key, index) => (
        <Field key={key} label={`Serving ${index + 1}`}>
          <Input value={servingName(section, key, item)} placeholder="No size label"
            onCommit={(value) => save({ ...target.servingNames, [key]: value.trim() })} />
        </Field>
      ))}
    </div>
    <span className="muted small">{item ? 'Change a size for this beer, or clear its label to show just the price.' : 'Use your own sizes, such as Half and Pint or 0.3 L and 0.5 L. A blank price stays off the TV.'}</span>
    {item && Object.keys(item.servingNames ?? {}).length > 0 && <Button small onClick={() => save({})}>Use section sizes</Button>}
  </div>
}

export function BeerBadge({ snap, item }: { snap: Snapshot; item: Item }) {
  const [choosing, choose] = useState(false)
  const badge = snap.media.find((m) => m.id === item.badgeId)
  const save = (patch: Partial<Item>) => void act('menu.update_item', { id: item.id, ...patch })
  return <section className="beer-badge-editor">
    <b>Beer badge</b>
    <div className="row-gap">
      {badge && <img className="beer-badge" width={item.badgeSize} height={item.badgeSize} src={pickUrl(badge, 'thumb')} alt={`${item.name} badge`} />}
      <Button small icon="image" onClick={() => choose(true)}>{badge ? 'Change badge' : 'Choose or upload badge'}</Button>
      {badge && <Button small variant="quiet" onClick={() => save({ badgeId: null })}>Remove badge</Button>}
    </div>
    {badge && <Segmented ariaLabel="Badge size" value={item.badgeSize ?? 56}
      options={[{value:32,label:'Small'},{value:56,label:'Medium'},{value:84,label:'Large'}]}
      onChange={(badgeSize) => save({ badgeSize })} />}
    {choosing && <MediaPicker imagesOnly snap={snap} title={`Badge for ${item.name}`} onClose={() => choose(false)}
      onPick={(media) => { save({ badgeId: media.id }); choose(false) }} />}
  </section>
}
