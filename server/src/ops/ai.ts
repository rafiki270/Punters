import { SECTION_KINDS } from '@punters/shared'
import { z } from 'zod'
import { aiStatus } from '../ai/images.ts'
import { enhance, funPhoto, generateBackground, generateItemPhoto, reformat, research } from '../ai/jobs.ts'
import { ENHANCE_LEVELS, FUN_STYLES } from '../ai/prompts.ts'
import { config } from '../config.ts'
import { UserError } from '../errors.ts'
import { setSetting } from '../store/venue.ts'
import { defineOp } from './registry.ts'

defineOp({
  name: 'ai.status',
  summary: 'Says which AI features are set up: item research, and image editing and generation.',
  input: z.object({}),
  readOnly: true,
  run: ({ app }) => ({
    ...aiStatus(app.db),
    enhanceLevels: ENHANCE_LEVELS,
    funStyles: FUN_STYLES.map(({ id, name }) => ({ id, name })),
  }),
})

defineOp({
  name: 'ai.configure',
  summary:
    'Saves AI keys on a self-hosted server: an Anthropic key for item research, and an OpenAI or Gemini key for pictures. Pass an empty string to remove a key. Keys are never returned.',
  input: z.object({
    anthropicKey: z.string().max(300).optional(),
    imageProvider: z.enum(['openai', 'gemini']).optional(),
    imageKey: z.string().max(300).optional(),
  }),
  run: ({ app }, input) => {
    if (config.mode !== 'selfhosted') throw new UserError('AI is already set up on this service.', 403)
    if (input.anthropicKey !== undefined) setSetting(app.db, 'ai.anthropicKey', input.anthropicKey.trim())
    if (input.imageProvider !== undefined) setSetting(app.db, 'ai.imageProvider', input.imageProvider)
    if (input.imageKey !== undefined) setSetting(app.db, 'ai.imageKey', input.imageKey.trim())
    return aiStatus(app.db)
  },
})

defineOp({
  name: 'ai.research_item',
  summary:
    'Looks a drink or dish up on the web: whether it is a known item, its ingredients or description, its glass and garnish, and what it looks like. Use it to fill in a new cocktail.',
  input: z.object({ name: z.string().min(2).max(120), kind: z.enum(SECTION_KINDS).optional() }),
  readOnly: true,
  run: ({ app }, { name, kind }) => research(app, name, kind ?? 'cocktail'),
})

defineOp({
  name: 'ai.generate_item_photo',
  summary:
    'Generates an original photo for an item from what research finds about how it looks, and sets it as the item picture. Runs in the background; watch jobs in venue.get.',
  input: z.object({ itemId: z.string(), notes: z.string().max(300).optional() }),
  run: ({ app, venueId }, { itemId, notes }) => generateItemPhoto(app, venueId, itemId, notes ?? ''),
})

defineOp({
  name: 'ai.enhance_photo',
  summary:
    'Makes a food or drink photo look better while keeping it the real product. strength 1 (light touch) to 5 (showcase). Saves a new picture beside the original. Runs in the background.',
  input: z.object({ mediaId: z.string(), strength: z.number().int().min(1).max(5) }),
  run: ({ app, venueId }, { mediaId, strength }) => enhance(app, venueId, mediaId, strength),
})

defineOp({
  name: 'ai.reformat',
  summary:
    'Converts a graphic between landscape and portrait, keeping everything in it. how rearrange: a model re-lays out the text, logos and pictures for the new shape. how fill: the whole graphic is placed over a blurred copy of itself (no AI needed). Saves a new picture.',
  input: z.object({ mediaId: z.string(), to: z.enum(['portrait', 'landscape']), how: z.enum(['rearrange', 'fill']).optional() }),
  run: ({ app, venueId }, { mediaId, to, how }) => reformat(app, venueId, mediaId, to, how ?? (aiStatus(app.db).images ? 'rearrange' : 'fill')),
})

defineOp({
  name: 'ai.generate_background',
  summary:
    'Generates a background picture from a short idea, in the venue colour and taking its cue from the venue logo. Runs in the background. For a background without AI, use media.draw_background.',
  input: z.object({ idea: z.string().max(300) }),
  run: ({ app, venueId }, { idea }) => generateBackground(app, venueId, idea),
})

defineOp({
  name: 'ai.fun_photo',
  summary:
    'Restyles a photo of a guest for fun, keeping them recognisable. style is one of: poster, cartoon, superhero, royal, astronaut, pirate, pixel, film; or describe your own in custom. Saves a new picture; put it up with spotlight.show. Runs in the background.',
  input: z.object({ mediaId: z.string(), style: z.string().max(40).optional(), custom: z.string().max(200).optional() }),
  run: ({ app, venueId }, { mediaId, style, custom }) => funPhoto(app, venueId, mediaId, style ?? 'poster', custom ?? ''),
})
