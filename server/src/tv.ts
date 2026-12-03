import { type Media, type TvFeed, activeSlides, slidePictureIds } from '@punters/shared'
import type { App } from './context.ts'
import { listMedia } from './store/media.ts'
import { listItems, listSections } from './store/menu.ts'
import { type Device, getPlaylist, listScreens, listSlides } from './store/screens.ts'
import { getVenue } from './store/venue.ts'

/** Everything one TV needs to draw itself, and nothing else. */
export function tvFeed(app: App, device: Device): TvFeed {
  const { db, hub } = app
  const waiting: TvFeed = {
    serverNow: Date.now(),
    code: device.code,
    screen: null,
    venue: null,
    playlist: null,
    ordinal: 0,
    linkedCount: 1,
    slides: [],
    sections: [],
    items: [],
    media: [],
  }
  if (!device.venueId || !device.screenId) return waiting
  const venueId = device.venueId
  const venue = getVenue(db, venueId)
  const screens = listScreens(db, venueId, hub.isOnline)
  const screen = screens.find((s) => s.id === device.screenId)
  if (!screen) return waiting
  if (!screen.playlistId) return { ...waiting, screen, venue }
  const linked = screens.filter((s) => s.playlistId === screen.playlistId)
  // Slides that have not run out yet; the TV drops them itself when they do.
  const slides = listSlides(db, venueId).filter((s) => s.playlistId === screen.playlistId && s.enabled)
  const items = listItems(db, venueId).filter((i) => i.status !== 'off')
  const wanted = new Set<string>()
  for (const id of [venue.look.logoId, venue.look.backgroundId]) if (id) wanted.add(id)
  for (const item of items) {
    if (item.imageId) wanted.add(item.imageId)
    if (item.badgeId) wanted.add(item.badgeId)
  }
  for (const slide of activeSlides(slides, 0)) for (const id of slidePictureIds(slide)) wanted.add(id)
  const media: Media[] = listMedia(db, venueId).filter((m) => wanted.has(m.id))
  return {
    serverNow: Date.now(),
    code: device.code,
    screen,
    venue,
    playlist: getPlaylist(db, venueId, screen.playlistId),
    ordinal: Math.max(0, linked.findIndex((s) => s.id === screen.id)),
    linkedCount: linked.length,
    slides,
    sections: listSections(db, venueId),
    items,
    media,
  }
}
