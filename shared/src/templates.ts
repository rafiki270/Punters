import type { FontId, Look, TemplateId, VenueKind } from './types.ts'

/** A bundled typeface. The files ship with the app, so TVs need no internet. */
export interface FontInfo {
  id: FontId
  name: string
  /** CSS font-family value. */
  family: string
  kind: 'sans' | 'serif' | 'display' | 'hand' | 'mono'
}

export const FONTS: FontInfo[] = [
  { id: 'inter', name: 'Inter', family: "'Inter Variable', system-ui, sans-serif", kind: 'sans' },
  { id: 'dm-sans', name: 'DM Sans', family: "'DM Sans Variable', system-ui, sans-serif", kind: 'sans' },
  { id: 'outfit', name: 'Outfit', family: "'Outfit Variable', system-ui, sans-serif", kind: 'sans' },
  { id: 'space-grotesk', name: 'Space Grotesk', family: "'Space Grotesk Variable', system-ui, sans-serif", kind: 'sans' },
  { id: 'nunito', name: 'Nunito', family: "'Nunito Variable', system-ui, sans-serif", kind: 'sans' },
  { id: 'fredoka', name: 'Fredoka', family: "'Fredoka Variable', system-ui, sans-serif", kind: 'sans' },
  { id: 'josefin', name: 'Josefin Sans', family: "'Josefin Sans Variable', system-ui, sans-serif", kind: 'sans' },
  { id: 'oswald', name: 'Oswald', family: "'Oswald Variable', 'Arial Narrow', sans-serif", kind: 'display' },
  { id: 'barlow-condensed', name: 'Barlow Condensed', family: "'Barlow Condensed', 'Arial Narrow', sans-serif", kind: 'display' },
  { id: 'bebas', name: 'Bebas Neue', family: "'Bebas Neue', 'Arial Narrow', sans-serif", kind: 'display' },
  { id: 'anton', name: 'Anton', family: "'Anton', Impact, sans-serif", kind: 'display' },
  { id: 'alfa', name: 'Alfa Slab One', family: "'Alfa Slab One', Rockwell, serif", kind: 'display' },
  { id: 'lilita', name: 'Lilita One', family: "'Lilita One', system-ui, sans-serif", kind: 'display' },
  { id: 'fraunces', name: 'Fraunces', family: "'Fraunces Variable', Georgia, serif", kind: 'serif' },
  { id: 'playfair', name: 'Playfair Display', family: "'Playfair Display Variable', Georgia, serif", kind: 'serif' },
  { id: 'dm-serif', name: 'DM Serif Display', family: "'DM Serif Display', Georgia, serif", kind: 'serif' },
  { id: 'lora', name: 'Lora', family: "'Lora Variable', Georgia, serif", kind: 'serif' },
  { id: 'bitter', name: 'Bitter', family: "'Bitter Variable', Georgia, serif", kind: 'serif' },
  { id: 'caveat-brush', name: 'Caveat Brush', family: "'Caveat Brush', 'Comic Sans MS', cursive", kind: 'hand' },
  { id: 'space-mono', name: 'Space Mono', family: "'Space Mono', ui-monospace, monospace", kind: 'mono' },
]

export const fontInfo = (id: FontId): FontInfo => FONTS.find((f) => f.id === id) ?? FONTS[0]!

/**
 * A design: colours, type and manner. Every colour and both fonts can be
 * replaced by the venue; the manner (how headings and rows are drawn) is what
 * makes each design itself.
 */
export interface TemplateInfo {
  id: TemplateId
  name: string
  hint: string
  background: string
  text: string
  accent: string
  headFont: FontId
  bodyFont: FontId
  /** How section headings are drawn. */
  heads: 'plain' | 'rule' | 'band' | 'glow' | 'underline' | 'tag'
  /** How rows are separated. */
  rows: 'lines' | 'open' | 'dotted'
  /** A surface drawn over the background colour. */
  texture: 'none' | 'chalk' | 'grain' | 'vignette' | 'warm'
  /** Headings in capitals. */
  caps: boolean
}

export const TEMPLATES: TemplateInfo[] = [
  { id: 'slate', name: 'Slate', hint: 'Clean and dark. Works anywhere.', background: '#101216', text: '#f3f4f6', accent: '#f2b33d', headFont: 'outfit', bodyFont: 'inter', heads: 'rule', rows: 'lines', texture: 'none', caps: true },
  { id: 'taproom', name: 'Taproom', hint: 'Warm, dark and woody.', background: '#1b130d', text: '#f6ead8', accent: '#e8a13a', headFont: 'oswald', bodyFont: 'dm-sans', heads: 'underline', rows: 'lines', texture: 'warm', caps: true },
  { id: 'chalk', name: 'Chalkboard', hint: 'Hand-lettered, like the board by the door.', background: '#1d2a26', text: '#f4f1e6', accent: '#f6d46b', headFont: 'caveat-brush', bodyFont: 'nunito', heads: 'plain', rows: 'dotted', texture: 'chalk', caps: false },
  { id: 'neon', name: 'Neon', hint: 'Late-night glow for a cocktail bar.', background: '#0d0714', text: '#f5ecff', accent: '#ff4fa3', headFont: 'outfit', bodyFont: 'space-grotesk', heads: 'glow', rows: 'open', texture: 'vignette', caps: true },
  { id: 'counter', name: 'Counter', hint: 'Big, bright and fast to read from the queue.', background: '#ffffff', text: '#161616', accent: '#e4002b', headFont: 'anton', bodyFont: 'inter', heads: 'band', rows: 'lines', texture: 'none', caps: true },
  { id: 'paper', name: 'Paper', hint: 'Light and calm, for a café or restaurant.', background: '#f6f1e7', text: '#2a2420', accent: '#b4532a', headFont: 'fraunces', bodyFont: 'lora', heads: 'rule', rows: 'open', texture: 'grain', caps: false },
  { id: 'diner', name: 'Diner', hint: 'Friendly and retro.', background: '#fdf3e1', text: '#16323a', accent: '#e2442f', headFont: 'lilita', bodyFont: 'nunito', heads: 'tag', rows: 'dotted', texture: 'none', caps: false },
  { id: 'bistro', name: 'Bistro', hint: 'Evening service: navy and gold.', background: '#0f1a2e', text: '#f1ece0', accent: '#d5a94e', headFont: 'playfair', bodyFont: 'lora', heads: 'underline', rows: 'open', texture: 'vignette', caps: false },
  { id: 'market', name: 'Market', hint: 'Kraft paper and a stamp.', background: '#e6d6b8', text: '#2b2118', accent: '#2f6b3d', headFont: 'alfa', bodyFont: 'bitter', heads: 'plain', rows: 'dotted', texture: 'grain', caps: true },
  { id: 'receipt', name: 'Receipt', hint: 'Typewritten, straight off the till.', background: '#f7f6f2', text: '#1a1a1a', accent: '#1a1a1a', headFont: 'space-mono', bodyFont: 'space-mono', heads: 'rule', rows: 'dotted', texture: 'none', caps: true },
  { id: 'sunny', name: 'Sunny', hint: 'Loud yellow for a takeaway window.', background: '#ffd21f', text: '#17130a', accent: '#d7261e', headFont: 'bebas', bodyFont: 'dm-sans', heads: 'band', rows: 'lines', texture: 'none', caps: true },
  { id: 'garden', name: 'Garden', hint: 'Deep green and cream.', background: '#17302a', text: '#f3eedd', accent: '#e9b872', headFont: 'dm-serif', bodyFont: 'dm-sans', heads: 'plain', rows: 'lines', texture: 'vignette', caps: false },
  { id: 'harbour', name: 'Harbour', hint: 'Airy blue-grey for a coastal café.', background: '#e8eef2', text: '#16283a', accent: '#1f6f8b', headFont: 'josefin', bodyFont: 'inter', heads: 'underline', rows: 'lines', texture: 'none', caps: true },
  { id: 'ember', name: 'Ember', hint: 'Charcoal and flame for a grill.', background: '#17110f', text: '#f7efe9', accent: '#ff6a2b', headFont: 'barlow-condensed', bodyFont: 'inter', heads: 'tag', rows: 'lines', texture: 'warm', caps: true },
  { id: 'candy', name: 'Candy', hint: 'Soft and sweet: ice cream, bubble tea, bakes.', background: '#ffe3ec', text: '#3d1f3a', accent: '#d6336c', headFont: 'fredoka', bodyFont: 'nunito', heads: 'tag', rows: 'open', texture: 'none', caps: false },
]

export function templateInfo(id: TemplateId): TemplateInfo {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]!
}

/** Perceived lightness of a colour, 0 (black) to 1 (white). */
export function lightness(hex: string): number {
  const channel = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

/** How far apart two colours are, from 1 (the same) to 21 (black on white). Below 3 is hard to read. */
export function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const channel = (i: number) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
  }
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

export interface ResolvedLook {
  template: TemplateInfo
  background: string
  text: string
  accent: string
  headFont: FontInfo
  bodyFont: FontInfo
  /** True when the background is dark, so overlays and plates know which way to go. */
  dark: boolean
}

/** The design with the venue's own colours and fonts laid over it. */
export function resolveLook(look: Look): ResolvedLook {
  const template = templateInfo(look.template)
  const background = look.background ?? template.background
  return {
    template,
    background,
    text: look.text ?? template.text,
    accent: look.accent ?? template.accent,
    headFont: fontInfo(look.headFont ?? template.headFont),
    bodyFont: fontInfo(look.bodyFont ?? template.bodyFont),
    dark: lightness(background) < 0.45,
  }
}

/** The design a new venue starts with. */
export const TEMPLATE_FOR_VENUE: Record<VenueKind, TemplateId> = {
  pub: 'taproom',
  cafe: 'paper',
  takeaway: 'counter',
  restaurant: 'bistro',
  other: 'slate',
}

/**
 * Built-in backgrounds. Each is drawn by the server from a colour, so it is
 * sharp at any resolution and can be made in the venue's own colour.
 */
export const BACKGROUND_STYLES = [
  { id: 'glow', name: 'Glow' },
  { id: 'spotlight', name: 'Spotlight' },
  { id: 'grain', name: 'Grain' },
  { id: 'stripes', name: 'Stripes' },
  { id: 'dots', name: 'Dots' },
  { id: 'waves', name: 'Waves' },
  { id: 'boards', name: 'Boards' },
  { id: 'tiles', name: 'Tiles' },
] as const
export type BackgroundStyle = (typeof BACKGROUND_STYLES)[number]['id']
