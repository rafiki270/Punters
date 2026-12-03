# Punters

Punters runs the TVs above a bar or counter: what is on, what it costs, and the
venue's own posters and photos. It is for any place with a menu on a screen: pubs,
takeaways, fast-food counters, cafés and restaurants.

This is version 2, rebuilt from an empty tree. Version 1 is archived on the `v1`
branch (tag `v1-archive`). What v2 has to be is written down in
[`docs/brief.md`](docs/brief.md).

> **Status: alpha.** It runs on a venue's own machine and everything below works
> there. The hosted service, backup and the installers are not built yet. See
> [where v2 stands](docs/v1-feature-map.md#8-where-v2-stands).

## What you can do with it

- **Put a menu on a TV in minutes.** Open one address on the TV, type the code it
  shows, and your menu is on it.
- **Any beer on any tap.** Click a tap, type a few letters, pick the beer.
- **Switch things on and off with one tap.** On, sold out, or off the menu.
- **It always fits.** Three beers or thirty-five, the list is sized to the screen.
  Nothing scrolls. When there is too much for one screen it turns the page, or
  carries on across the next screen.
- **See it before the customers do.** Every preview is drawn by the same code as
  the TV, on the same clock. Plan a wall of screens and watch it before a single
  TV is connected.
- **Editable layout panels.** Pick a split, tap a panel and choose a picture or menu sections. Each list turns its own pages on landscape and portrait TVs.
- **Beer badges and servings.** Upload a circular badge, choose its size, and add tasting notes above the brewery and style. Set the two serving names in Settings or override them on a beer. Only priced servings appear.
- **15 designs.** Change any colour or font with a click and watch
  your real menu change. Nothing reaches the TVs until you say so.
- **Pictures that load fast.** Every upload is kept once and shrunk copies are made
  for lists and screens. Crop, resize and reshape them in the library.
- **Tonight.** Take a photo of a customer and put it on the screens for the
  evening. It comes down by itself.
- **Anything you can do, an AI assistant can do.** Every action is also an MCP tool.

AI is optional. With keys added in Settings, Punters can look up what a cocktail is,
generate a photo of it, improve your food photos while keeping them truthful,
rearrange a poster from landscape to portrait, and generate backgrounds. Without
keys, the photo touch-up, reshaping and ready-made backgrounds still work on your
own machine.

## What it looks like

A TV showing 34 beers on one screen, sized to fit:

![A TV showing a 34-tap beer list in three columns](docs/screenshots/tv-34-taps.jpg)

The wall of screens in the admin, each one a live picture of its TV:

![The Screens page with three screens](docs/screenshots/screens.jpg)

The tap board:

![The tap board with 34 taps in two columns](docs/screenshots/tap-board.jpg)

## Run it

You need [Node.js 24](https://nodejs.org) or newer.

```bash
git clone https://github.com/rafiki270/Punters.git
cd Punters
npm ci
npm run build   # builds the web app once
npm start       # http://localhost:4400
```

Open the address it prints, answer two questions, and follow the three steps on
screen to connect a TV. Your data lives in the `data` folder.

Want to look around first? Start the server, then fill it with a demo pub:

```bash
node scripts/demo.mjs
```

With Docker:

```bash
docker compose up --build   # http://localhost:4400, data in ./data
```

## On the TV

Open `http://<your-server>:4400/tv` in the TV's browser. It shows an eight-character
code. In Punters, go to **Screens**, choose **Add TV** and type the code. The TV
remembers itself after a restart.

One computer driving several TVs opens one window per TV; the pairing screen offers
to do this for you.

## For developers

Architecture, the operation list, the MCP endpoint and the rules for contributors
are in [`TECH.md`](TECH.md) and [`AGENTS.md`](AGENTS.md).

## Licence

Apache 2.0. See [`LICENSE`](LICENSE).

## Save a venue

Edits save automatically to `punters.db` in the server data directory. The database
includes screen order, slides, prices, logos, uploads and thumbnails. Use SQLite’s
online backup command to make a consistent copy while the server is running:

```sh
sqlite3 /path/to/data/punters.db ".backup '/path/to/backup.sqlite'"
```

To restore to a fresh installation, place the backup in an empty data directory as
`punters.db` before starting the server. Punters rebuilds the media directory.
On the first upgrade from an older version, keep the existing media directory
beside the database so its files can be imported.

The [Automat Matuška JZP example](examples/jzp/) sets up a five-screen Czech taproom on an empty venue.

On **Screens**, select a TV and press **Space** or click the eye next to its status dot to see its live picture. Press **Escape** to return.

**Save design** in a screen preview or under **Look** saves the current look and editable slide layout. Its full-HD JPG appears in **Media**, where **Download the original** saves it to your device. Choose the named design in **Look** to try its colours and fonts, or in **Add a slide** to reuse its layout.
