import { LAYOUT_IDS, Look, slideConfig, slidePictureIds } from '@punters/shared'
import sharp from 'sharp'
import { z } from 'zod'
import { UserError } from '../errors.ts'
import { ingestImage } from '../media/pipeline.ts'
import { getMedia } from '../store/media.ts'
import { defineOp } from './registry.ts'

defineOp({
  name: 'look.save_design',
  summary: 'Saves a named editable Look preset and slide layout together with its JPG in Media. Supply the rendered frame as base64 JPEG. Does not publish to any TV.',
  input: z.object({
    name: z.string().trim().min(1).max(80), look: Look, portrait: z.boolean(), layout: z.enum(LAYOUT_IDS),
    config: z.record(z.string(), z.unknown()), page: z.number().int().nonnegative().default(0),
    jpeg: z.string().min(4).max(12_000_000),
  }),
  run: async ({ app, venueId }, { name, look, portrait, layout, config, page, jpeg }) => {
    const bytes = Buffer.from(jpeg, 'base64')
    const metadata = await sharp(bytes).metadata().catch(() => null)
    if (metadata?.format !== 'jpeg') throw new UserError('Choose a JPG picture for this design.')
    const normalized = slideConfig(layout, config)
    for (const id of [look.logoId, look.backgroundId, ...slidePictureIds({ layout, config: normalized })]) {
      if (id) getMedia(app.db, venueId, id)
    }
    return ingestImage(app.db, venueId, bytes, { name, source: 'generate',
      meta: { for: 'saved-design', design: { look, portrait, layout, config: normalized, page } },
    })
  },
})
