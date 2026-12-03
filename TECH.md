# Punters: how it is built

A TypeScript workspace with three packages. Node.js 24 runs the server's TypeScript
directly, so only the web app has a build step.

```
shared/   Pure logic used by both sides: types, the fit engine, frames, the
          rotation schedule, layouts, designs. No I/O.
server/   Fastify + SQLite (Node's built-in driver) + sharp. Stores everything,
          serves the web app, pushes live updates, exposes operations.
web/      React + Vite. The admin, and the TV player at /tv.
docs/     brief.md (what the product must be) and v1-feature-map.md (what v1 did,
          and where v2 stands against it).
scripts/  ci.mjs (check steps), dev.mjs (run both for development), demo.mjs.
```

## Run and check

| | |
| --- | --- |
| `npm ci` | install locked dependencies |
| `npm run dev` | server on 4400 (restarts on change) and web on 4401 (hot reload) |
| `npm run build` then `npm start` | production: one process on 4400 serving the built web app |
| `npm run typecheck`, `npm test` | typecheck all packages; run the tests (Node's test runner) |
| `node scripts/demo.mjs` | fill an empty server with a demo pub |

Checks run on the build fleet through the recipes in `builderella.toml`.

Settings are environment variables, all optional: see `.env.example`.

## The ideas that hold it together

### 1. One operation registry, two doors

Everything the product can do is an operation: a name, a one-line summary, a Zod
input schema and a function (`server/src/ops/`). There are 58.

- The admin calls `POST /api/rpc/<name>` with JSON.
- Agents call the same operations as MCP tools at `/mcp` (`menu.add_item` is the
  tool `menu_add_item`). The tool list is generated from the registry, so there is no
  second list to keep in step.

After any operation that changes something, every admin page and TV of that venue is
told to refetch. Files are the one exception to JSON: `POST /api/media` takes
multipart uploads (agents use `media.upload` or `media.import_url`).

MCP is stateless Streamable HTTP. Send `Authorization: Bearer <token>`; tokens are
made in Settings (`tokens.create`) and stored hashed. On a self-hosted server with no
passcode the endpoint also answers without a token, like the rest of the API.

### 2. Nothing scrolls: the fit engine

`shared/src/fit.ts` lays lists out on a virtual stage whose short side is 900 units.
Given the rows to show and the area available it chooses rows per column, the number
of columns and the text size:

- **auto** picks the largest text at which everything fits one page, limited by both
  the row height and the column width, never below a readable minimum
  (`MIN_FONT`, about 22 px on a 1080p TV);
- when that is not possible it fills pages as full as readability allows;
- a size chosen by the user (bigger/smaller) is honoured, and takes as many pages as
  it needs.

The renderer sizes every element in stage units (`--u`, a CSS container-query unit),
so a 200 px thumbnail and a 4K TV draw the same picture. Tests pin the cases the
product is judged on: 35 beers, 30 cocktails and 4 beers, landscape and portrait.

### 3. Frames and a shared clock

`shared/src/frames.ts` turns a playlist's slides into frames: one per slide, or one
per page of a slide whose list ran over. `shared/src/schedule.ts` works out which
frame a screen shows from the frames, the playlist's start time and the clock. It is
a pure function, so every TV computes it alone and they all agree; no messages pass
between screens and nothing drifts. Next, Back and Hold move or freeze the start
time. Screens sharing a playlist either mirror each other or *spread*: each takes
the next frame along and they move on together.

Each TV measures the server's clock when it fetches its feed and keeps the offset.

### 4. One renderer

`web/src/stage/` draws a frame. The TV uses it full screen; the admin uses the same
components for the wall, the simulator, thumbnails, the layout picker and the slide
editor, driven by the same `usePlayback` hook on the same clock. A preview is not a
mock-up of the TV; it is the TV.

A list steps around a logo in a top corner: only the column under the logo gives up
rows (`menuCorner` in `frames.ts`), so no band is lost across the whole screen. When
a list has to run to several pages, the rows are shared evenly between them.

### 5. Screens and TVs are separate

A **screen** is a place on the wall with its slides. A **TV** (`device`) is a browser
window that opened `/tv`. A screen can exist with no TV, which is how a wall is
planned and simulated first. A screen that shows another screen's slides keeps its
own (`own_playlist_id`) and gets them back when the two are separated. A TV with no
screen shows an eight-character code;
`screens.add` pairs it, `screens.release` unpairs it and gives it a new code. The
TV's key is kept in a ten-year cookie and in local storage. The last feed is cached
on the TV, so a TV that restarts with no network still shows its menu.

### 6. Pictures

Every upload is kept as it is and as WebP copies whose longest side is 320, 640,
1280 and 2560 px (never enlarged, transparency kept), cached under
`data/media/<venue>/<id>/`, served from `/files/` with immutable cache headers. Lists load the
320 px copy; TVs load the copy that fits. Edits (crop, turn, resize), enhancements,
reshaping and generated pictures are saved as new pictures linked to their source.
Uploads stream to disk. Originals and registered variants are also stored in SQLite in 1 MiB chunks, in the transaction that creates the media row. On startup the server imports legacy files and recreates missing or truncated serving copies from SQLite.

Slow picture work runs as a job (`server/src/ai/jobs.ts`): the operation returns at
once and the result appears in the library.

### 7. AI is optional and behind one seam

| Feature | With keys | Without |
| --- | --- | --- |
| Look an item up | Anthropic API with web search (`ai/research.ts`) | not available |
| Improve a photo, scale 1 to 5 | image model, told to keep the product as photographed | light, colour and sharpness on this machine (`media/effects.ts`) |
| Landscape to portrait and back | image model re-lays out the graphic | whole graphic over a blurred copy of itself |
| Generate an item photo, a background, a fun guest photo | image model (OpenAI or Gemini, `ai/images.ts`) | drawn backgrounds only |

Keys come from the environment, or on a self-hosted server from Settings. The image
model is the provider's default unless `PUNTERS_IMAGE_MODEL` names one. The prompts
are in `ai/prompts.ts`; they are the product's taste and are written to forbid
invented food, bigger portions, text and stock-photo gloss.

Reference pictures found during research are fetched only from public addresses
(`ai/references.ts` refuses private and loopback hosts, redirects and large files).

### 8. One codebase, hosted or self-hosted

Every table carries `venue_id`. `PUNTERS_MODE=selfhosted` (the default) has exactly
one venue and, unless a passcode is set, trusts the local network. `hosted` expects
sign-in, which is **not built yet**: in that mode only access tokens work. When it is
built it will use UnlikeOtherAI as the sole store of people, organisations and teams;
a venue keeps only the references `org_ref` and `team_ref`.

## Data

SQLite, in `data/punters.db`. The schema is the list of migrations in
`server/src/migrations.ts`; append to change it. Tables: `venue`, `section`, `item`,
`item_event` (tap and status history), `media`, `media_chunk`, `playlist`, `slide`, `device`,
`screen`, `job`, `token`, `setting`.

Money is stored in minor units. A section defines its price columns
(`["Half", "Pint"]`, or none for a single price) and each item holds a price per
column.

## HTTP surface

| | |
| --- | --- |
| `POST /api/rpc/<operation>` | run an operation |
| `GET /api/events` | live updates for the admin (Server-Sent Events) |
| `POST /api/media` | upload pictures and videos |
| `ALL /mcp` | MCP endpoint |
| `POST /api/tv/hello`, `GET /api/tv/feed`, `GET /api/tv/events` | a TV introducing itself, fetching what to show, and listening |
| `GET /api/session`, `POST /api/login`, `POST /api/logout` | passcode (self-hosted) |
| `GET /files/...` | stored pictures |
| `GET /api/health` | health check |

## Operations

`venue.get` (everything in one read), `venue.setup`, `venue.update`, `look.update`,
`look.set_logo` · `menu.add_section`, `menu.update_section`, `menu.delete_section`,
`menu.order_sections`, `menu.add_item`, `menu.update_item`, `menu.set_status`,
`menu.delete_item`, `menu.order_items` · `taps.assign`, `taps.clear`, `taps.history`
· `screens.create`, `screens.add`, `screens.release`, `screens.update`,
`screens.order`, `screens.remove`, `screens.identify`, `screens.reload`,
`screens.share`, `screens.unshare`, `screens.next`, `screens.back`, `screens.pause` ·
`slides.add`, `slides.update`, `slides.duplicate`, `slides.delete`, `slides.order` ·
`spotlight.show`, `spotlight.clear` · `media.rename`, `media.usage`, `media.delete`,
`media.edit`, `media.replace_uses`, `media.import_url`, `media.upload`,
`media.draw_background` ·
`ai.status`, `ai.configure`, `ai.research_item`, `ai.generate_item_photo`,
`ai.enhance_photo`, `ai.reformat`, `ai.generate_background`, `ai.fun_photo` ·
`system.info`, `system.set_passcode`, `tokens.create`, `tokens.list`,
`tokens.revoke`.

Each operation's summary and input schema are served by MCP `tools/list`.

## Tests

- `shared/tests`: the fit engine, frames, layouts, designs and the schedule.
- `server/tests`: operations through the real HTTP app against an in-memory
  database: setup, taps, on/off, pairing and release, planned screens, sharing,
  slides, the spotlight, the picture pipeline, the logo, access control, and that MCP
  offers and runs every operation.

The web app has no automated tests yet; it is checked by hand in a browser.

The `panels` layout stores a shape, split percentage, menu settings per panel and corresponding picture slots. The fit engine measures each list against its own rectangle. The slide advances through the longest list while shorter lists repeat. Legacy split layouts remain readable.

Beer badges reference image media separately from photos. Badge diameter is 32, 56 or 84 stage units. Tap prices keep stable keys. Section and item `servingNames` change display labels only. The TV displays the first two priced keys in section order. A blank label shows the amount alone.

The screen tile preview opens a native modal dialog and uses the full-size `ScreenPreview` player. The eye is a sibling of the selection and drag button.

`look.save_design` stores the editable look, normalized slide layout, page and orientation in the exported JPEG’s media metadata. The browser renders a fixed full-HD frame with the shared stage and rasterizes it with modern-screenshot. Renaming the JPG also renames the preset. Deleting it removes the preset from Look.
