import { z } from 'zod'

/** Identifiers are short random strings; see server `id()`. */
const Id = z.string().min(1).max(40)

// ---------- Menu ----------

/**
 * A section's kind decides which fields the editor offers and how rows are
 * drawn. It never restricts what a venue may put in the section.
 */
export const SECTION_KINDS = ['tap', 'drink', 'cocktail', 'food', 'other'] as const
export type SectionKind = (typeof SECTION_KINDS)[number]

export const ITEM_TAGS = [
  'vegan',
  'vegetarian',
  'gluten-free',
  'dairy-free',
  'alcohol-free',
  'spicy',
  'new',
  'guest',
] as const
export type ItemTag = (typeof ITEM_TAGS)[number]

/** on = showing, out = sold out for now, off = kept in the library but not shown. */
export const ITEM_STATUSES = ['on', 'out', 'off'] as const
export type ItemStatus = (typeof ITEM_STATUSES)[number]

export const ServingNames = z.record(z.string(), z.string().trim().max(24))
export const BadgeSize = z.union([z.literal(32), z.literal(56), z.literal(84)])

export const Section = z.object({
  id: Id,
  name: z.string().min(1).max(80),
  kind: z.enum(SECTION_KINDS),
  position: z.number().int(),
  /** Column headings for prices, e.g. ["Pint", "Half"]. Empty means one price. */
  servingNames: ServingNames.optional(),
  priceLabels: z.array(z.string().min(1).max(24)).max(4),
  /** Prefilled into a new item: label -> minor units ("" is the single price). */
  defaultPrices: z.record(z.string(), z.number().int().nonnegative()),
  /** How a sold-out item appears on screens. */
  soldOut: z.enum(['strike', 'hide']),
  /** Number of taps on the bar, for an "on tap" section. 0 otherwise. */
  taps: z.number().int().min(0).max(400),
})
export type Section = z.infer<typeof Section>

export const Item = z.object({
  id: Id,
  sectionId: Id,
  name: z.string().min(1).max(120),
  /** Brewery, producer, distillery, roaster. */
  maker: z.string().max(120),
  style: z.string().max(80),
  abv: z.number().min(0).max(100).nullable(),
  origin: z.string().max(80),
  /** Description, or ingredients for a cocktail. */
  description: z.string().max(600),
  /** label -> minor units. The single price uses the key "". */
  prices: z.record(z.string(), z.number().int().nonnegative()),
  imageId: Id.nullable(),
  badgeId: Id.nullable().optional(),
  badgeSize: BadgeSize.optional(),
  servingNames: ServingNames.optional(),
  tags: z.array(z.enum(ITEM_TAGS)),
  /** Colour swatch, used for the beer colour in tap lists. */
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable(),
  tap: z.number().int().min(1).max(999).nullable(),
  status: z.enum(ITEM_STATUSES),
  position: z.number().int(),
})
export type Item = z.infer<typeof Item>

// ---------- Media ----------

export const MEDIA_SOURCES = ['upload', 'edit', 'enhance', 'reformat', 'generate', 'fun'] as const
export type MediaSource = (typeof MEDIA_SOURCES)[number]

export const MediaVariant = z.object({
  label: z.enum(['thumb', 'sm', 'md', 'lg', 'orig']),
  url: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  bytes: z.number().int(),
})
export type MediaVariant = z.infer<typeof MediaVariant>

export const Media = z.object({
  id: Id,
  kind: z.enum(['image', 'video']),
  name: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  bytes: z.number().int(),
  durationSec: z.number().nullable(),
  source: z.enum(MEDIA_SOURCES),
  /** The media this one was made from (crop, enhancement, reformat). */
  parentId: Id.nullable(),
  /** Average colour, shown while the picture loads. */
  color: z.string().nullable(),
  variants: z.array(MediaVariant),
  createdAt: z.number(),
})
export type Media = z.infer<typeof Media>

// ---------- Look (designs) ----------

export const TEMPLATE_IDS = [
  'slate',
  'taproom',
  'chalk',
  'neon',
  'counter',
  'paper',
  'diner',
  'bistro',
  'market',
  'receipt',
  'sunny',
  'garden',
  'harbour',
  'ember',
  'candy',
] as const
export type TemplateId = (typeof TEMPLATE_IDS)[number]

export const FONT_IDS = [
  'inter',
  'dm-sans',
  'outfit',
  'space-grotesk',
  'nunito',
  'fredoka',
  'josefin',
  'oswald',
  'barlow-condensed',
  'bebas',
  'anton',
  'alfa',
  'lilita',
  'fraunces',
  'playfair',
  'dm-serif',
  'lora',
  'bitter',
  'caveat-brush',
  'space-mono',
] as const
export type FontId = (typeof FONT_IDS)[number]

export const LOGO_POSITIONS = [
  'none',
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-right',
] as const

const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)

export const Look = z.object({
  template: z.enum(TEMPLATE_IDS),
  /** The venue's own colours and fonts. Null keeps what the design comes with. */
  background: Hex.nullable(),
  text: Hex.nullable(),
  accent: Hex.nullable(),
  /** Colour of the divider lines. */
  line: Hex.nullable(),
  /**
   * Divider lines: as the design draws them, none, between rows (horizontal),
   * between columns (vertical), or both.
   */
  lines: z.enum(['design', 'none', 'rows', 'columns', 'both']),
  headFont: z.enum(FONT_IDS).nullable(),
  bodyFont: z.enum(FONT_IDS).nullable(),
  /** A picture behind everything. */
  backgroundId: Id.nullable(),
  /** 0 = picture untouched, 90 = almost hidden behind the background colour. */
  backgroundDim: z.number().int().min(0).max(90),
  logoId: Id.nullable(),
  /** The logo sits in the same place on every slide that shows it. */
  logoPosition: z.enum(LOGO_POSITIONS),
  logoSize: z.enum(['s', 'm', 'l']),
  /** A plate behind the logo, for a logo that would vanish into the background. */
  logoPlate: z.enum(['none', 'dark', 'light']),
  /** Page dots at the foot of a slide that has more than one page. */
  dots: z.boolean(),
})
export type Look = z.infer<typeof Look>

export const DEFAULT_LOOK: Look = {
  template: 'slate',
  background: null,
  text: null,
  accent: null,
  line: null,
  lines: 'design',
  headFont: null,
  bodyFont: null,
  backgroundId: null,
  backgroundDim: 60,
  logoId: null,
  logoPosition: 'top-right',
  logoSize: 'm',
  logoPlate: 'none',
  dots: true,
}

// ---------- Venue ----------

export const VENUE_KINDS = ['pub', 'cafe', 'takeaway', 'restaurant', 'other'] as const
export type VenueKind = (typeof VENUE_KINDS)[number]

export const Venue = z.object({
  id: Id,
  name: z.string().max(80),
  kind: z.enum(VENUE_KINDS),
  currency: z.string().length(3),
  locale: z.string().min(2).max(12),
  look: Look,
  /** False until the first-run welcome has been completed. */
  ready: z.boolean(),
})
export type Venue = z.infer<typeof Venue>

// ---------- Screens and slides ----------

export const LAYOUT_IDS = ['menu', 'menu-media', 'cards', 'feature', 'media', 'pictures', 'message', 'panels'] as const
export type LayoutId = (typeof LAYOUT_IDS)[number]

export const Slide = z.object({
  id: Id,
  playlistId: Id,
  position: z.number().int(),
  layout: z.enum(LAYOUT_IDS),
  /** Layout-specific settings; see `layouts.ts`. */
  config: z.record(z.string(), z.unknown()),
  durationSec: z.number().int().min(3).max(3600),
  enabled: z.boolean(),
  /**
   * Set on a temporary slide, such as a customer photo put up for the evening.
   * "next" lasts until another temporary slide replaces it; "tonight" lasts
   * until `expiresAt`. Either way the screen then goes back to its own slides.
   */
  until: z.enum(['next', 'tonight']).nullable(),
  expiresAt: z.number().nullable(),
  /** While a temporary slide with solo is up, the screen shows nothing else. */
  solo: z.boolean(),
})
export type Slide = z.infer<typeof Slide>

/**
 * A playlist is the list of slides one or more screens show.
 * mirror: every linked screen shows the same thing.
 * spread: linked screens show consecutive pages and move on together.
 */
export const Playlist = z.object({
  id: Id,
  mode: z.enum(['mirror', 'spread']),
  epochMs: z.number(),
  pausedAtMs: z.number().nullable(),
})
export type Playlist = z.infer<typeof Playlist>

/**
 * A screen is a place on the wall with its own slides. It can exist before any
 * TV is connected, so a wall can be planned and previewed first; a TV is then
 * paired to it by the code the TV shows.
 */
export const Screen = z.object({
  id: Id,
  name: z.string().max(60),
  /** Wall order, left to right. The screen's number is position + 1. */
  position: z.number().int(),
  /** True once a TV has been paired to this screen. */
  paired: z.boolean(),
  /** True while that TV is switched on and connected. */
  online: z.boolean(),
  /** Size of the paired TV, or the planned shape while there is none. */
  width: z.number().int(),
  height: z.number().int(),
  /** Degrees to turn the picture for a TV mounted sideways. */
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
  playlistId: Id.nullable(),
  lastSeenAt: z.number().nullable(),
})
export type Screen = z.infer<typeof Screen>

/** A TV that has opened the TV address and is showing a code, waiting to be added. */
export const WaitingTv = z.object({
  id: Id,
  /** Eight characters, shown on the TV as two groups of four. */
  code: z.string(),
  width: z.number().int(),
  height: z.number().int(),
})
export type WaitingTv = z.infer<typeof WaitingTv>

// ---------- AI ----------

export const Job = z.object({
  id: Id,
  type: z.enum(['enhance', 'reformat', 'generate', 'fun']),
  status: z.enum(['running', 'done', 'failed']),
  /** What the job is working on, for showing progress in the right place. */
  mediaId: Id.nullable(),
  itemId: Id.nullable(),
  /** The media a finished job produced. */
  resultMediaId: Id.nullable(),
  error: z.string().nullable(),
  createdAt: z.number(),
})
export type Job = z.infer<typeof Job>

export const AiStatus = z.object({
  /** Text research (what a cocktail is and looks like). */
  research: z.boolean(),
  /** Image editing and generation by a model. */
  images: z.boolean(),
  imageProvider: z.string().nullable(),
})
export type AiStatus = z.infer<typeof AiStatus>

// ---------- Whole-venue snapshot (what the admin loads) ----------

export interface SavedDesign {
  id: string
  name: string
  look: Look
  portrait: boolean
  layout: LayoutId
  config: Record<string, unknown>
  page: number
}

export interface Snapshot {
  savedDesigns: SavedDesign[]
  venue: Venue
  sections: Section[]
  items: Item[]
  media: Media[]
  screens: Screen[]
  playlists: Playlist[]
  slides: Slide[]
  jobs: Job[]
  ai: AiStatus
  /** TVs showing a code that this server can see. Empty when hosted. */
  waiting: WaitingTv[]
  serverNow: number
}

/** What a TV loads: only what its own playlist needs. */
export interface TvFeed {
  serverNow: number
  /** The pairing code to show while this TV belongs to no screen. */
  code: string
  /** Null until the TV has been added to a venue. */
  screen: Screen | null
  venue: Venue | null
  playlist: Playlist | null
  /** This screen's place among the screens sharing its playlist. */
  ordinal: number
  linkedCount: number
  slides: Slide[]
  sections: Section[]
  items: Item[]
  media: Media[]
}
