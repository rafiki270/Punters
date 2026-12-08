# Version 1 feature map

What the archived system could do, written as the parity checklist for v2. Source:
branch `v1` / tag `v1-archive` (commit `774ca6c`), read in full on 3 December 2026.

Version 1 is two codebases that lived side by side:

- **The original app** (repo root): Fastify + Prisma/SQLite + Socket.IO server, React
  display with an admin overlay. This is what venues run today.
- **The first rewrite attempt** (`v2/`): template-driven pages, zones, a unified item
  catalogue, a WebP media pipeline, and login through a relay to UnlikeOtherAI (UOA).
  Never packaged or deployed.

Each capability is tagged **[A]** original app, **[B]** first rewrite attempt, or both.

## 1. Menu content

### Beers and taps
- [A][B] Numbered taps. Set the tap count; raising it adds taps, lowering it removes
  the highest numbers.
- [A][B] Assign a beer to a tap by typing (typeahead over name, brewery, style).
  A beer that does not exist yet can be created while assigning.
- [A][B] Clear a tap. Mark a tap **kicked**: [A] keeps the row on the TV, struck
  through with a "BEER GONE" stamp; [B] removes it from the board.
- [A][B] Tap status values: on, off, kicked ([A] also coming-soon).
- [A][B] Full assignment history per tap (assigned, removed, reason: replaced /
  cleared / kicked).
- [A] Beer fields: name, brewery, style, ABV, IBU, description, colour (tints a
  pint-glass icon), badge image, guest flag, gluten-free / vegan / alcohol-free
  flags, archive (soft delete). The dietary and guest flags are stored but never
  shown on the TV.
- [A] Board order is tap number. Empty taps are skipped. Empty state: "No beers
  are set yet".

### Sizes and prices
- [A][B] Serve sizes (Pint 568 ml, Half, Two Thirds, One Third; [B] adds wine and
  spirit measures) with a display order and the item types each applies to.
- [A][B] One price per item per size, in minor units. [B] also allows a single
  price with no size.
- [A] Default price templates per size, one set for house beers and one for guest
  beers, prefilled when a beer is created or first put on tap.
- [A] A "default display size" whose price is shown large and bold; other sizes
  smaller. Prices listed largest volume first.
- [A] Currency and locale settings (stored; the admin had no control for them and
  hard-coded GBP). [B] offered 12 currencies.

### Other drinks
- [A] Categories (Spirits, Wine, Soft Drinks…): add, rename, drag to reorder,
  delete when empty.
- [A] Drink fields: name, category, producer, style, ABV, origin, description,
  logo image, price per size.
- [A] Two off-states: **archived** (soft delete) and **hidden from display** (a
  one-tap stop icon for "we've run out", item stays editable).

### Cocktails
- [A] Name, free-text ingredients, one price, photo, enabled/disabled toggle (soft
  archive). Listed alphabetically.

### Unified catalogue
- [B] One item table with kinds: beer, cider, wine, spirit, cocktail, soft, hot,
  food. Fields shown depend on the kind. Categories per kind.
- [B] Food: description, vegan / vegetarian / gluten-free / dairy-free flags, spice
  level 0–3, photo.
- [B] "Visible on displays" toggle per item.

## 2. What the TV shows

### Slide types
- [A] **Beer list.** Per row: badge image, tap number, name, colour icon, brewery,
  style, ABV, prices. Paginated by columns × items per column.
- [A] **Other drinks.** Grouped by category with headers, optional logo,
  description, prices.
- [A] **Cocktails.** Photo, name, ingredients, one price, in at least two columns.
- [A] **Media (ads).** One image, either inside the page padding with the footer,
  or edge to edge.
- [A] **Paired media.** Two portrait images side by side. Pairing is automatic:
  consecutive portrait images that both allow pairing.
- [B] **Template pages.** 30 templates in six families (lists, split/hero, food
  cards, tap boards, promos, info) built from slots: menu, image, rotating ads,
  text, featured item, logo, ticker, clock.
- [B] Menu slot options: which kinds, taps only, columns, row or card style, min
  and max row height (auto-fit), prices on/off, tap numbers, badges and dietary
  chips, group by category, title.
- [B] Image and ads slots: fill or fit, rounded corners with a radius, seconds per
  image for ads, tag filter for ads.
- [B] Video (MP4, WebM) in image and ads slots, muted and looping, with a poster.
- [B] Featured item slot: photo, tagline, name, description, price.

### Rotation
- [A] One global duration per page (default 90 s, 5–3600). [B] duration per page
  (default 20 s, 3–3600).
- [A] Fixed order: beer pages, drinks pages, cocktail pages, then media.
  [B] Ordered playlist per zone with reorder and an include/exclude checkbox.
- [A] Footer: "Page X of N • changes in S seconds". Can be switched off. Hidden
  when there is a single page.
- [A] Pause and Next on the TV. Sync Now and Next for all screens from admin.
- [B] Menus that overflow paginate inside the page's own duration, with dots.
- [B] Deterministic schedule: every screen derives the current page from a shared
  start time and the server clock, so screens do not drift and need no chatter.

### Several screens
- [A] Screens appear in admin when their browser connects.
- [A] **Identify:** click a screen's tile and that TV shows a giant number for 5 s.
- [A] **Sort:** drag tiles into wall order; order becomes the screen number.
- [A] **Split:** screens showing the same content show consecutive pages and
  advance together (screen 1 page 1, screen 2 page 2…).
- [A] Per-screen name and content switches: beers, drinks, cocktails, media.
- [A] Per-screen layout overrides (columns, items per column, scale, logo and
  background placement). The editor for these had been removed from the UI.
- [A] Reload all screens from admin.
- [B] **Zones:** named groups of screens with one playlist, rotating in lockstep or
  independently.
- [B] **Pairing:** a new TV shows a 6-character code; admin claims it into a zone.
- [B] Several outputs on one PC: open one window per output with `?output=N`; each
  keeps its own identity.
- [B] Screen reports its resolution and orientation; admin shows last seen.

### Look
- [A][B] Light and dark themes.
- [A] Background: solid colour, one of nine bundled images or an upload, with
  size, position and opacity.
- [A] Logo badge: position (five), size, optional colour plate with rounded
  corners, padding. Hidden per media item or on full-screen media.
- [A] Text size ("cell scale"), column gap, indent for drinks and cocktails.
- [B] Organisation brand colour with a per-venue override (stored, never applied
  to the TV).

## 3. Media
- [A] Upload JPG or PNG up to 50 MB. Stored as blobs inside the database.
- [A] Per image: show/hide, allow pairing, hide logo, edge-to-edge. Drag to set
  play order.
- [A] Separate image roles: beer badge, drink logo, cocktail photo, venue logo,
  background. Role images stay out of the promo rotation, and an image in use
  cannot be deleted.
- [B] JPG, PNG, WebP, MP4, WebM up to 200 MB. Files on disk.
- [B] Automatic WebP versions at 320, 640, 1280 and 1920 px wide, never enlarged.
  The library and TVs load the size they need. Immutable cache headers.
- [B] Video duration and poster frame when ffmpeg is installed.
- [B] Library card shows dimensions and bytes saved.

## 4. Admin and operations
- [A] Admin opens as an overlay on any TV, or standalone at `/admin`.
- [A] Optional single admin password (off by default); when on, changes need a
  login. Reads are always public.
- [A] **Backup:** download a ZIP (database, images, manifest with SHA-256 for each
  file) or the raw database. **Restore** from either. Spec in v1's
  `Docs/backup.md`.
- [A] **Factory reset** behind a 6-digit code.
- [A] **Update** button: `git pull` on the installed checkout.
- [A] Network box: hostname, mDNS name, IP addresses.
- [A] mDNS: a server advertises itself (`_punters._tcp`), reachable as
  `punters.local`.
- [A] Demo data seed.
- [B] Sign in through UOA via a relay; organisations and venues; a server is bound
  to one venue.
- [B] Organisation-shared menu items and theme, pulled by each venue, with
  fork-on-edit per item.
- [B] `AUTH_DISABLED` for a single venue with no login.

## 5. Install paths
- [A] **Raspberry Pi kiosk:** one-line installer (server or client), kiosk user
  with autologin, X + Openbox + Chromium in kiosk mode, relaunch loops, sleep and
  blanking disabled, resolution and 4K pixel-doubling options, boot splash.
- [A] **Docker:** one-line installer writes a compose file, optional Watchtower.
  Multi-arch image published on `v*.*.*` tags.
- [A] **Manual:** `make install`, `make launch`, `make launch80`, `sudo make service`
  (systemd or launchd).
- [A] Server on port 80 for the Pi and Docker, 3000 in development.

## 6. What was wrong with it

These are the problems v2 exists to fix.

**Media.** [A] loads every original, up to 50 MB each, for a 32 px badge and for the
admin grid; the list endpoint ships the blobs themselves. No thumbnails, resize,
crop, search or progress. [B] fixed the thumbnails but has no crop or resize, no
search, no "used in", and buffers 200 MB uploads in memory.

**Only pubs.** [A] is four separate tables (beers, drinks, cocktails, ads) with
brewery, ABV, pints and taps wired into the model and the copy. [B] generalised
items but kept a fixed list of kinds, tap-only flags and pint defaults. Neither has
combos, sections of the venue's own naming, or anything a takeaway needs.

**Setup is not simple.** [A] has ten flat tabs in a cramped overlay on a live TV and
no first-run guidance. [B] needs a zone, a pairing, a claim, a template, slot
configuration and durations before anything shows, in vocabulary nobody explained
(zone, slot, template, output #, min/max row px).

**No preview.** In both, the only way to see a change is to walk to the TV. [B]'s
template gallery is grey wireframes and its pickers show "Image #42".

**Screens.** [A] counts open browser tabs as screens and forgets them on restart.
[B] has no identify, no order, no online indicator and no view of what a screen is
showing.

**Inconsistent saving.** Autosave, save-on-blur and Save buttons mixed; `alert`,
`prompt` and `confirm` dialogs; forced one-second spinners; edits lost silently.

**Not available to agents.** No API tokens, no machine interface, no MCP.

**Single tenant.** One settings row, one rotation clock, no venue or organisation
in [A]. [B] added organisations through a relay that keeps its own copies of users,
memberships and organisation names, which UOA should own.

**Security.** [A] returns the admin password hash from a public endpoint, lets
anyone set the password while auth is off, returns the factory-reset code in the
response that asks for it, and has a default JWT secret. [B]'s login start accepts
any return URL and attaches a redeemable ticket to it.

**Operations.** [A]'s Pi install runs the Vite dev server in production, has no
migrations (`db push --accept-data-loss`), and its factory reset skips drinks and
cocktails. Hard-coded vendor branding in the TV footer and info screen.

**Never built in either:** scheduling by time or day, AI image tools, CSV import,
audit trail, QR pairing.

## 7. Constraint on switching over

Installed venues update from `main`:

- the Pi installer clones the default branch and re-runs `git reset --hard origin/main`;
- the in-app Update button runs `git pull --ff-only`;
- install one-liners in the README and the public landing page fetch scripts from
  `raw.githubusercontent.com/…/main/…`;
- Docker installs pull `ghcr.io/rafiki270/punters:latest`, replaced on any `v*.*.*` tag.

If `main` becomes the v2 tree while a venue still tracks it, that venue's next
update deletes its running app. Before v2 lands on `main`, each installed venue has
to be moved to the `v1` branch or migrated, and v2 images need their own tag line.
Until then v2 stays on its own branch.

## 8. Where v2 stands

Checked against the list above on 3 December 2026.

**Done, often differently**

| v1 | v2 |
| --- | --- |
| Numbered taps, assign by typing, create while assigning, clear, kicked, history | The tap board. Kicked is "sold out"; the section chooses struck-through or hidden. |
| Beers, other drinks, cocktails, food as separate kinds | One menu of sections; a section's kind decides its fields. |
| Serve sizes and per-size prices | Price columns per section. |
| Default price templates | Usual prices per section, prefilled into new items. |
| Archive, hidden, disabled | One switch: on, sold out, off. |
| Beer colour, guest and dietary flags | Kept, and now shown on the TV. |
| Rotation, per-page duration, page indicator | Slides with their own durations; page dots. |
| Pause, next, sync, reload from admin | Hold, next, back, reload. Sync is no longer needed. |
| Identify and sort screens | Identify; drag the wall into order. |
| Screens split a long list between them | "Carry on across them" when screens share slides. |
| Zones | Sharing slides between screens. |
| Pairing by code | Eight characters; release; planned screens. |
| Several outputs on one PC | One window per display, each its own TV. |
| Light/dark, background, logo placement | 15 designs, own colours and fonts, logo position and size. |
| 30 templates of slots | 16 layouts, every one previewed with real content. |
| Media, pairing two portrait images | Picture layouts with 1 to 4 areas, each fit or fill. |
| WebP versions, fast loading | Kept, plus crop, resize, search and "used in". |
| Optional single admin password | Passcode. |
| Demo data | `scripts/demo.mjs`. |

**New in v2:** MCP for every operation; always-fit sizing; live previews and the wall
simulator; planned screens; photo enhancement, reshaping, generated photos and
backgrounds; the Tonight spotlight; logo preparation.

**Not built yet**

| | |
| --- | --- |
| Backup and restore | Nothing yet. Until then, copy the `data` folder. |
| Hosted sign-in, organisations, shared menus | Hosted mode has no sign-in. Self-hosted only. |
| Raspberry Pi kiosk installer, system service, published image | The container image builds and starts (`docker compose up --build`). Nothing is published, and there is no kiosk installer. |
| `punters.local` discovery | The address is shown in Settings instead. |
| Factory reset, update button | Not built. |
| Translations of the interface | English only. Currency and number style are settings. |
| Controls on the TV itself (pause, next, admin overlay) | Done from the admin instead. |
| IBU, "coming soon" taps, ticker and clock slots | Dropped. |
| Scheduling by time of day, CSV import | Never existed; still not built. |

**Built and not yet proven:** the calls to Anthropic, OpenAI and Gemini (no keys were
available to test with), and video poster frames (no ffmpeg on the test machine).
