import { LAYOUT_IDS, buildFrames, isPortrait, shiftedEpoch } from '@punters/shared'
import { z } from 'zod'
import type { Ctx } from '../context.ts'
import { UserError } from '../errors.ts'
import { getMedia } from '../store/media.ts'
import { listItems, listSections, reorder } from '../store/menu.ts'
import {
  addSlide,
  clearTemporary,
  createScreen,
  deleteSlide,
  deviceOfScreen,
  duplicateSlide,
  getPlaylist,
  getScreen,
  link,
  listScreens,
  listSlides,
  pair,
  release,
  removeScreen,
  unlink,
  updatePlaylist,
  updateScreen,
  updateSlide,
} from '../store/screens.ts'
import { getVenue } from '../store/venue.ts'
import { defineOp } from './registry.ts'

/** Tells a TV that it now belongs to a venue (or no longer does). */
function notifyTv({ app }: Ctx, deviceId: string | null, venueId: string | null): void {
  if (!deviceId) return
  app.hub.setVenue(deviceId, venueId)
  app.hub.deviceChanged(deviceId)
}

defineOp({
  name: 'screens.create',
  summary:
    'Adds a screen to the wall before any TV is connected, so it can be set up and previewed. It starts with one slide: the whole menu. Pair a TV to it later with screens.add.',
  input: z.object({ name: z.string().max(60).optional(), portrait: z.boolean().optional() }),
  run: ({ app, venueId }, input) => createScreen(app.db, venueId, input, app.hub.isOnline),
})

defineOp({
  name: 'screens.add',
  summary:
    'Pairs a TV by the 8-character code it is showing (dashes and spaces are ignored). With screenId the TV is paired to that planned screen; without, a new screen is made for it. The TV starts showing its slides at once.',
  input: z.object({
    code: z.string().min(4).max(20).optional(),
    tvId: z.string().optional().describe('Id of a waiting TV from venue.get, instead of typing its code.'),
    screenId: z.string().optional(),
  }),
  run: (ctx, { code, tvId, screenId }) => {
    if (!code && !tvId) throw new UserError('Type the code the TV is showing.')
    const screen = pair(ctx.app.db, ctx.venueId, { code, tvId }, screenId, ctx.app.hub.isOnline)
    notifyTv(ctx, deviceOfScreen(ctx.app.db, screen.id), ctx.venueId)
    return screen
  },
})

defineOp({
  name: 'screens.release',
  summary: 'Unpairs the TV from a screen. The screen and its slides stay; the TV goes back to showing a code.',
  input: z.object({ id: z.string() }),
  run: (ctx, { id }) => notifyTv(ctx, release(ctx.app.db, ctx.venueId, id, ctx.app.hub.isOnline), null),
})

defineOp({
  name: 'screens.update',
  summary:
    'Renames a screen, turns its picture 90, 180 or 270 degrees for a TV mounted sideways, or sets a planned screen (no TV yet) to portrait or landscape.',
  input: z.object({
    id: z.string(),
    name: z.string().max(60).optional(),
    rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
    portrait: z.boolean().optional(),
  }),
  run: ({ app, venueId }, { id, ...patch }) => updateScreen(app.db, venueId, id, patch, app.hub.isOnline),
})

defineOp({
  name: 'screens.order',
  summary: 'Sets the wall order of the screens, left to right. The order gives each screen its number.',
  input: z.object({ ids: z.array(z.string()) }),
  run: ({ app, venueId }, { ids }) => reorder(app.db, 'screen', venueId, ids),
})

defineOp({
  name: 'screens.remove',
  summary: 'Takes a screen off the wall for good, with its slides. Its TV, if any, goes back to showing a code.',
  input: z.object({ id: z.string() }),
  run: (ctx, { id }) => notifyTv(ctx, removeScreen(ctx.app.db, ctx.venueId, id, ctx.app.hub.isOnline), null),
})

/** The TVs behind the chosen screens (all screens when none are named). */
function tvsOf({ app, venueId }: Ctx, ids: string[] | undefined): string[] {
  return listScreens(app.db, venueId, app.hub.isOnline)
    .filter((s) => !ids || ids.includes(s.id))
    .flatMap((s) => deviceOfScreen(app.db, s.id) ?? [])
}

defineOp({
  name: 'screens.identify',
  summary: 'Makes TVs show their number and name in huge type for a few seconds, so you can tell which is which. Leave ids out for all screens.',
  input: z.object({ ids: z.array(z.string()).optional(), seconds: z.number().int().min(2).max(60).optional() }),
  readOnly: true,
  run: (ctx, { ids, seconds }) => {
    const tvs = tvsOf(ctx, ids)
    for (const tv of tvs) ctx.app.hub.command(tv, { type: 'identify', seconds: seconds ?? 8 })
    return { identified: tvs.filter(ctx.app.hub.isOnline).length }
  },
})

defineOp({
  name: 'screens.reload',
  summary: 'Reloads the page on TVs, for when one looks stuck. Leave ids out for all screens.',
  input: z.object({ ids: z.array(z.string()).optional() }),
  readOnly: true,
  run: (ctx, { ids }) => {
    for (const tv of tvsOf(ctx, ids)) ctx.app.hub.command(tv, { type: 'reload' })
  },
})

defineOp({
  name: 'screens.share',
  summary:
    'Makes one screen show the same slides as another. mode mirror: both show the same thing. mode spread: they show consecutive pages and move on together, so a long menu runs across the wall.',
  input: z.object({ id: z.string(), withId: z.string(), mode: z.enum(['mirror', 'spread']) }),
  run: ({ app, venueId }, { id, withId, mode }) => link(app.db, venueId, id, withId, mode, app.hub.isOnline),
})

defineOp({
  name: 'screens.unshare',
  summary: 'Gives a screen its own copy of the slides it was sharing, so it can differ again.',
  input: z.object({ id: z.string() }),
  run: ({ app, venueId }, { id }) => unlink(app.db, venueId, id, app.hub.isOnline),
})

/** The playlist a screen shows, with what is needed to move it along. */
function playback({ app, venueId }: Ctx, screenId: string) {
  const screen = getScreen(app.db, venueId, screenId, app.hub.isOnline)
  if (!screen.playlistId) throw new UserError('That screen has no slides yet.')
  const playlist = getPlaylist(app.db, venueId, screen.playlistId)
  const sharing = listScreens(app.db, venueId, app.hub.isOnline).filter((s) => s.playlistId === playlist.id)
  const frames = buildFrames(
    listSlides(app.db, venueId).filter((s) => s.playlistId === playlist.id),
    {
      sections: listSections(app.db, venueId),
      items: listItems(app.db, venueId),
      portrait: isPortrait(sharing[0] ?? screen),
      look: getVenue(app.db, venueId).look,
    },
  )
  return { playlist, count: sharing.length, durations: frames.map((f) => f.durationSec) }
}

for (const [name, direction, summary] of [
  ['screens.next', 1, 'Moves a screen (and any screens sharing its slides) on to the next page now.'],
  ['screens.back', -1, 'Moves a screen (and any screens sharing its slides) back to the previous page now.'],
] as const) {
  defineOp({
    name,
    summary,
    input: z.object({ id: z.string() }),
    run: (ctx, { id }) => {
      const { playlist, count, durations } = playback(ctx, id)
      const now = Date.now()
      const epochMs = shiftedEpoch({ durations, epochMs: playlist.epochMs, nowMs: now, pausedAtMs: playlist.pausedAtMs, mode: playlist.mode, count }, direction)
      // While paused, the frozen moment stays put and the timeline slides under it.
      return updatePlaylist(ctx.app.db, ctx.venueId, playlist.id, { epochMs })
    },
  })
}

defineOp({
  name: 'screens.pause',
  summary: 'Holds a screen on what it is showing (paused true), or lets it carry on from there (paused false).',
  input: z.object({ id: z.string(), paused: z.boolean() }),
  run: (ctx, { id, paused }) => {
    const { playlist } = playback(ctx, id)
    const now = Date.now()
    if (paused) return updatePlaylist(ctx.app.db, ctx.venueId, playlist.id, { pausedAtMs: playlist.pausedAtMs ?? now })
    // Resume where it stopped: push the start time forward by the time spent paused.
    const held = playlist.pausedAtMs === null ? 0 : now - playlist.pausedAtMs
    return updatePlaylist(ctx.app.db, ctx.venueId, playlist.id, { pausedAtMs: null, epochMs: playlist.epochMs + held })
  },
})

// ---------- Slides ----------

const Config = z.record(z.string(), z.unknown())
const LAYOUT_HELP =
  'A picture area is {id: mediaId | null, fit: "cover" (fill the area, cropping) | "contain" (show the whole picture)}. ' +
  'Layouts and their config: ' +
  'menu {sections: "all" | [sectionId], columns: "auto"|1-4, size: "auto" | text size, details, photos, title}; ' +
  'menu-media = menu plus {pictures: [1 or 2 picture areas], side: left|right|top|bottom, share: 33|40|50}; ' +
  'panels {shape: single|side|stack|big-left|big-right|big-top|big-bottom|three|three-stack|grid, share: 25-75, panels: [{type: menu|picture, sections: "all" or section IDs, ...menu settings}], pictures: [{id, fit}] indexed by panel. In asymmetric splits the full-length panel is first}; ' +
  'cards {sections, size: "auto" | cards across, title}; feature {itemId, tagline}; ' +
  'media {pictures: [1 picture area], logo}; ' +
  'pictures {pictures: [picture areas], arrange: side (2 across) | stack (2, one above the other) | three (3 across) | big-left (1 large + 2 small) | grid (4), logo}; ' +
  'message {title, body, pictures: [0 or 1 picture area behind the words]}.'

defineOp({
  name: 'slides.add',
  summary: `Adds a slide to a screen. A screen with one slide stays on it; with several it rotates. ${LAYOUT_HELP}`,
  input: z.object({
    screenId: z.string(),
    layout: z.enum(LAYOUT_IDS),
    config: Config.optional(),
    durationSec: z.number().int().min(3).max(3600).optional(),
  }),
  run: ({ app, venueId }, { screenId, layout, config, durationSec }) => {
    const screen = getScreen(app.db, venueId, screenId, app.hub.isOnline)
    if (!screen.playlistId) throw new UserError('That screen cannot take slides yet.')
    return addSlide(app.db, venueId, screen.playlistId, layout, config ?? {}, durationSec)
  },
})

defineOp({
  name: 'slides.update',
  summary: `Changes a slide: its layout, any part of its config (merged over what is there), how long it shows, or whether it is switched on. ${LAYOUT_HELP}`,
  input: z.object({
    id: z.string(),
    layout: z.enum(LAYOUT_IDS).optional(),
    config: Config.optional(),
    durationSec: z.number().int().min(3).max(3600).optional(),
    enabled: z.boolean().optional(),
  }),
  run: ({ app, venueId }, { id, ...patch }) => updateSlide(app.db, venueId, id, patch),
})

defineOp({
  name: 'slides.duplicate',
  summary: 'Copies a slide, placing the copy right after it.',
  input: z.object({ id: z.string() }),
  run: ({ app, venueId }, { id }) => duplicateSlide(app.db, venueId, id),
})

defineOp({
  name: 'slides.delete',
  summary: 'Deletes a slide from its screen for good.',
  input: z.object({ id: z.string() }),
  run: ({ app, venueId }, { id }) => deleteSlide(app.db, venueId, id),
})

defineOp({
  name: 'slides.order',
  summary: 'Sets the order slides play in. Pass the slide ids of one screen in the wanted order.',
  input: z.object({ ids: z.array(z.string()) }),
  run: ({ app, venueId }, { ids }) => reorder(app.db, 'slide', venueId, ids),
})

// ---------- Tonight: temporary slides ----------

defineOp({
  name: 'spotlight.show',
  summary:
    'Puts a picture up on chosen screens for now, such as a photo of a customer. until next: it stays until the next spotlight replaces it. until tonight: it stays until expiresAt (the end of the evening). solo true shows only the spotlight; otherwise it joins the rotation. The screens then go back to their own slides.',
  input: z.object({
    mediaId: z.string(),
    screenIds: z.array(z.string()).min(1),
    until: z.enum(['next', 'tonight']),
    expiresAt: z.number().optional().describe('Milliseconds since 1970 when a "tonight" spotlight ends. Defaults to 4am.'),
    solo: z.boolean().optional(),
    fit: z.enum(['contain', 'cover']).optional().describe('contain (default) shows the whole photo; cover fills the screen and crops.'),
    caption: z.string().max(80).optional(),
    durationSec: z.number().int().min(3).max(3600).optional(),
  }),
  run: ({ app, venueId }, input) => {
    getMedia(app.db, venueId, input.mediaId)
    const fourAm = new Date()
    fourAm.setHours(4, 0, 0, 0)
    if (fourAm.getTime() <= Date.now()) fourAm.setDate(fourAm.getDate() + 1)
    const expiresAt = input.until === 'tonight' ? (input.expiresAt ?? fourAm.getTime()) : null
    if (expiresAt !== null && expiresAt <= Date.now()) throw new UserError('That end time has already passed.')
    return app.db.tx(() => {
      const playlists = new Set<string>()
      for (const screenId of input.screenIds) {
        const screen = getScreen(app.db, venueId, screenId, app.hub.isOnline)
        if (screen.playlistId) playlists.add(screen.playlistId)
      }
      return [...playlists].map((playlistId) => {
        // "Until the next one arrives": this one is the next one.
        clearTemporary(app.db, { venueId, playlistId })
        return addSlide(
          app.db,
          venueId,
          playlistId,
          'media',
          { pictures: [{ id: input.mediaId, fit: input.fit ?? 'contain' }], caption: input.caption ?? '' },
          input.durationSec ?? 20,
          { until: input.until, expiresAt, solo: input.solo ?? false },
        )
      })
    })
  },
})

defineOp({
  name: 'spotlight.clear',
  summary: 'Takes down spotlights now. Leave screenIds out to clear every screen.',
  input: z.object({ screenIds: z.array(z.string()).optional() }),
  run: ({ app, venueId }, { screenIds }) => {
    if (!screenIds) return void clearTemporary(app.db, { venueId, all: true })
    for (const screenId of screenIds) {
      const screen = getScreen(app.db, venueId, screenId, app.hub.isOnline)
      if (screen.playlistId) clearTemporary(app.db, { venueId, playlistId: screen.playlistId, all: true })
    }
  },
})
