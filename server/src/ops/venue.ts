import { listDesigns } from '../store/designs.ts'
import { type Snapshot, TEMPLATE_FOR_VENUE, VENUE_KINDS } from '@punters/shared'
import { Look } from '@punters/shared'
import { z } from 'zod'
import { aiStatus } from '../ai/images.ts'
import { listJobs } from '../ai/jobs.ts'
import { config } from '../config.ts'
import type { Ctx } from '../context.ts'
import { prepareLogo } from '../media/effects.ts'
import { ingestImage } from '../media/pipeline.ts'
import { UserError } from '../errors.ts'
import { getMedia, listMedia, variantPath } from '../store/media.ts'
import { addSection, listItems, listSections } from '../store/menu.ts'
import { listPlaylists, listScreens, listSlides, listWaiting } from '../store/screens.ts'
import { getVenue, updateVenue } from '../store/venue.ts'
import { defineOp } from './registry.ts'

export function snapshot({ app, venueId }: Ctx): Snapshot {
  const { db, hub } = app
  return {
    venue: getVenue(db, venueId),
    savedDesigns: listDesigns(db, venueId),
    sections: listSections(db, venueId),
    items: listItems(db, venueId),
    media: listMedia(db, venueId),
    screens: listScreens(db, venueId, hub.isOnline),
    playlists: listPlaylists(db, venueId),
    slides: listSlides(db, venueId),
    jobs: listJobs(app, venueId),
    ai: aiStatus(db),
    // On our own server every waiting TV belongs to this venue. Hosted, a TV
    // is only ever added by typing its code.
    waiting: config.mode === 'selfhosted' ? listWaiting(db, hub.isOnline) : [],
    serverNow: Date.now(),
  }
}

defineOp({
  name: 'venue.get',
  summary: 'Everything about the venue in one read: settings, look, menu sections and items, media, screens and their slides.',
  input: z.object({}),
  readOnly: true,
  run: (ctx) => snapshot(ctx),
})

/** Sections a new venue of each kind starts with, so the menu is never a blank page. */
const STARTER: Record<(typeof VENUE_KINDS)[number], { name: string; kind: 'tap' | 'drink' | 'cocktail' | 'food' | 'other' }[]> = {
  pub: [
    { name: 'On tap', kind: 'tap' },
    { name: 'Cocktails', kind: 'cocktail' },
    { name: 'Wine & spirits', kind: 'drink' },
  ],
  cafe: [
    { name: 'Coffee', kind: 'other' },
    { name: 'Food', kind: 'food' },
  ],
  takeaway: [
    { name: 'Mains', kind: 'food' },
    { name: 'Sides', kind: 'food' },
    { name: 'Drinks', kind: 'other' },
  ],
  restaurant: [
    { name: 'Starters', kind: 'food' },
    { name: 'Mains', kind: 'food' },
    { name: 'Drinks', kind: 'drink' },
  ],
  other: [{ name: 'Menu', kind: 'other' }],
}

defineOp({
  name: 'venue.setup',
  summary: 'First-run setup: names the venue, picks a starting look for its type and creates starter menu sections.',
  input: z.object({ name: z.string().min(1).max(80), kind: z.enum(VENUE_KINDS) }),
  run: ({ app, venueId }, input) => {
    const venue = getVenue(app.db, venueId)
    if (listSections(app.db, venueId).length === 0) {
      for (const section of STARTER[input.kind]) addSection(app.db, venueId, section)
    }
    return updateVenue(app.db, venueId, {
      name: input.name.trim(),
      kind: input.kind,
      ready: true,
      look: { ...venue.look, template: TEMPLATE_FOR_VENUE[input.kind] },
    })
  },
})

defineOp({
  name: 'venue.update',
  summary: 'Changes the venue name, type, currency (ISO code such as GBP) or locale (such as en-GB).',
  input: z.object({
    name: z.string().min(1).max(80).optional(),
    kind: z.enum(VENUE_KINDS).optional(),
    currency: z.string().length(3).optional(),
    locale: z.string().min(2).max(12).optional(),
  }),
  run: ({ app, venueId }, input) => updateVenue(app.db, venueId, input),
})

defineOp({
  name: 'look.update',
  summary:
    'Changes how every screen looks: the design (template), your own background, text and accent colours and heading and body fonts (null goes back to the design\'s own), the background picture and how much it is dimmed, the logo with its position and size, and the page dots. To set a logo from a picture, use look.set_logo.',
  input: Look.partial(),
  run: ({ app, venueId }, input) => {
    const venue = getVenue(app.db, venueId)
    return updateVenue(app.db, venueId, { look: { ...venue.look, ...input } })
  },
})

defineOp({
  name: 'look.set_logo',
  summary:
    'Makes a picture from the library the venue logo. It is first made ready for a TV: empty space trimmed, oversized files shrunk, transparency kept. Returns the prepared logo and notes on what was done and anything to know (too small, solid background). With use false it only prepares the logo, for setting later with look.update.',
  input: z.object({ mediaId: z.string(), use: z.boolean().optional() }),
  run: async ({ app, venueId }, { mediaId, use }) => {
    const media = getMedia(app.db, venueId, mediaId)
    if (media.kind !== 'image') throw new UserError('A logo has to be a picture.')
    const source = variantPath(venueId, media, 'orig')
    if (!source) throw new UserError('The original of that picture is missing.')
    const prepared = await prepareLogo(source)
    const logo = await ingestImage(app.db, venueId, prepared.data, { name: `${media.name} (logo)`, source: 'edit', parentId: media.id, meta: { for: 'logo' } })
    if (use !== false) {
      const venue = getVenue(app.db, venueId)
      updateVenue(app.db, venueId, { look: { ...venue.look, logoId: logo.id, logoPosition: venue.look.logoPosition === 'none' ? 'top-right' : venue.look.logoPosition } })
    }
    return { logo, notes: prepared.notes }
  },
})
