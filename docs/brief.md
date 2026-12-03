# Punters v2 — brief

Written 3 December 2026 from the owner's spoken brief and follow-up notes the same day. This is the statement of what
v2 has to be. Where the dictation was ambiguous, the reading taken is listed under
[Readings of the brief](#readings-of-the-brief) so it can be corrected.

## Starting point

- The whole of `main` as it stood on 3 December 2026 is archived as version 1:
  branch `v1`, tag `v1-archive` (commit `774ca6c`). That covers the original taproom
  app and the earlier `v2/` rewrite attempt that lived beside it.
- v2 starts from an empty tree. Nothing is carried over as code. What v1 could do is
  recorded in [`v1-feature-map.md`](v1-feature-map.md) and is the parity checklist.

## What Punters is

Software that runs the TVs above a bar or counter: what is available, what is on the
menu, what it costs, and the venue's own promotional graphics.

## Who it is for

Not only craft-beer pubs. Any venue with screens above the counter:

- pubs, bars and taprooms
- takeaways
- fast-food chains
- cafés, restaurants and anyone else with a menu on a TV

So nothing in the product may assume beer. Taps, pints and ABV are one kind of menu
among several, next to food, cocktails, coffee, combo meals and so on.

## How it runs

- **Hosted.** We run it on a server; a venue signs up and uses it.
- **Self-hosted.** A venue runs the same software on its own machine.

Both come from one codebase and behave the same.

The TVs are driven in one of two ways, and both must work without special effort:

- **One PC, several TVs.** A single computer with several video outputs.
- **One PC per TV.** Each TV has its own small computer (or is a smart TV with a browser).

## What it has to do

### 1. Everything v1 already does

Nothing a venue can do today may be lost. The parity list is the v1 feature map.

Two things in v1 worked well and are the reference for how v2 should feel, even
though the old interface was ugly:

- **Any beer on any tap.** The pub had 34 taps. With the list of beers in front of
  you, you put whatever beer on whatever tap, directly.
- **Switching cocktails on and off.** One action to enable or disable a cocktail.

### 2. MCP everywhere

Everything is MCP-enabled. Anything a person can do in the interface, an AI agent can
do through MCP: manage the menu, screens, layouts, media and the AI image tools.

### 3. Designs (templates)

**15 designs**, each with its own fonts and colours, so a chalkboard pub, a neon
cocktail bar and a bright fast-food counter do not all look the same.

Every venue can then make a design its own, by clicking, with nothing to learn:

- **Colours:** click a colour dot to change it. There are preset colours and any
  custom colour.
- **Fonts:** pick a different one and see it change.
- **Lines:** horizontal or vertical divider lines, in a colour that suits the theme.
- **Live preview:** while setting up the look, a preview sits on the left showing
  the venue's **real items**. Every click changes it in real time.

### 4. Layouts

**15 page layouts.** The user picks the design they want. For example: media on the
left and the menu on the right; or a single column on the left with two picture
areas, one under the other, on the right.

Layouts take the venue's own graphics. The user drops the graphic they want into a
picture area, and can choose to show **two next to each other** (for example two
portrait posters side by side on a landscape TV).

Each picture area has its own scaling choice: **aspect fit** (the whole picture,
inside the area) or **aspect fill** (the area filled, the overflow cropped).

### Logo

- Upload the logo of the restaurant or place.
- Check it is the right size and **resize it** if needed.
- **Keep its transparent pixels** (alpha).
- Choose **where the logo sits**. It stays in the same position across slides.

### Page dots

Choose whether to show pagination at the bottom: dots showing where we are, like the
page dots on an iPhone home screen.

### 5. It always fits, and it never scrolls

A TV shows a static picture. Nothing scrolls. Whatever the venue puts on a screen
has to fit that screen, always.

- The same menu layout has to work for **3 or 4 beers** on a telly and for **35**.
- **20 to 30 cocktails** on one TV has to be possible.
- The user can make it **smaller** or **bigger**.
- When it genuinely cannot fit one screen, it splits: pages that switch, or two
  screens that carry it between them.

These are the test cases the interface is checked against.

### 6. Backgrounds

- **Predefined** backgrounds to pick from.
- **Upload** the venue's own branding.
- **Generate** a background, including one made from the venue's own branding.

### 7. Screens

- As many screens as the venue has.
- Each screen either **rotates** through several things or stays **stationary** on
  one. The venue chooses per screen.
- Screens must be easy to **identify** (which TV is which) and to **sort** (put them
  in the order they hang on the wall), in the most intuitive way possible.
- **Simulator.** If the venue is going to have three TVs in a row, it must be able to
  simulate three TVs in a row: a full simulator of what will be displayed on each TV.

Connecting a TV:

1. The TV goes to **a single URL**.
2. If it is not registered, it shows a code: **eight letters and numbers, as 4 and
   4**, each in its own bordered token.
3. In the system the user chooses **Add TV** and types those letters in. At that
   moment the TV is registered to their account.
4. The user can **release** a TV. It then shows a code again.
5. The TV's identity is saved **permanently in a cookie** on the TV, so it survives
   a restart.

### 8. Menu

- As many items as the venue wants: cocktails, beers, food, anything.
- Adding and changing items must be quick, including marking something unavailable.

### 9. Media library

The v1 media library is slow and poor. In v2:

- Upload graphics.
- **Resize** them.
- **Thumbnails** and properly sized versions, so the library and the screens load
  fast instead of pulling full-size originals.

### 10. AI photo enhancement

Venues take pictures of their food, or send us the pictures. Each picture can be run
through an AI to make it look better:

- A **scale** for how much better, from a light touch upwards.
- It must stay the **real product**. Same dish, same portion, same ingredients.
- What "better" means: more balanced colours, a cleaner background, better lit,
  tastier-looking.

### 11. AI cocktail pictures

Adding a cocktail:

1. The user enters the cocktail.
2. An LLM researches, quickly, what that cocktail is and what it looks like.
3. If it is a known cocktail, a **Generate picture** button appears.
4. Pressing it generates **our own original picture**, based on the reference
   pictures the research found.

### 12. AI orientation conversion

Submit a graphic to an AI to convert it from **landscape to portrait** or **portrait
to landscape**, keeping everything that is in it (all the text, logos, products and
prices), rearranged for the new shape.

### 13. Tonight: a customer on the screens

A member of staff takes a photo of a customer and says "put it on for tonight":

- choose **where** it is displayed or rotated;
- it stays **until the next one arrives**, or **just for tonight**, and then the
  screens go back to their default;
- choose what **fun** to have with the person's picture. The fun version is generated
  with the OpenAI image API.

## How it has to feel

- **No AI slop.** Not in the interface, not in the copy, not in the generated images.
  No page fillers.
- **Intuitive.** A bar manager should not need a manual.
- **Super simple setup.** From nothing to a menu on a TV in minutes.
- The interface is designed around the person using it, not around the data model.
- Click and change, so anybody can configure whatever they want.

## How the work proceeds

1. Archive `main` as version 1. Done: branch `v1`, tag `v1-archive`.
2. Write this brief in `docs/`.
3. Map what the old system did (sub-agents), into `docs/v1-feature-map.md`.
4. Design and build the v2 interface, as usable and user-centred as it can be made.
5. Have the whole interface reviewed for usability by an Opus agent, run it against
   the most highly regarded UX/UI skill on GitHub, and remove any UI slop or filler
   the review finds.

## Readings of the brief

The brief was dictated. These are the places where a word was unclear and a reading
was chosen. Correct any that are wrong.

| Heard | Read as | Why it matters |
| --- | --- | --- |
| "Gravber pubs" | craft-beer pubs | Defines the audience v1 served and v2 widens. |
| "into those slideouts, insert graphics" | into those slides/layouts | Graphics go into layout slots, not a separate feature. |
| "an LLM is going to kick out" | an LLM kicks in | The research step starts automatically when a cocktail is added. |
| "if it's an owned cocktail" | if it's a known cocktail | The Generate button depends on research finding what the drink looks like. A house cocktail nobody has photographed needs another route: the venue's own photo or description. v2 supports both. |
| "set if there are two next to each other" | two graphics side by side on one screen | v1 calls this pairing. |
| "scale, aspect, fit, scale, aspect, fill" | each picture area chooses aspect fit or aspect fill | The two standard ways to scale a picture into a box. |
| "OpenAI Image 2.5, or whatever it is" | OpenAI's current image model | The model is a setting, not fixed in code. |
| "select a section where it's supposed to be displayed" | choose which screens show the photo | "Section" here means a place on the wall, not a menu section. |

## Beer badges, serving sizes and editable panels

A beer can have a circular badge separate from its product photo. Its size determines how much room the row needs. Show the short description above the brewery, style and ABV. Show up to two priced servings, half before pint by default. Venues can name the sizes in Settings and override them for a particular beer, including a third pint, metric measures or a price without a label.

In a split layout each panel can show an uploaded picture or selected menu sections. Support side-by-side and stacked pairs, one panel opposite two in all four directions, and portrait TVs. Each menu paginates inside its panel.

Venue data and media must survive a restart and a restore from one SQLite backup.
The JZP example uses five adjacent, independently editable landscape screens.
A selected TV opens at full size with Space or its eye button. Saving a named design keeps its editable look and layout and adds its JPG to Media.
