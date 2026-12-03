/**
 * The words sent to image models. They are the product's taste: realistic,
 * nothing invented, no stock-photo gloss.
 */

export const ENHANCE_LEVELS = [
  { level: 1, name: 'Light touch', does: 'Fix the white balance and exposure. Change nothing else.' },
  { level: 2, name: 'Balanced', does: 'Fix white balance and exposure, even out harsh shadows and balance the colours.' },
  {
    level: 3,
    name: 'Polished',
    does: 'Balance light and colour, soften harsh shadows, and quieten distracting clutter in the background without replacing it.',
  },
  {
    level: 4,
    name: 'Appetising',
    does: 'Light it like a well-lit table by a window, make the colours fresh and rich, and simplify the background to a clean, plain surface.',
  },
  {
    level: 5,
    name: 'Showcase',
    does: 'Light it like a professional food photograph, with fresh rich colour, gentle depth and a clean uncluttered background.',
  },
] as const

const KEEP_REAL =
  'This is a real product a customer will be served, so it must stay truthful. Keep the item exactly as photographed: ' +
  'the same dish or drink, the same portion size, the same ingredients and garnish, the same arrangement, the same plate or glass, ' +
  'and the same camera angle and framing. Do not add, remove, swap or tidy any food. Do not make the portion look bigger. ' +
  'No text, no watermark, no borders.'

export function enhancePrompt(level: number): string {
  const step = ENHANCE_LEVELS.find((l) => l.level === level) ?? ENHANCE_LEVELS[1]
  return `Improve this photo of food or drink for a menu screen. ${step.does} ${KEEP_REAL}`
}

export function reformatPrompt(to: 'portrait' | 'landscape'): string {
  const shape = to === 'portrait' ? 'a tall portrait layout (9:16)' : 'a wide landscape layout (16:9)'
  return (
    `Recompose this graphic as ${shape}. Keep everything that is in it: every piece of text with exactly the same wording, ` +
    'spelling, numbers and prices; every logo; every product picture; the same colours and typefaces. ' +
    'Move and resize the elements so they suit the new shape and stay comfortably readable, and continue the background naturally. ' +
    'Do not add any new text, objects or decoration, do not crop anything out, and do not restyle it.'
  )
}

export interface ItemLook {
  name: string
  appearance: string
  glass: string
  garnish: string
  /** What kind of thing it is, for the setting: a cocktail on a bar, a burger on a counter. */
  kind: 'cocktail' | 'drink' | 'food' | 'other'
  notes: string
  hasReferences: boolean
}

export function itemPhotoPrompt(look: ItemLook): string {
  const setting =
    look.kind === 'food'
      ? 'on a plain table or counter, seen from a natural seated angle'
      : 'standing on a bar top, seen from slightly above eye level'
  const parts = [
    `A realistic photograph of ${look.name}, ${setting}.`,
    look.appearance && `What it looks like: ${look.appearance}`,
    look.glass && `Served in: ${look.glass}.`,
    look.garnish && `Garnish: ${look.garnish}.`,
    look.notes && `The venue adds: ${look.notes}`,
    'Soft natural light from one side, shallow depth of field, a simple out-of-focus background. One serving, centred, with room around it.',
    look.hasReferences &&
      'The attached pictures are references for what this item looks like. Use them only to get the item right. ' +
        'Make a new, original picture: do not copy their composition, background, props or branding.',
    'It should look like a good photo taken in a real venue, not an advert. No text, no logos, no watermark, no hands, no people.',
  ]
  return parts.filter(Boolean).join(' ')
}

export function backgroundPrompt(idea: string, accent: string, tone: 'dark' | 'light', hasLogo: boolean): string {
  return [
    'A background picture for a menu shown on a TV. Text will be laid over it, so it must stay quiet:',
    'low contrast, no strong detail in the middle, nothing that competes with lettering.',
    tone === 'dark' ? 'Overall dark, so white text reads clearly.' : 'Overall light, so dark text reads clearly.',
    `The brand colour is ${accent}; let it tint the picture without flooding it.`,
    idea && `The idea: ${idea}`,
    hasLogo &&
      'The attached picture is the brand logo. Take its colours and character as the cue. Do not reproduce the logo itself.',
    'No text, no letters, no logos, no people. Wide 16:9.',
  ]
    .filter(Boolean)
    .join(' ')
}

/** Ready-made treatments for a guest's photo. All of them are meant kindly. */
export const FUN_STYLES = [
  { id: 'poster', name: 'Gig poster', does: 'a bold vintage gig-poster portrait with halftone texture and two strong colours' },
  { id: 'cartoon', name: 'Cartoon', does: 'a warm, friendly hand-drawn cartoon portrait' },
  { id: 'superhero', name: 'Superhero', does: 'a comic-book superhero with a cape, dramatic lighting and a city skyline behind' },
  { id: 'royal', name: 'Royal portrait', does: 'a grand oil-painted royal portrait with robes and a crown, in a gilded frame' },
  { id: 'astronaut', name: 'Astronaut', does: 'an astronaut in a space suit, helmet under one arm, with the Earth behind' },
  { id: 'pirate', name: 'Pirate captain', does: 'a swashbuckling pirate captain on the deck of a ship at sunset' },
  { id: 'pixel', name: 'Pixel art', does: 'a 16-bit pixel-art video game character portrait' },
  { id: 'film', name: 'Film star', does: 'a glamorous black-and-white 1940s film-star studio portrait' },
] as const

export function funPrompt(styleId: string, custom: string): string {
  const style = FUN_STYLES.find((s) => s.id === styleId)
  const treatment = custom.trim() || (style ? style.does : FUN_STYLES[0].does)
  return (
    `Turn this photo of a guest into ${treatment}. Keep every person clearly recognisable: the same face, expression, ` +
    'hair and number of people. It will be shown on the screens of the venue they are in, so keep it kind, flattering and ' +
    'suitable for everyone. No text, no logos, no watermark.'
  )
}
