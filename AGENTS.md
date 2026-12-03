# Agent collaboration guidelines

- Do not revert work outside the code or files you are actively editing. Several
  agents may be working on this codebase at once.
- Keep every source file under 500 lines. Split larger changes into smaller, focused
  files. Docs, config and JSON are exempt.
- When you touch core behaviour (the fit engine, the rotation schedule, pairing,
  taps, operations), add or update the automated tests that cover it.
- Keep `README.md`, `TECH.md` and this file in step with what the code does. They
  are part of the change, not follow-up work.
- `docs/brief.md` is the statement of what the product must be. Read it before
  designing anything. If a request changes the product, update the brief.

## Rules specific to this codebase

- **One operation, two doors.** Everything the product can do is an operation in
  `server/src/ops/`. The admin calls operations over HTTP; agents call the same ones
  over MCP. Never add an HTTP route that changes data, and never add a capability to
  the web app that is not an operation. The test `every operation is described and
  has a unique tool name` and the MCP parity test guard this.
- **One renderer.** A TV, a thumbnail and the slide editor all draw with
  `web/src/stage/`. A preview must never be a separate implementation.
- **Nothing scrolls on a TV.** Anything shown on a stage must be laid out by the fit
  engine in `shared/src/fit.ts` or sized in stage units. Add a test with a large and
  a small case for any new list-like layout.
- **Every row belongs to a venue.** Every table has `venue_id`, and every store
  function takes a `venueId`. Do not write a query without it.
- **Originals are never overwritten.** Picture work (crop, enhance, reshape,
  generate) makes a new picture linked to its source.
- **Words on screen are for a bar manager.** No jargon, no filler, no exclamation
  marks. Say what a control does. If a sentence could be deleted without loss,
  delete it.
- **The look is tried before it is shown.** Changes on the Look page stay in the
  preview until the user presses "Put it on the screens". Everything else in the
  admin saves as it is changed, with no Save button.
- **Identity.** When hosted sign-in is built it uses UnlikeOtherAI (UOA) as the only
  store of people, organisations and teams. This product keeps a UOA reference on a
  venue (`org_ref`, `team_ref`) and nothing else about a person.

## Checks

Run through Builderella (`builderella.toml`):

- `check`: install, typecheck, tests and the web build.
- `backend`: typecheck and tests for `shared` and `server`.

Locally the same steps are `npm run typecheck`, `npm test` and `npm run build`.

- Keep panel rectangles shared between playback, preview, the picker and pagination. Preserve stored legacy layouts until the user edits them.
- Keep beer badge and product photo references separate. A serving label edit must preserve its price amount, including zero.
- Persist original uploads and all registered variants in the same SQLite transaction as media metadata. Keep the file cache available for normal playback and HTTP Range requests.
- Keep the Space shortcut scoped to the Screens page. Preserve typing, native button activation and other open dialogs.
- Export saved designs from the shared stage at TV resolution. Saving a design must leave the published look and playlists alone.
