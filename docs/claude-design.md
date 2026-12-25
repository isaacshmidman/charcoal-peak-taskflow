# Designing Zephyrly in Claude Design

The app's real pages, on a canvas where anything can be changed, with a way
back into the code.

- [The canvas](https://claude.ai/artifact/V5T4qW6GMwaf6FMrJUDaJD): every page of
  the app, on a computer and on a phone, light and dark. It has four parts:
  the main pages, the mountain with the climb and the expeditions, Settings
  with each of its sections, and the pages outside the app (sign in, connecting
  an AI app, terms, privacy, page not found).
- [The design system](https://claude.ai/artifact/AN9onQEoymEMAKynR9P21i): the
  colours, type and shared components those pages are made of. Read-only
  there, because it is made from the code.

Both are private to Isaac. Their addresses are in
`scripts/design/claude-design.json`.

## Playing with it

1. Open the canvas. Change the light pages on the **Play** pages. The dark ones
   show the same page in dark, so they follow by themselves.
2. Leave the **Site today** pages alone. It is the site as it was exported, and it is what
   an edit is compared with.
3. To try two ideas, duplicate an artboard. Claude Design keeps no history, so a
   duplicate is also how to keep a version.
4. When something is worth having, ask Claude in this project: "bring over the
   new Today page".

What the app paints rather than lays out (the 3D mountain, the climber and the
dog, the camp at night) is a picture there. It can be moved, resized or swapped
for another, but not taken apart: say in words what should change in it.

Nothing on the canvas touches the app. It changes when Claude writes the code
and the pull request is merged.

The tasks on the canvas are made up (`scripts/design/sample-data.mjs`). No
account's data goes there.

## How it stays connected

The code is the only source. Nothing is redrawn by hand:

    code ── design:export ──▶ canvas ── your edits ──▶ design:changes ──▶ code

- `npm run design:export` starts the app with the made-up account, opens each
  page in a browser, and saves what it drew. Every element is marked with the
  file and line that drew it (`data-src`) and, for a shared component, the line
  that used it (`data-used`). It then draws each saved page without the app and
  compares the two pictures, and fails if they differ. What the app paints on a
  `<canvas>` comes along as pictures, in `pictures/`, each named after what it
  holds. The result is in `.design/`, which git ignores.
- `npm run design:changes -- <folder>` compares **Play** with **Site today** and
  lists every difference with the line of code that draws it.

The app itself knows nothing about any of this. All of it is in
`scripts/design/`.

## For Claude: bringing a design into the code

1. List the canvas's files, then read the `project/*.dc.html` files into an empty folder.
2. Run `npm run design:changes -- <folder>`.
3. Make each change where it belongs. A colour, size or shadow used everywhere
   is a variable in `src/styles/zephyrly.css`. A change to a shared component is
   made in it (`data-src`) if every use should change, and where it is used
   (`data-used`) if only that one should. Don't paste the canvas's inline styles
   into the code. Ask if it isn't clear which was meant.
4. Look at dark mode, the phone and the states the canvas doesn't show (hover,
   empty, loading). Keep `docs/design-system.md` true.
5. Open a pull request. Once it is merged, export and update the canvas.

## For Claude: updating the canvas

1. Run `npm run design:export` (in the cloud, with
   `CHROMIUM_PATH=/opt/pw-browsers/chromium`).
2. **Read the canvas first and run `design:changes` on it.** A page with edits
   that aren't in the code yet must not be replaced, and nor must the
   `Now…` page it is compared with. Leave both as they are, and leave out
   artboards the person added.
3. Send the other files from `.design/canvas/` and `.design/system/`, giving the
   version just read as the base, so that an edit made in between is refused
   rather than lost. For `canvas.json`, start from the live one: it also holds
   where the person moved things, and any notes and artboards they added. The
   canvas saves that file whenever it is open, so expect it to differ from the
   last one sent even when nobody changed anything.
4. Take away the pictures and fonts that no page left on the canvas uses.
5. Look at the result.

## Adding a page

Add it to `PAGES` in `scripts/design/export.mjs`, with something to wait for
that shows it has finished loading. The comment above the list says what else an
entry can hold, such as the rows to press to get there. What opens over a page
(the task editor, menus, questions) isn't exported. If it needs more to show, add that to
`scripts/design/sample-data.mjs`. To put a shared component in the design
system, add it to `COMPONENTS` in `scripts/design/system.mjs` and to
`scripts/design/components.jsx`.

## Why not `/design-sync`

Claude Code has a command of that name, and the design system's page mentions
it. It brings over components, not the finished pages, so it would not give a
canvas of the site to play on. `design:export` does both. Don't use the two on
the same design system: each would overwrite the other.
