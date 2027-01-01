# Zephyrly design system: "The Horizon"

Introduced December 2026. It replaces "Daylight" (November 2026), and the
system in `design_handoff_zephyrly_site/`, which is kept only as a record.

The idea in one line: **the app is a landscape, and distance is time.**
Today is the ground you stand on, tomorrow is the next hill, later is
further off and paler. The sky is the real sky: it follows the sun where
the person is. What you read or type on is paper beside it: the sky and
the hills are the place, and **paper is what you carry through it** (the
journal, tomorrow's card, the plan of an expedition, the map).

The values live in `src/styles/zephyrly.css` (CSS variables) and
`tailwind.config.js` (the class names). `src/index.css` holds the shadcn
variables and the shared classes. Change a colour there, not in a
component.

To try changes on a canvas before they are code, see
[claude-design.md](claude-design.md).

## What the picture means

Every part of it says something. Nothing is there only to be pretty, and
nothing is said only by the picture: the same thing is always in words too.

| In the picture | Means |
| --- | --- |
| Distance (`land-5` near and dark, `land-0` far and pale) | Time. The board's columns, the calendar's weeks, the task form's hills. |
| A cloud (`.cloud`) | Something with no date: a note, a task without a day. |
| The sun or the moon | Now. On Today's day, the calendar's now-line, a schedule. |
| A lit window | A task finished (Home, Completed). |
| Height | How much is finished: a tag's mountain on the board, the map and the 3D mountain alike (`grown()` in `lib/climb/map.js`; what is open is the number by its name), and a month's. Today's mountain and an expedition's are the work in them. Elsewhere it is how much there is: the ground under a day in the calendar is what it has at no particular time, the ground in Files is the room used. |
| The path up the mountain (Tasks) | The open tasks in the list's order, late ones red; the flag at the top is an empty list. On a phone the path is the list's own, through its tick boxes. |
| A small flag after a title | Its priority, in the person's own colour (`tasks/Flag.jsx`). |
| Mist (Recently deleted) | Soon gone: the fewer days left, the farther and paler. |
| Night with a lighthouse | Search. |
| The climber (the climb, the navigation, Today, the path in Tasks) | You, today: how far along is how much of today is finished. The yellow rope is what's done. |
| The climber and the dog on any other page | Company, and what the place is for: camp on Home, a book at Notes, a lookout on this week in the calendar, a walk through the village in Completed. |
| The dog, pressed | "What next?" It fetches one task and says why that one. |
| A wall of rock | One task, being done right now, for as long as its clock runs. |
| Snow blowing on the climb, clouds and falling snow or rain everywhere else | Late tasks: the more there are, the worse the weather. |
| Snow, blossom or red leaves on the ridges | The season where the person is. |
| The land sliding sideways between pages | Which way you went: the places are in a row, in the person's own order. |
| A constellation at camp | What was finished today, a star each. |
| A mountain in the range | A day, as tall as what was finished on it. |
| A mountain taller than the window, or alone on Home's horizon | An expedition: a big goal. A camp every few steps, lanterns lit at the ones reached. |
| A side of the 3D mountain | A day of the week ahead: today in front, tomorrow to its right, and so on round. |
| A lantern on the mountain | A task on its day. Lit gold when it is finished, red when it is late. |
| Cloud on the 3D mountain, or over a tag's | What is late there. |
| Light standing in the magnifying glass | A count for each day: gold for finished, blue for still ahead. A ring round a mountain's foot is how much of it is done. |
| Handwriting (`.by-hand`) | On paper you carry, and yours: a note's title, the names on a card or a plan. |
| A stamp | The hour and the sky a page was begun in, and how far up that day got. |
| Orange-red (`flag`) | The main thing to press, and the line at now. |

## The sky

- **It is the real one.** `src/lib/sun.js` works out sunrise and sunset for
  the day from the browser's time zone (a table of each zone's own place;
  nothing is asked of the person and nothing is sent anywhere).
  `src/lib/sky.js` turns the hour into colours, and `src/hooks/useSky.js`
  keeps them on the page as `--sky-*`, `--hill-*`, `--edge-*`, once a minute.
- **Anything that stands for time of day uses it**: the picture, Today's
  day, the calendar's hours, a schedule's edge. `dayGradient()` in `sun.js`
  makes the gradient for any stretch of any day. Don't write one by hand.
- **The sun is a moon once it has set** (`sky/SunMoon.jsx`, `Journey` in
  `sky/Scene.jsx`), and the birds go home.
- **Each theme has its own sky.** The light theme at midnight is a pale
  moonlit one, so words stay readable; the theme "With the day" turns
  light and dark with the sun itself.
- **Its way has two ends** (`lib/day-path.js`): past the last hour drawn it
  goes down behind the land, with the rest of the night in it, and comes up
  again at the other side. The ends give a little when pulled further.
- **It can be held** (`sky/HoldSun.jsx`, on Home's day and on Today's).
  Drag the sun, or use the arrow keys on it, and the light of the whole
  site goes with it, with what is on at that hour; let go and it runs back
  to now. `useSky()` gives both: `minutes` is the light's, `real` is the
  clock's. Anything that decides something goes by `real`.
- **The first page opened each day opens on a sunrise** (`openDay()`): two
  and a half seconds from before dawn to now, over a page that already
  works. Not before the sun is up, and not with "reduce motion".
- **Season and weather** (`lib/season.js`, `setGloom()`) change only the
  ridges' lines (`--rim-*`), the trees (`--tree-*`), how grey the sky is
  and what falls through it (`company/Air.jsx`), never the surfaces words
  stand on. The southern half of the world has its own seasons, and near
  the equator it is always summer. Settings → Appearance → "Weather and
  seasons" turns both off.
- `index.html` works out the first paint before the app has loaded, from
  the times kept on the last visit. If the theme's rules change, change
  both.

## The page

`Layout.jsx` gives a page one of four frames (`data-frame`):

- **Paper** (most pages): on a wide screen the picture is at the left
  (`--picture`) and the page is a sheet of paper beside it. A page may put
  something of its own on the picture (`sky/Picture.jsx`): Tasks its path, Settings its sections. Narrower than that, the page's
  title is on the sky, with a strip of hills (`SkyBand`) under it.
  Settings itself is hills there, a hill to a group.
- **Whole** (Home, the board, Completed, Recently deleted, the calendar):
  the landscape fills the window and the page is part of it.
- **Land** (Today): the day at the left, and the page is sky and hills.
- **Panes** (Notes): an open book on the land, the list its left page and
  the note its right, with the divider for a spine (see "The journal").

**A page on the land is made of `sky/HillSection.jsx`**: a named part of
the page that is a hill, its ridge rising over the one before, far ones
first. Its name is at the left on a wide screen and above the rest on a
narrow one. `Land` and `Ridge` (`sky/Scene.jsx`) are the hill without the
heading, `Peak` a mountain, `hillsFor(n)` which hills to use for n parts.
Each hill is one flat colour, so what is on it is as easy to read as on
paper. A page of paper with nothing on it shows a view (`sky/EmptyScene.jsx`).

Words on the sky go inside `.on-sky`, words on a hill inside `.land
.land-N` (which sets the surface, the hairlines and the quiet greys).
Put `dark` beside it on a near hill (`land-2` and nearer): a nested `dark`
gives everything in it the light-on-dark colours.

The pages outside the frame (sign-in, connecting an app, Terms, an
address with nothing at it, the moment before the app is up) are built
from `sky/Outdoors.jsx`.

## Colour

| Scale | What it is | Used for |
| --- | --- | --- |
| `ink-50 … ink-950` | A deep green-blue and its greys | Text, lines, the chosen one of a few |
| `sun-50 … sun-950` | Sunlight | Done, now, today |
| `night-*` | Night paper | Dark surfaces: `card` page, `sunken` fields, `raised` hover, `line` hairlines |
| `flag` | Orange-red | The main button in the light (`--go`, a shade deeper so white words read on it), the line at now |

Rules:

- **Ink is the neutral.** Don't reach for Tailwind's `slate`, `gray` or
  `zinc`.
- **Sun means done, now or today.** In the dark it is also the main
  button (moonlight). One picked out of a few is ink (`bg-chosen`), and a
  row under the pointer a quiet tint (`bg-selected`).
  In the small pop-up date picker, today is a sun *dot*, not a fill: the
  fill there belongs to the day you picked, and two filled days in two
  colours read as two selections.
- **Yellow highlight inside a note still means "this is a task."**
- **Red is for trouble only**: late, delete, errors.
- **Priority colours** belong to the person (they pick them in Settings).
  In a list each is a small flag after the title (`tasks/Flag.jsx`,
  `colorFlag`), an outline for the plain one; tick boxes are all one
  colour. On the
  calendar they tint the chip and run at full strength down its left edge
  (`colorEdge`). A calendar's own colour is thinned with `--chip` and
  `--tint`, which know what the chip is lying on.
- **A chip on the calendar has no tick box at rest.** A month of boxes
  reads as a form. The box shows where it can be used: under the pointer,
  on the chip the keyboard is on, and on a task already done. It lies over
  the chip's right end, so nothing moves when it appears. A screen with no
  pointer to hover with keeps the box showing.

## Getting around

**By the mountain** (see "The mountain"), or **by links**: Settings →
Appearance → Getting around, `gettingAround()` in `src/lib/navigation.js`,
kept per device. The mountain is how it is until someone chooses the links.
With it, the app opens on the mountain unless another page was chosen, a
page's top bar has one way back ("The mountain") where the links would be,
and the phone's bar is Mountain, Map, adding, Search and Settings. The rest of
this part is the links, and what both have.

One list of places, in `src/lib/navigation.js`: Home, Today, Calendar,
Tasks, Notes. By links the app opens on Home unless the person chose
another page. The board and
Completed are views of Tasks (a switch at the top of each,
`tasks/TasksViewSwitch.jsx`), not places of their own, though each keeps
its address so links and Back land where they meant.

- **From a tablet up: along the top** (`nav/TopNav.jsx`). The places in
  the person's order with a count beside Today and Tasks, then search (the
  command palette), the tags, the person's own menu (Settings, Recently
  deleted) and the main button. The links are in the same place on every
  page, whatever its frame. Room is short from 1280 to 1400px: measure the
  gap beside the last link before adding anything there.
- **On a phone: a tab bar** (`nav/PhoneTabs.jsx`). A word under every
  icon. The first three places, adding in the middle, and More for the
  rest: search, the other places and the tags, as hills over the bar.
- **Search everything** (`CommandPalette.jsx`, also Ctrl or Cmd K) is the
  whole window at night whatever the hour or the theme: tasks, notes, then
  things to do and places to go.
- **The map** (`map/TrailMap.jsx`, `u`, the button beside search, the You
  menu, More on a phone) shows every place at once. See "The map".
- **One "New task" button**, in the navigation. Pages don't have their
  own; they hear `SHORTCUT_EVENTS.newTask`.
- **Tags are places too.** A tag opens Tasks narrowed to it (`?tag=`), and
  stays chosen across List, Board and Completed.
- **A place with views opens in the one the person chose.** Settings →
  Appearance has "Tasks opens as" (List, Board, Completed) and "Calendar
  opens as". Everything that says "Tasks" (the navigation, the phone's tabs,
  `g a`, the palette, the start page) goes through `placePath()` in
  `navigation.js`; never link the place to `/Active` by hand. A link that
  means the list itself (Home's "still due") may. A tag from outside
  Tasks opens the board for someone who chose the board, otherwise the
  list (its count is of open tasks, so never Completed).
- **Any page can be turned off** (Settings → Appearance → Places and
  views): every place, and List, Board and Completed one by one. Off
  means out of the navigation: the navigation, the phone's tabs and More,
  the palette, the g-keys, the digit keys, the start-page and "opens as"
  choices. A link to it still works. Tasks stays while any of its views
  is on and leads to the first that is; a start page or view that is off
  moves along to the next one that's on; tags go with the list and the
  board both off; the last page on can't be turned off. Ask
  `navigation.js` (`shownPlaces`, `isPlaceShown`, `isGoToShown`,
  `shownTaskViews`) rather than listing places by hand, or a new list of
  places will offer pages people turned off.
- **Appearance is per device** (`settings/DefaultsSection.jsx`): theme
  as four views of the hills (`ThemeCards.jsx`), how it opens, which places are on and
  their order. The
  pictures use fixed palette colours on purpose; they are the one place
  a light surface is drawn in dark mode.
- **A count is the rows behind it.** The navigation and the pages ask the
  same questions (`src/lib/task-views.js`); don't count a second way.
- **Width.** Pages you read down (lists, Settings) are a column; pages you
  look across (Home, the calendar, the board, Notes) take the whole width.
  `Layout.jsx` decides, by address.
- A page starts with its own `PageHeader`, which stays put while the page
  scrolls.
- **Going somewhere is travel** (`lib/travel.js`). The hills of the picture
  slide the way you went, the near ones farther than the far ones, while
  the page itself is simply there. Words never slide.

## The climber and the dog

They live on every page (`components/company/`), drawn by the same engine
as each other (`climb/engine/company.js`).

- Put `<Company>` beside the `Ridge` they stand on, with the same numbers,
  and say what they are `doing` there. A new page gets a thing of its own
  to do that says what the page is for, or one of those there are.
- **They never stand in front of words.** On the calendar's month they
  look for a day with room; in the hours there is none, so they aren't.
- They are a picture, hidden from a screen reader. The dog alone is a
  button, "Ask the dog what to do next".
- **Ask the dog** (`company/Fetch.jsx`): press it on any page, press `f`, or
  choose it in search. It picks by `lib/climb/fetch.js`: what is about to
  begin, then today's and what is late by priority, then what is ahead. It
  always says why, and it can always be sent for something else. It lies
  over the foot of the page without closing the page off.
- **They are the person's own** (Settings → Appearance, `lib/climb/look.js`):
  jacket, pack, hat, skin, the dog's coat and its name, on this device.
  Draw them with `kit()`, never with colours of your own.
- Turning the climb off takes them away everywhere (`climbShown()`).

## Said the same everywhere

- **How much there is today** is "2 today, 2 late" (`countsSaid()` in
  `lib/day-picture.js`), on Today, Home, the mountain and the map. The number
  by "Today" in the navigation is the two together.
- **Late** is the word. Not "overdue".
- **What is next** is one rule, the dog's (`findsFor()` in
  `lib/climb/fetch.js`, `hooks/useNext.js`), always with its reason. Today's
  list keeps the order the person chose.
- `e2e/agreement.spec.ts` compares the pages on these. A new place that says
  any of them belongs in it.

## Today

The list is the page. Beside it (above it, on a phone and a tablet) is the
day itself, from sunrise to a while after sunset, with everything that has
a time on it and the sun where it is now (`day/DayColumn.jsx`, `DayArc.jsx`;
the arithmetic is `src/lib/day-picture.js`). What is left from before is
on a nearer hill of its own, "Still with you": one press brings it all to
today, or one of them, with Undo. `v` goes there. It is the only place for
that; there is no pop-up.

The ridge over the list is a trail with a stop for each of today's tasks,
from camp to the flag, and the climber walks to the next with each tick.

## The board, Completed and the calendar

- **By date** (`board/DateBoard.jsx`): a hill for each stretch of time,
  Later the farthest, and tasks with no date on clouds. A task carried to
  another hill gets that day, one carried up to the clouds loses it; both
  can be undone. A long hill shows its first rows and says how many more.
- **By tag** (`board/TagBoard.jsx`): a mountain for each tag, as tall as
  what is finished on it, side by side; the page never scrolls, the row does.
- **Completed**: this week, last week and before, each a hill with a
  village, a window lit for each task.
- **The calendar's month** is a hill to a week. **Week and day** are hours
  on their real sky, over the ground (`calendar/Ground.jsx`): all-day
  tasks, at the foot of the view while the hours scroll behind. **The
  year** is a range with a peak for each month (`lib/year.js`).

## The climb

On the mountain (below), not a page of its own: `lib/world/parts.js` has the
addresses, `components/world/parts/` the panels, and `engine/scene.js` what
the land does meanwhile. The old `/Climb` and `/Expeditions` addresses lead
there (`movedTo`). There is one mountain and one map; don't add another.

- **Any task can be climbed** (`parts/Climbing.jsx`, `climbPath(id)`): from
  the list on the mountain, or "Climb it" on the task (`tasks/ClimbIt.jsx`).
  It has a clock, or none, and the climber goes up its day's side of the
  mountain, or its expedition's own, for as long as you are at it. Each part
  of it is a bolt on the way. The navigation steps aside, and the climber in
  it carries the clock when you leave.
- **Camp** (`parts/Camp.jsx`): the end of the day, always at night. What's
  left goes to tomorrow or loses its date, tomorrow's bag shows how heavy
  it is beside a usual day, and one line goes in the note "Climbing log".
  Whoever wants to can plan tomorrow's hours there, on a card
  (`climb/RouteCard.jsx`): an ordinary note with a schedule, that the bag
  is written onto, and that burns if it is thrown in the fire (with Undo).
- **The range** (`parts/Range.jsx`): every day so far, and out over the
  clouds the real mountains all of it adds up to.
- **Metres are worked out, never stored** (`src/lib/climb/metres.js`): 60
  for anything, more for a long one, for its subtasks and for the top
  priority. So there is no score to lose, and undoing a tick takes them
  back.
- **Nobody is told off.** No streaks and no lost points. Late is weather,
  an empty day is a rest day.
- **A panel never covers what matters**: it tells the scene how much of the
  picture it takes (`useCover`) and the land moves over. The panels work
  with no picture at all, which is what `Plain.jsx` does with them.
- **It is drawn gently**: ten pictures a second while a clock runs and
  nobody is moving, none with "reduce motion" but a new one every ten
  seconds.
- **Kept on the device**: what is being climbed and the minutes on the
  clock (`pitch.js`), sound (`sound.js`, off until turned on) and Settings →
  Appearance → "Show the climb" (`shown.js`). Ask `climbShown()` before
  offering a way in.

## Expeditions

`parts/Board.jsx` and `parts/Way.jsx`, on the mountain (`g e`): a big goal
that takes weeks, as a mountain of its own.

- **It is a tag.** Its steps are the tasks with that tag, so everything
  that works on tasks works on it. All that is stored is
  `saved_tags.expedition_json` (`backend/lib/expedition.js`): when it set
  off, the day to be at the top by, and the day it got there. The rest is
  worked out (`lib/climb/expedition.js`). Given up, it is a tag again.
- **It is its tag's mountain.** The way goes round it from foot to top, a
  lantern to a step and a tent every few steps, and it is said to be as high
  as a real one: 58 steps or more are Everest.
- **You and the plan.** The party climbs with each tick. Being behind is
  said once, in words, with a way to spread the days left over the steps left.
- **Its flag is planted by hand**, at the top, and it stays in the list of
  those climbed.
- **It is seen from elsewhere**: the next one stands on Home's horizon
  (`OnHorizon`), its tag's page and board mountain say how far up it is,
  and reaching a camp is told on whatever page the task was finished
  (`ExpeditionNews`). All of it goes when the climb is turned off, and
  the tag and its tasks stay.

## The mountain

`pages/Mountain.jsx`, `components/world/`: the app as one place in three
dimensions. Pages are places at its foot, tags are mountains round it, and
going round it is going through the week.

- **Looking is not going.** The magnifying glass follows the pointer (on a
  phone it is dragged, or sent with a tap) and settles on what is under it:
  a few numbers over the place, light on the ground, one sentence
  (`lib/world/glance.js`). Pressing goes in. Every number is counted by the
  same functions as the page it stands for.
- **The glass really enlarges**: the land is drawn a second time through a
  narrower eye (`engine/scene.js`), so it is sharp, and it can have things
  in it that aren't outside it.
- **Down on it** ("Stand here", `i`): the same land from a person's height.
  Each task on that day has its lantern and a board with its tick box;
  finishing one lights it and walks you on to the next. The paper map (`u`)
  sends you to other places without leaving the ground.
- **It is the person's to arrange**: which tags are mountains, and where
  everything stands. Kept with the account (`backend/world-layout.js`). The
  summit stays put. What nobody moved keeps its own spot.
- **What is next is words, at once.** The heading, the next task with its
  tick box and the days are ordinary HTML that is there before the land is.
- **Every place is a link** in one list, "Places", for the keyboard and a
  screen reader. Reaching one brings it round and shows its glance.
- **It rests.** Nothing is drawn a few seconds after the last touch, and a
  slow machine gets a coarser picture sooner than a jerky one. Where there
  is no 3D, or only a slow one, the same places and numbers are a plain list
  (`Plain.jsx`), with the offer to draw it anyway if it can be.
- `three` is only ever imported by `engine/`, which is only ever fetched by
  the mountain. Don't import either from anywhere else.
- To look at it in a test, see `e2e/mountain-3d.spec.ts`: the browser is told
  to draw in software.

## The map

`map/TrailMap.jsx`: the whole app on one sheet of paper, unfolded over any
page and folded away again. Pressing a place walks there.

- **It is the mountain's land, seen from above.** Both pictures take what
  stands where from one hook (`hooks/useLand.js`, `lib/world/world.js`), so
  a place is on the same side of both, also after someone moves it, and its
  drawing (`map/Glyph.jsx`) is of the landmark that stands there. Never
  give the map spots of its own. `lib/climb/map.js` only puts that land on
  the paper, and lets a place step aside where names would touch.
- **Everything keeps its place.** A new tag takes the next free spot and
  moves nothing, so the map can be learned. After 16 tags the rest are
  listed in the margin.
- **A place has one name**, its page's, with a number under it where there
  is one worth knowing. No second names.
- **It says what is true**: a tag's mountain is as big as everything
  finished on it, pages turned off in Settings aren't on it, and an
  expedition's route is drawn on its mountain.
- **The country is a canvas, the places are links.** The height of the land
  is worked out in a worker (`map/ground.worker.js`) so a phone stays quick,
  then drawn once (`map/land.js`). The links lie on it in one list, "Places".
- **It folds by panels** (`map/folding.js`): each is a cut of the finished
  sheet turned about its creases. With "reduce motion" it is simply there.

## The journal

Notes (`pages/Notes.jsx`, `notes/journal/`) is a climber's notebook lying
open on the land: a leather cover, dotted paper, a ribbon, a page that
turns when another note is opened and is torn out when one is deleted.

- **A page says when it was begun**: the date, the sky and the peak it was
  begun under, with a stamp drawn from that hour (`journal/Stamp.jsx`).
- **"Today's page"** begins a note named for the day, with what has been
  climbed on it so far, or goes back to it.
- **Paper has its own colours** (`.journal-paper` in `journal.css`), day and night.
  They are the journal's, the card's, the plan's and the map's, never a
  form's or a list's.
- **The turn is a picture of the old page** over the new one, which can be
  written on from the first moment. Nothing waits for it.
- On a phone it is a pocket notebook with a wire along its top.

## Home

`pages/Home.jsx`: a grid of blocks, each a small view of something
another page shows in full. The person arranges it; nothing arranges
itself.

- **The top is the day.** A greeting, two short sentences about what is
  next (`dayLead` in `src/lib/day-picture.js`), and the sun's own path with
  today's timed things on it (`day/DayArc.jsx`). Each row of
  blocks is a hill, nearer as you go down (`layRows` in
  `src/lib/home-blocks.js` says which row a block is in).
- **A block** is `home/HomeBlock.jsx`: a heading row that is the
  link to the full page (name, a count, an arrow at the far end), and the
  content from `home/blocks.jsx`. Six columns on a laptop (a block is a
  third, a half or the whole row), two on a tablet, one on a phone.
  Headings, rows and empty lines all start 12px in, so a heading sits
  exactly over its rows' tick boxes.
- **Everything in a block can be used where it is.** Task rows tick, open
  and move to another day. An event opens. A day (a bar of Next 7 days, a
  day of Month) opens a small panel, `DayPeek`: what is on that day, each
  row usable, "New task" on that day, and "Open in Calendar". Done this
  week lists the last few finished, which can be unticked there.
- **The numbers** come from `src/lib/home-blocks.js`, plain functions
  over the tasks and notes already loaded, tested on their own. Today
  plus Late is exactly the Today page's list. Add a block there
  (`HOME_BLOCKS`, a function for its data) and in `Home.jsx` (`parts`).
- **A mark always means one thing, and says so.** In Month a dot is tasks
  due that day, red once the day has passed with any still open, and a
  ring is a day with only calendar events; the line under the grid names
  whichever of them the month shows. Bars are one shape: the same corners
  all round, an empty day's included.
- **Customize** turns the page into its own editor. A block carries three
  controls: a grip to drag it by (let go over another block and it takes
  that place; with the keyboard on the grip, the arrow keys move it), a
  settings button, and remove. The settings panel holds the rest, in
  words: Width (Narrow / Medium / Wide), the block's own settings, and
  Earlier / Later. Nothing is added to the block itself, so the page being
  arranged is the size it will be. A tray at the top lists the blocks that
  are off the page, and one added from it lands first, in sight. Content
  is held still while arranging. Every change is saved at once to the
  account (`backend/home-layout.js`), so it is the same page on every
  device. Reset forgets it, and offers Undo.
- **A block's own settings** (`BLOCK_SETTINGS`): how many rows a list
  shows, how far ahead Deadlines looks, which tag "One tag" lists. Each
  is a choice of a few. The server keeps them as small plain values and
  doesn't know what they mean, so a new setting needs no change there.
- **Colour.** Bars and dots are ink (light, on the dark hill). Sun appears where it always means
  something: today's bar and today's date (now), the progress bar (done).
  Red is a late day's dot. An event's stripe in Schedule is its
  calendar's own colour.
- **No quick-add box.** There was one; it was removed (November 2026) as
  a second, lesser way to do what New task does. A layout saved with it
  still opens: unknown blocks are dropped.

## Type

Jost, one variable file, self-hosted in `public/fonts` (SIL Open Font
Licence, text beside the files). Its letters are small for their size, so
it is drawn 8% larger (`size-adjust`).

Kalam, handwriting (same licence, same folder), is for `.by-hand` alone:
headings and short lines on paper you carry. Never for a control, a list,
or anything longer than a line or two, except in a note whose owner picks
"Handwriting" for its text.

- Page title: `.ds-page-title` (44px, 32px on a phone, weight 600), with
  `.ds-page-sub` under it.
- Body and rows: 14 to 16px, weight 500 for a title, 400 for prose.
- Meta (dates, tags, counts): 12 to 13px in `ink-500`, plain text. Not chips.
- Numbers that line up (times, dates) get `tabular-nums`.

## Words

- **Sentence case, everywhere**: "New task", "Save changes", "Recently
  deleted". Only names keep their capitals (Zephyrly, Google Calendar,
  the names of the places: Home, Today, Calendar, Tasks, Notes).
- **One name for one thing**, in the app, in the server's messages and
  in what an AI app is told: a place is called what the navigation calls it.
- **A count says what it counts.** "6 tasks, 1 event", never "7 tasks".
- **Nothing is out of sight without a word saying so.** A day in the
  month calendar shows four rows, or three and "4 more" (which opens
  the day); it never scrolls inside itself.

`cn()` runs classes through tailwind-merge, which reads the custom sizes
`text-2xs` / `text-xs2` as colours and drops them when a real text colour
follows. Inside `cn()`, write `text-[11px]` instead.

## Shape

- **Round, like a hill.** The radii are variables: `rounded-lg` is 18px,
  which makes a control 36px tall a pill; `rounded-xl` cards, `rounded-2xl`
  menus, dialogs 28px. Tick boxes and icon buttons are circles.
- **No shadows on things that sit on the page.** Only what floats (menus,
  popovers, dialogs, the undo toast) gets `shadow-pop`; a cloud has a faint
  one of its own.
- Hairlines (`border-border-hairline`) do the dividing.

## Building blocks

| Thing | Use |
| --- | --- |
| A list of rows | Wrap in `.ds-list`. Rows straight on the paper, hairlines between them, no box round them. Rows bring no border or radius of their own. |
| A choice of a few (Day · Week · Month) | `.ds-seg` around `.ds-seg-item` buttons; mark the chosen one `aria-pressed="true"`. |
| A card | `ui/Card`. Rare: on paper, a `.ds-list` is enough. |
| A tick box | `ui/Checkbox`. |
| Buttons | `ui/Button`, all pills: `default` (the red-orange flag in the light, moonlight in the dark), `outline`, `ghost`, `destructive`. Small "add" buttons are `outline` circles. |
| An on/off switch | `ui/Switch` (`checked`, `onChange`, `label`). |
| A page's top | `components/PageHeader.jsx` — title, sub-line, actions, on the sky (on paper on a wide screen); it stays put while the page scrolls. `PageSearch` is its search button. Every quiet icon button in a header takes `headerIconButton` from the same file, so search, sort and the rest are one grey. |
| The x that empties a box or removes a row | `ui/clear-button.jsx`: `ClearButton` (faint, red under the pointer). Every search box shows one once something is typed. |
| Rows that can leave and come back (anything with Undo) | `ui/row-presence.jsx`: `RowPresence`, used where you'd use framer's `AnimatePresence`, which can lose a row that comes back just as it finishes leaving. |
| A page inside Settings | `settings/parts.jsx`: `SettingsSection` (a quiet label over one surface), `SettingRow` (name left, control right) and `SettingsLink` on a `.ds-list`, `ReorderButtons`. Sentence-case labels; no card per row; no heading heavier than the label. |
| A board that fills the screen | `board/TagBoard.jsx`: the page is exactly the screen's height, columns scroll inside themselves, and sideways wheel movement anywhere on the page is handed to the board (`useSidewaysScroll`). |
| Two columns with a divider you can drag | `ui/TwoPane` (Notes, the calendar's day view). |
| A form in a dialog | `tasks/TaskForm/parts.jsx`: `FormDialog` (quiet heading, a body that scrolls, a footer that stays), `Field` (one property per line: label left, control right), `DateField` (the date button and its pop-up). The task form and the subtask form are both built from these. `side` is a picture at its left on a wide screen: the task form's is `WhenHills`, the date as land; `top` is its shorter self (`WhenBand`) on a narrower one. |
| A text box | `ui/Input`, `ui/Textarea`. 16px on phones (anything smaller makes iOS zoom the page), 14px from tablets up — the primitive does this, so don't set a size at the call site. No hand-rolled `<input>` borders, no native tick boxes: `ui/Checkbox` and `ui/Switch`. |
| Rich text | `tasks/RichDescriptionEditor.jsx`. Its format bar arrives on first focus and then stays (quieter when you're elsewhere); its menus float in a portal so nothing can cut them off; on a touch screen the bar is one line that scrolls sideways. A link looks the same everywhere: ink, sun underline. |
| Picking a date | `ui/Calendar`. The picked day is the only filled one; today is a small sun dot under its number. |
| The logo | `components/Logo.jsx`. The PNG app icons are renders of `public/icon.svg`: `node scripts/render-icons.mjs`. |
| Something went wrong | `components/Trouble.jsx`: a cloud over the sun, what happened, what to do. It uses no part that could itself be what broke. |

## While something loads

- A page waiting for its list shows the **outline of the list**
  (`ui/placeholders`): the same frame, rows the same height, bars where the
  words will be. No spinner and no "Loading…". It breathes slowly and holds
  still under "reduce motion".
- **Never say "nothing here" before the answer is in.** A device with no
  kept copy starts from an empty stand-in; `awaitingFirstAnswer`
  (`lib/loading.js`) is what tells "empty" from "not known yet". The count
  under a page's title is a blank until then (`NO_COUNT_YET`), not "0 tasks".
- A kept copy with rows in it is shown at once. An outline is for having
  nothing true to show.

- Before the app itself is up, the sky it is about to open on (`Waking`
  in `sky/Outdoors.jsx`), after a beat, so a quick start has no flash.

## Dark mode

Night, not an inversion: night paper (`night-card`), the same hills in
starlight, never pure black. The main button becomes moonlight with ink
words. Use the surface names (`bg-surface-card`, `border-border-hairline`)
where you can, since they swap by themselves, and `dark:` with a `night-*`
name where you can't.

## Nothing moves under the pointer

A click is a press and a release, and focus leaves the old box on the
*press*. So anything that changes the layout when a box loses focus —
a toolbar that hides, a typed tag turning into a chip, a new row — moves
the control being clicked before the button comes up, and the click
misses. Three rules keep that from happening:

- Chrome that appears on focus stays once it has appeared.
- Tidying on blur goes through `afterPress()` (`src/lib/afterPress.js`),
  which waits for the click and runs just ahead of it.
- A form dialog hangs from the top (`FormDialog`), so growing never moves
  what is above the new row. A centred dialog re-centres every time.

`e2e/task-flows.spec.ts` has a `humanClick` helper that holds the button
down for a moment; Playwright's own `click()` is too quick to catch this.

## What to avoid

- A picture behind something you read or type on. Lists, notes and forms
  are on paper or on one flat hill.
- A picture that says something the words don't.
- A gradient for a time of day that isn't the sun's own (`dayGradient`).
- A tinted, bordered card for every item in a list; chips round every tag
  and date; shadows on resting cards.
- A second accent colour (purple for "repeats", blue for "today").
- Pure black, or a grey that isn't ink.
- Movement over, or in, what is being read. The picture may be alive: the
  climber, the dog, the weather, the land sliding past on the way to a
  page. Words, lists and controls stay where they are and ease only when
  the person moves them. "Reduce motion" makes every scene a still
  picture.
- A figure or weather that costs a frame. A scene draws only while it can
  be seen (`useStage`), and dragging the sun must stay smooth on a slow
  phone: a component that says the hour is its own small component, so the
  page around it isn't drawn again for each minute passed.

## The design from before the mountain

Settings → Appearance → Design brings back Zephyrly as it was before the
Horizon and the mountain: the sidebar, the plain pages, Hanken Grotesk. It is
kept on the device (`localStorage.design`, `src/lib/design.js`).

- It is the old pages themselves, not a theme over today's. `src/earlier`
  mirrors `src` and holds only the files that have changed since. Every other
  file is shared, and so are the whole server and how tasks are saved, sent
  and kept offline (`vite.earlier.js` says how an import finds its file).
- It is the app of commit `f894ece`: the old look, with tasks and schedules
  that run past midnight, so nothing made in one design is lost in the other.
- `src/main.jsx` loads one design or the other, never both. The offline copy
  holds the earlier one only on devices that use it.
- **Before changing a shared file's look** (anything under `components` that
  has no copy in `src/earlier`), copy the file as it is into the same place
  in `src/earlier`, so the earlier design keeps its own. A fix to how
  something works needs no copy: both get it. A build fails if a shared file
  asks an earlier one for something it doesn't export.
- A page only the present design has must also be sent to the start page in
  `src/earlier/App.jsx`.
- `src/earlier` is linted but not type-checked. `e2e/earlier.spec.ts` opens
  every page of it.
