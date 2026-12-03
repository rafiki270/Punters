import { z } from 'zod'
import type { LayoutId, SectionKind, Slide } from './types.ts'

/**
 * "auto" picks the biggest text at which everything fits one page. A number is
 * the user's own choice after pressing bigger or smaller: the name text size in
 * stage units for a list, or the number of cards across for photo cards.
 */
const Size = z.union([z.literal('auto'), z.number().min(1).max(120)])
export type Size = z.infer<typeof Size>

const SectionPick = z.union([z.literal('all'), z.array(z.string())])

/**
 * One picture area of a slide. Each area chooses for itself how its picture is
 * scaled: "cover" fills the area and crops what overflows (aspect fill),
 * "contain" shows the whole picture inside it (aspect fit).
 */
const Picture = z.object({ id: z.string().nullable().default(null), fit: z.enum(['cover', 'contain']).default('cover') })
export type Picture = z.infer<typeof Picture>
const Pictures = z.array(Picture).max(4)

const MenuConfig = z.object({
  /** Which sections to list, in menu order. "all" follows the menu as it grows. */
  sections: SectionPick.default('all'),
  columns: z.union([z.literal('auto'), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).default('auto'),
  size: Size.default('auto'),
  /** Second line under each name: maker, style, strength or the description. */
  details: z.boolean().default(true),
  photos: z.boolean().default(true),
  title: z.string().max(60).default(''),
})
export type MenuConfig = z.infer<typeof MenuConfig>

const MenuMediaConfig = MenuConfig.extend({
  /** One picture, or two stacked along the menu. */
  pictures: Pictures.default([{ id: null, fit: 'cover' }]),
  /** Where the pictures sit relative to the menu. */
  side: z.enum(['left', 'right', 'top', 'bottom']).default('right'),
  /** Share of the screen the pictures take, in percent. */
  share: z.union([z.literal(33), z.literal(40), z.literal(50)]).default(40),
})
export type MenuMediaConfig = z.infer<typeof MenuMediaConfig>

const CardsConfig = z.object({
  sections: SectionPick.default('all'),
  size: Size.default('auto'),
  title: z.string().max(60).default(''),
})
export type CardsConfig = z.infer<typeof CardsConfig>

const FeatureConfig = z.object({
  itemId: z.string().nullable().default(null),
  tagline: z.string().max(60).default(''),
})
export type FeatureConfig = z.infer<typeof FeatureConfig>

const MediaConfig = z.object({
  pictures: Pictures.default([{ id: null, fit: 'cover' }]),
  /** A line of text across the foot of the picture, e.g. "Happy birthday Sam". */
  caption: z.string().max(80).default(''),
  logo: z.boolean().default(false),
})
export type MediaConfig = z.infer<typeof MediaConfig>

export const ARRANGEMENTS = ['side', 'stack', 'three', 'big-left', 'grid'] as const
export type Arrangement = (typeof ARRANGEMENTS)[number]

/** How many pictures each arrangement holds. */
export const ARRANGEMENT_COUNT: Record<Arrangement, number> = { side: 2, stack: 2, three: 3, 'big-left': 3, grid: 4 }

const PicturesConfig = z.object({
  pictures: Pictures.default([]),
  /** side: two across. stack: two, one above the other. three: three across.
   *  big-left: one large with two small beside it. grid: four, two by two. */
  arrange: z.enum(ARRANGEMENTS).default('side'),
  logo: z.boolean().default(false),
})
export type PicturesConfig = z.infer<typeof PicturesConfig>

const MessageConfig = z.object({
  title: z.string().max(80).default(''),
  body: z.string().max(400).default(''),
  /** Optional picture behind the words. */
  pictures: Pictures.default([]),
})
export type MessageConfig = z.infer<typeof MessageConfig>

export const LAYOUT_SCHEMAS = {
  menu: MenuConfig,
  'menu-media': MenuMediaConfig,
  cards: CardsConfig,
  feature: FeatureConfig,
  media: MediaConfig,
  pictures: PicturesConfig,
  message: MessageConfig,
} as const

export interface ConfigOf {
  menu: MenuConfig
  'menu-media': MenuMediaConfig
  cards: CardsConfig
  feature: FeatureConfig
  media: MediaConfig
  pictures: PicturesConfig
  message: MessageConfig
}

/**
 * The layouts offered when adding a slide: a renderer with its arrangement
 * already chosen. Picking one is a starting point; everything stays editable,
 * and a slide can be switched to any other layout later.
 */
export interface Design {
  id: string
  name: string
  hint: string
  layout: LayoutId
  config: Record<string, unknown>
}

const fill = (n: number, fit: Picture['fit'] = 'cover') => Array.from({ length: n }, () => ({ id: null, fit }))

export const DESIGNS: Design[] = [
  { id: 'menu', name: 'Menu', hint: 'Your menu, filling the screen.', layout: 'menu', config: {} },
  { id: 'picture-left', name: 'Picture left, menu right', hint: 'One picture beside the menu.', layout: 'menu-media', config: { side: 'left', pictures: fill(1) } },
  { id: 'picture-right', name: 'Menu left, picture right', hint: 'One picture beside the menu.', layout: 'menu-media', config: { side: 'right', pictures: fill(1) } },
  { id: 'two-right', name: 'Menu left, two pictures right', hint: 'A menu column, two pictures one under the other.', layout: 'menu-media', config: { side: 'right', pictures: fill(2) } },
  { id: 'two-left', name: 'Two pictures left, menu right', hint: 'Two pictures one under the other, then the menu.', layout: 'menu-media', config: { side: 'left', pictures: fill(2) } },
  { id: 'picture-top', name: 'Picture above, menu below', hint: 'A banner picture over the menu.', layout: 'menu-media', config: { side: 'top', share: 33, pictures: fill(1) } },
  { id: 'picture-bottom', name: 'Menu above, picture below', hint: 'The menu over a banner picture.', layout: 'menu-media', config: { side: 'bottom', share: 33, pictures: fill(1) } },
  { id: 'cards', name: 'Photo cards', hint: 'A grid of items with their photos.', layout: 'cards', config: {} },
  { id: 'feature', name: 'Featured item', hint: 'One item, big, with its photo.', layout: 'feature', config: {} },
  { id: 'full', name: 'Full-screen picture', hint: 'One picture or video, edge to edge.', layout: 'media', config: {} },
  { id: 'pair', name: 'Two pictures side by side', hint: 'Such as two portrait posters.', layout: 'pictures', config: { arrange: 'side', pictures: fill(2, 'contain') } },
  { id: 'pair-stack', name: 'Two pictures stacked', hint: 'One above the other.', layout: 'pictures', config: { arrange: 'stack', pictures: fill(2) } },
  { id: 'three', name: 'Three pictures', hint: 'Three across.', layout: 'pictures', config: { arrange: 'three', pictures: fill(3) } },
  { id: 'big-left', name: 'One big, two small', hint: 'A large picture with two beside it.', layout: 'pictures', config: { arrange: 'big-left', pictures: fill(3) } },
  { id: 'grid', name: 'Four pictures', hint: 'Two by two.', layout: 'pictures', config: { arrange: 'grid', pictures: fill(4) } },
  { id: 'message', name: 'Message', hint: 'A headline and a few words, over a picture if you like.', layout: 'message', config: {} },
]

/** The design a slide matches most closely, for naming it in the admin. */
export function designOf(slide: Pick<Slide, 'layout' | 'config'>): Design {
  const config = slideConfig(slide.layout, slide.config) as { side?: string; arrange?: string; pictures?: Picture[] }
  const match = DESIGNS.find((d) => {
    if (d.layout !== slide.layout) return false
    if (d.layout === 'menu-media') return d.config.side === config.side && (d.config.pictures as Picture[]).length === (config.pictures?.length ?? 1)
    if (d.layout === 'pictures') return d.config.arrange === config.arrange
    return true
  })
  return match ?? DESIGNS.find((d) => d.layout === slide.layout) ?? DESIGNS[0]!
}

/** How many picture areas a slide has: [fewest, most]. */
function pictureCount(layout: LayoutId, config: { arrange?: Arrangement }): [number, number] | null {
  if (layout === 'menu-media') return [1, 2]
  if (layout === 'media') return [1, 1]
  if (layout === 'message') return [0, 1]
  if (layout === 'pictures') {
    const n = ARRANGEMENT_COUNT[config.arrange ?? 'side']
    return [n, n]
  }
  return null
}

/**
 * Fill in defaults and drop anything the layout does not know. Stored configs
 * always pass through this, so a slide saved by an older version still renders.
 */
export function slideConfig<L extends LayoutId>(layout: L, raw: unknown): ConfigOf[L] {
  const schema = LAYOUT_SCHEMAS[layout]
  const parsed = schema.safeParse(raw ?? {})
  const config = (parsed.success ? parsed.data : schema.parse({})) as ConfigOf[L] & { pictures?: Picture[]; arrange?: Arrangement }
  const count = pictureCount(layout, config)
  if (count && config.pictures) {
    const pictures = config.pictures.slice(0, count[1])
    const fit = pictures[0]?.fit ?? 'cover'
    while (pictures.length < count[0]) pictures.push({ id: null, fit })
    config.pictures = pictures
  }
  return config
}

export function configFor<L extends LayoutId>(slide: Pick<Slide, 'config'> & { layout: L }): ConfigOf[L] {
  return slideConfig(slide.layout, slide.config)
}

/** Ids of every picture a slide shows. */
export function slidePictureIds(slide: Pick<Slide, 'layout' | 'config'>): string[] {
  const config = slideConfig(slide.layout, slide.config) as { pictures?: Picture[] }
  return (config.pictures ?? []).flatMap((p) => (p.id ? [p.id] : []))
}

// ---------- Section kinds ----------

export interface SectionKindInfo {
  kind: SectionKind
  label: string
  /** Suggested name for a new section of this kind. */
  suggest: string
  makerLabel: string | null
  descriptionLabel: string
  showsStrength: boolean
  usesTaps: boolean
  priceLabels: string[]
}

export const SECTION_KIND_INFO: Record<SectionKind, SectionKindInfo> = {
  tap: { kind: 'tap', label: 'On tap', suggest: 'On tap', makerLabel: 'Brewery', descriptionLabel: 'Tasting notes', showsStrength: true, usesTaps: true, priceLabels: ['Pint', 'Half'] },
  drink: { kind: 'drink', label: 'Drinks', suggest: 'Drinks', makerLabel: 'Producer', descriptionLabel: 'Description', showsStrength: true, usesTaps: false, priceLabels: [] },
  cocktail: { kind: 'cocktail', label: 'Cocktails', suggest: 'Cocktails', makerLabel: null, descriptionLabel: 'Ingredients', showsStrength: false, usesTaps: false, priceLabels: [] },
  food: { kind: 'food', label: 'Food', suggest: 'Food', makerLabel: null, descriptionLabel: 'Description', showsStrength: false, usesTaps: false, priceLabels: [] },
  other: { kind: 'other', label: 'Anything else', suggest: 'Menu', makerLabel: null, descriptionLabel: 'Description', showsStrength: false, usesTaps: false, priceLabels: [] },
}
