import { BadgeSize, ServingNames, ITEM_STATUSES, ITEM_TAGS, SECTION_KINDS } from '@punters/shared'
import { z } from 'zod'
import { UserError } from '../errors.ts'
import {
  addItem,
  addSection,
  assignTap,
  clearTap,
  deleteItem,
  deleteSection,
  getItem,
  history,
  reorder,
  updateItem,
  updateSection,
} from '../store/menu.ts'
import { defineOp } from './registry.ts'

const Prices = z.record(z.string(), z.number().int().nonnegative())
const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/)

const ItemFields = {
  maker: z.string().max(120).optional().describe('Brewery, producer or distillery.'),
  style: z.string().max(80).optional(),
  abv: z.number().min(0).max(100).nullable().optional().describe('Strength in percent.'),
  origin: z.string().max(80).optional(),
  description: z.string().max(600).optional().describe('Description, or ingredients for a cocktail.'),
  prices: Prices.optional().describe(
    'Price in minor units (pence, cents) for each of the section\'s price labels, e.g. {"Pint": 620, "Half": 320}. Use the key "" when the section has a single price.',
  ),
  badgeId: z.string().min(1).nullable().optional().describe("Circular beer badge from the venue media library."),
  badgeSize: BadgeSize.optional().describe("TV badge diameter in stage units."),
  servingNames: ServingNames.optional().describe("Override serving names by price key. An empty name shows just the amount."),
  imageId: z.string().nullable().optional(),
  tags: z.array(z.enum(ITEM_TAGS)).optional(),
  color: Color.nullable().optional().describe('Colour swatch, e.g. the colour of a beer.'),
  status: z.enum(ITEM_STATUSES).optional().describe('on = showing, out = sold out for now, off = kept but not shown.'),
}

defineOp({
  name: 'menu.add_section',
  summary:
    'Adds a menu section. kind decides which fields items offer: tap (numbered taps, brewery, strength, pint/half prices), drink, cocktail, food, other.',
  input: z.object({ name: z.string().max(80), kind: z.enum(SECTION_KINDS), taps: z.number().int().min(0).max(400).optional() }),
  run: ({ app, venueId }, input) => addSection(app.db, venueId, input),
})

defineOp({
  name: 'menu.update_section',
  summary:
    'Renames a section or changes its kind, price column labels (e.g. ["Pint","Half"]; empty for a single price), default prices for new items, how sold-out items appear (strike or hide) and the number of taps.',
  input: z.object({
    id: z.string(),
    name: z.string().min(1).max(80).optional(),
    kind: z.enum(SECTION_KINDS).optional(),
    priceLabels: z.array(z.string().min(1).max(24)).max(4).optional(),
    servingNames: ServingNames.optional().describe("Default beer serving names by price key, in display order from priceLabels."),
    defaultPrices: Prices.optional(),
    soldOut: z.enum(['strike', 'hide']).optional(),
    taps: z.number().int().min(0).max(400).optional(),
  }),
  run: ({ app, venueId }, { id, ...patch }) => updateSection(app.db, venueId, id, patch),
})

defineOp({
  name: 'menu.delete_section',
  summary: 'Deletes a section and every item in it.',
  input: z.object({ id: z.string() }),
  run: ({ app, venueId }, { id }) => deleteSection(app.db, venueId, id),
})

defineOp({
  name: 'menu.order_sections',
  summary: 'Sets the order of sections. Pass every section id in the wanted order.',
  input: z.object({ ids: z.array(z.string()) }),
  run: ({ app, venueId }, { ids }) => reorder(app.db, 'section', venueId, ids),
})

defineOp({
  name: 'menu.add_item',
  summary:
    'Adds an item to a section. Only the name is required. In a tap section a new beer waits in the library until taps.assign puts it on a tap.',
  input: z.object({ sectionId: z.string(), name: z.string().min(1).max(120), ...ItemFields }),
  run: ({ app, venueId }, { sectionId, ...input }) => addItem(app.db, venueId, sectionId, input),
})

defineOp({
  name: 'menu.update_item',
  summary: 'Changes any fields of an item, including moving it to another section with sectionId.',
  input: z.object({ id: z.string(), name: z.string().min(1).max(120).optional(), sectionId: z.string().optional(), ...ItemFields }),
  run: ({ app, venueId }, { id, ...patch }) => updateItem(app.db, venueId, id, patch),
})

defineOp({
  name: 'menu.set_status',
  summary:
    'The quick switch: on puts an item on the menu, out marks it sold out for now, off takes it off the menu but keeps it. Use this to enable or disable a cocktail.',
  input: z.object({ id: z.string(), status: z.enum(ITEM_STATUSES) }),
  run: ({ app, venueId }, { id, status }) => {
    const item = getItem(app.db, venueId, id)
    if (status === 'on' && item.tap === null) {
      // A beer in a tap section shows only while it is on a tap.
      const section = app.db.get<{ kind: string }>('SELECT kind FROM section WHERE id = ?', item.sectionId)
      if (section?.kind === 'tap') throw new UserError('Put this beer on a tap to show it.')
    }
    return updateItem(app.db, venueId, id, { status })
  },
})

defineOp({
  name: 'menu.delete_item',
  summary: 'Deletes an item for good. To hide it but keep it, use menu.set_status with off.',
  input: z.object({ id: z.string() }),
  run: ({ app, venueId }, { id }) => deleteItem(app.db, venueId, id),
})

defineOp({
  name: 'menu.order_items',
  summary: 'Sets the order of items within a section. Pass the item ids in the wanted order.',
  input: z.object({ ids: z.array(z.string()) }),
  run: ({ app, venueId }, { ids }) => reorder(app.db, 'item', venueId, ids),
})

defineOp({
  name: 'taps.assign',
  summary:
    'Puts a beer on a tap. Give itemId for a beer already in the section, or name to create it. Whatever was on that tap goes back to the library; the beer leaves any tap it was on.',
  input: z.object({
    sectionId: z.string(),
    tap: z.number().int().min(1),
    itemId: z.string().optional(),
    name: z.string().min(1).max(120).optional(),
  }),
  run: ({ app, venueId }, { sectionId, tap, itemId, name }) => {
    if (!itemId && !name) throw new UserError('Say which beer: an itemId, or a name to create.')
    return app.db.tx(() => {
      const target = itemId ?? addItem(app.db, venueId, sectionId, { name: name! }).id
      return assignTap(app.db, venueId, sectionId, tap, target)
    })
  },
})

defineOp({
  name: 'taps.clear',
  summary: 'Empties a tap. The beer goes back to the library.',
  input: z.object({ sectionId: z.string(), tap: z.number().int().min(1) }),
  run: ({ app, venueId }, { sectionId, tap }) => clearTap(app.db, venueId, sectionId, tap),
})

defineOp({
  name: 'taps.history',
  summary: 'What has been on the taps and when: tapped, replaced, cleared, sold out. Filter by section and tap number.',
  input: z.object({ sectionId: z.string().optional(), tap: z.number().int().optional(), limit: z.number().int().min(1).max(500).optional() }),
  readOnly: true,
  run: ({ app, venueId }, input) => history(app.db, venueId, input),
})
