# 17 — The Menubar and Its Dialogs

`app/js/dockui.js`, the `.menubar` / `.dlg` rules in `app/index.html`.

The viewer grew as one lil-gui panel with twenty folders, and that shape has
two faults that do not go away with more care:

* the folder you want is always scrolled off the bottom;
* two sections you want to watch at once — the drop-test parameters while the
  cloth is falling, say — cannot both be open beside the garment.

So a section becomes a **dialog**: a floating window opened from a menubar
entry, draggable by its title bar, collapsible to that bar alone, closable,
and remembering where it was put.

## What a dialog is

`MenuBar.dialog({ id, label, title, width })` adds the menubar entry and
returns a `Dialog`. The dialog is DOM only — no three.js, no lil-gui — and
hands back `.body`, an empty element the caller fills. `main.js` fills it with
a lil-gui root (`dialogGUI`), so a section's code reads exactly as it did when
it was a folder:

```js
const dropDialog = dialogGUI({ id: 'droptest', label: 'drop test',
                               title: 'drop test -- real cloth physics' });
const fDrop = dropDialog.gui;
fDrop.add(params, 'holeR', 3, 24, 0.5).name('hole radius cm');
```

## The leftmost cell names the open document

The bar begins with `.menubar-brand`. Until 2026-10-17 that was the literal
word `bodice`, hard-coded in `dockui.js` — an inert `<span>`, no handler, no
`cursor: pointer`, the third copy of the same word on screen after the `<title>`
and the HUD's `<h1>`. It was also wrong whenever it mattered: `params.garment`
offers `skirt`, `dress`, `torso` and `full`, and draft any of them and the bar
still said BODICE. A generic UI module should not know what garment the app
makes.

It holds `loadedName` now — `bodice-8gore`, `skirt-4panel`, or the stem of an
imported file — falling back to `(unsaved)`, which is what the leftmost cell of
a menubar is for everywhere else.

`MenuBar.setBrand(text)` sets it, and `main.js` calls it from **exactly one
place: the top of `updateHUD`.** That is the point of the design, not an
accident of where it was convenient. `loadedName` is assigned at eight
scattered sites (the skirt, the accordion, the drafted bodice, two import
paths, `putOnTable`, …); a `setBrand` beside each is one more place for the
ninth to forget, which is precisely how a label goes stale. Everything that
changes what is in hand already calls `updateHUD`, so the bar and the HUD's
own `pattern` row are read from the same variable in the same paint and
cannot disagree.

Two things the CSS has to do, both measured rather than assumed:

* **No `text-transform: uppercase`.** Fine for a brand, wrong for data: an
  imported `my-dress.json` is not `MY-DRESS`.
* **`display: block`, not `flex`.** `text-overflow: ellipsis` has no effect on
  a flex container's anonymous item, so the flex version clipped a long name
  mid-letter with no ellipsis at all. Capped at `28ch`; measured at
  `scrollWidth 430 > clientWidth 253` on a 43-character name, so the menu
  entries cannot be pushed off the right edge.

Verified by driving the real page, since the wiring is the whole feature and
reading the code only shows the capability (rule 9):

```
boot:               (unsaved)
after K (skirt):    skirt-4panel
after A (accordion): accordion-20x60
after try-on:       bodice-8gore
```

Position, collapsed and open state are kept in `localStorage` under
`sewing.dockui.v1`, per `id`. That is what makes the placement worth doing:
the arrangement you settle on is still there tomorrow. Clearing it is one
line in the console, or `--clear-ui-state` in the screenshot tool below.

## Two things that were measured, not assumed

**Stacking.** lil-gui's autoplaced panel sits at `z-index: 1001`. The first
version of the dialog used `z-index: 20` and opened *exactly underneath* the
main panel — the click did everything right and nothing appeared. Dialogs
start at 1100 and are raised on `pointerdown`; the menubar is at 5000.

**Label width.** `collide edge midpoints (body pokes through without it)`
pushed its own checkbox off the right edge of the dialog: the control was
there and could not be clicked. The reason now lives in the element's
`title`, and in `docs/11-cloth.md` where it belongs.

Both were found by looking at a screenshot of the real page, not by reasoning
about the CSS — which is what `tools/viewshot.py` is for:

```bash
python3 tools/viewshot.py shot.png --clear-ui-state \
  --eval 'document.querySelector(".menubar-item").click()'
```

It drives the actual viewer in headless Chrome over CDP, runs the JS you give
it, pumps frames (`__pump`, because requestAnimationFrame does not fire
headless) and exits non-zero if the page logged an error.

It also **answers dialogs**, since 2026-10-17. With the Page domain enabled
and nobody handling them, an `alert()` blocks the page until someone does, so
an `--eval` that opened one hung the evaluate it came from and the run timed
out saying nothing about why. They are now dismissed as they open, printed in
the log as `[dialog]`, and kept in `cdp.dialogs` — which turns what the page
*said* into something a check can assert on, instead of something only a
person at the screen can see.

## What is on the bar so far

Eight entries over **fifteen dialogs** and nine commands, read off the running
page rather than off the source — `(unsaved) · body ▾ · fit · patterns ▾ ·
actions ▾ · import / export ▾ · files · cloth · tests ▾`. **Three more dialogs
are on no bar entry at all**, so the page holds eighteen: `select and move the
pieces`, opened by `1. lay the pieces out [J]` as part of laying them out, and
the cutting table's tool window, both `entry: false` and pinned
([arrange-dialog-spec.md](../todos/arrange-dialog-spec.md)), and `allowance and
grain`, which hangs off the toolbar's own dropdown rather than the bar
([cutting-table-dialog-spec.md](../todos/cutting-table-dialog-spec.md)). The
counts are `document.querySelectorAll('.dlg').length` against the entries of
every open popup, measured on the served container 2026-11-29; this paragraph
had said twelve and then fourteen, each time counting only what one reading
happened to reach.

`patterns ▾` arrived on 2026-11-29 and is the first entry named for **what its
dialogs make** rather than for what they do to the screen. It holds **both of
the project's pattern producers**, added the same day: `flare and gathers`, the
flared circle skirt ([patterns-menu-spec.md](../todos/patterns-menu-spec.md)),
and `band and gores`, which drafts over a band of the body
([pattern-dialog-spec.md](../todos/pattern-dialog-spec.md)). Each is the
producer's arguments grouped into sections and then the press that uses them,
and in each case the press is the function an `actions` entry already runs —
`startAssembly` for the skirt, `tryOnCurrent` for the band — so the entry and
the button are one path, not two. The second entry is not labelled `pattern`:
on a menu called `patterns` that says nothing, and what distinguishes the two
is the band and the gores.

Both dialogs left rows behind, and the rule was the same each time: a row moves
if **the press reads it**. The ones that stayed are read by other presses whose
own windows do not exist — `[X]`'s waistband, the SVG export's allowance and
fabric width — and they are the panel's last section:

| entry | dialog title | what it holds |
|---|---|---|
| **body ▾** | *a menu* | → **size and units** (the size chart, the unit, `reframe the view`), **measurements** (titled `measurements (cm)`, 17 sliders + the nested breadth-and-depth 4), **shape**, **asymmetry**, **arms, legs and poses** |
| **fit** | fit (static, no physics) | the static fit onto the body: nine rows, `relax` and the eight numbers it reads ([fit-dialog-spec.md](../todos/fit-dialog-spec.md)) |
| **patterns ▾** | *a menu of producers* | → **flare and gathers** (the flared circle skirt: `the pattern` 6 rows, `the test darts` 2, `laying out` 1, then `lay the pieces out [J]`, which is `startAssembly` itself) ([patterns-menu-spec.md](../todos/patterns-menu-spec.md)), **band and gores** (the band drafter: `the band` 4 rows, `the mesh` 2, `trying it on` 2, then `re-draft for this body` and `try the current pattern on`, which is `tryOnCurrent` itself) ([pattern-dialog-spec.md](../todos/pattern-dialog-spec.md)) |
| **actions ▾** | *five commands and one dialog* | → `try the current pattern on`, `draft, sew and hang it [K]`, `put the pieces on the table [T]`, `1. lay the pieces out [J]`, `2. sew / stop the seams [W]` — a **dialog**, titled `sew the seams`: the start/stop button and the six numbers the pass reads ([sew-dialog-spec.md](../todos/sew-dialog-spec.md)) — `3. weld what closed, and drop [X]` ([action-menus-spec.md](../todos/action-menus-spec.md)) |
| **import / export ▾** | *a menu of commands* | → the pattern JSON in, the pattern SVG and JSON out, the garment OBJ out |
| **files** | save and load | the dress form and the pattern: saving, not exporting (docs/14-editing.md §5) |
| **cloth** | cloth | the fabric parameters every test draws on |
| **tests ▾** | *a menu* | → **disc** (the disc with a hole), **accordion** (the pleated strip), **drape (Cusick)** (the drape coefficient), **cantilever (Peirce)** (bending length) |

`body` sits first because the body comes first, and because the code that
builds it is where the folder was. It used to say "step one" here, against a
step two that was the tiled shell; that numbering went with the shell on
2026-11-28 ([tile-library-spec.md](../todos/tile-library-spec.md)). It is the first section of the eleven to
move, 2026-11-27, and the first whose *subfolders* became the entries —
[body-dialog-spec.md](../todos/body-dialog-spec.md), which also records the
one thing a dialog could not do until then: **rename itself.** The
measurement form is destroyed and rebuilt on every unit change, and carries
the unit in its name, so `Dialog.setTitle` exists now beside
`MenuBar.setBrand`, and `measurements (cm)` → `measurements (in)` was driven
in the page (bust `92` → `36.22`, 21 rows either way). The entry's own label
stays `measurements`: the label names the section, the title reports its
state.

`size and units` holds three rows, not the four it moved with: the `measure
the model` button was removed the same day
([measure-button-spec.md](../todos/measure-button-spec.md)), because it
answered into `console.table` — a control whose effect is invisible to the
person pressing it, which is the fault this document keeps finding one layer
at a time.

`tests`, not `drop test`: the menu was named after the only two experiments it
had, and the Cusick drape test drops nothing. A container named after its
first occupants stops being a container.

```bash
python3 tools/viewshot.py bar.png --clear-ui-state \
  --eval '[...document.querySelectorAll(".menubar-item")].map(x => x.textContent)'
```

## Migrating the rest

**Three sections are still in the single panel** — the shape this document
opens by calling the problem. (Unchanged by the command menus: they took
fourteen *buttons* off seven sections on 2026-11-28 and two more on 2026-11-29
— `draft, sew and hang it [K]` and `put the pieces on the table [T]` — and no
section. Unchanged, too, by the sew dialog of 2026-11-29, which took the six
rows of a *subfolder*. It was **seven** sections until later that day, when
`sewing by hand -- select, move, sew` lost its last two subfolders to the
arranging window and stopped existing: an empty folder is not a section.)
The reading below is the seven of 2026-11-28, kept because the sentences after
it are about that hour; the three are `loose ends -- waistband, sewing time,
cutting out · the drape -- how the cloth falls · view`, **12 rows**, measured
on the served container 2026-11-29 — against **21** earlier the same day,
before `band and gores` took the band drafter out of it, **30** before
`flare and gathers` became a dialog, **43** before `the cutting table -- edit
the pieces` became a toolbar and two windows, and **70** before the sew dialog
that morning.

**Not one section a person uses to make a garment is left in the panel**, which
is the end of this migration's garment-making half. What remains is the fall of
the cloth, the view, and `loose ends` — six rows whose presses are elsewhere
and whose windows do not exist yet.

**`loose ends` is the first section the migration *reduced* rather than emptied
or deleted.** `flare and gathers -- pattern pieces assembled` kept the four
rows the flared skirt's press never reads — the two waistband rows, which are
`[X]`'s, `seconds to sew the seams`, which nothing in the viewer reads at all,
and `cut asymmetric darts into it`, a fourth route that produces a pattern —
and it was **renamed**, because a folder still named for a dialog on another
menu is the defect [action-menus-spec.md](../todos/action-menus-spec.md) §5
recorded, not a thing to make a second copy of. Later the same day it took
`seam allowance cm` and `fabric width cm` from `pattern`, which only the SVG
export reads, and became `loose ends -- waistband, sewing time, cutting out`.
`pattern` and `try a pattern on` both stopped existing in that move — the
second had been two rows named after an action on another menu, and those two
rows are the arguments of the press `band and gores` now holds.
Measured the same way, reading
`.lil-gui.autoPlace > .children > .lil-gui > .title` (the `.root` selector
also catches the folders *inside* the dialogs, which is how the first reading
of this counted one too many), 2026-11-28, on the repository copy and on the
served container, which returned the same seven:

> pattern · try a pattern on ·
> flare and gathers -- pattern pieces assembled ·
> sewing by hand -- select, move, sew · the drape -- how the cloth falls ·
> the cutting table -- edit the pieces · view

The drape section read `the drape -- in this page, in wasm` when that reading
was taken and was renamed on 2026-11-29: the person at `localhost:8777` is
told what the section does, and which solver runs it stays in the comment
above the folder and in [16-solvers.md](16-solvers.md) §3b.

So **8 of the 15 original sections have moved** — the two drop tests, the
cloth they share, save/load, which is the testing corner, and then the first
two of the garment-making ones: `body` on 2026-11-27 and `fit (static, no
physics)` on 2026-11-28 — and one dialog
was born on the bar rather than migrated to it: `drape (Cusick)`, added
2026-10-17 with the instrument behind it.

**Two more sections left the panel by being deleted, not migrated**, on
2026-11-28: `shell (step two)` and `explicit joining`, which drove the
standard-triangle library ([tile-library-spec.md](../todos/tile-library-spec.md)).
`covers`, `ease`, `vLo` and `vHi` moved out of the first into `pattern`,
which is what they always drove. So: eighteen dialogs, three sections still in
the panel, and the count fell for a reason this document had not anticipated —
a section can also stop existing. It has now happened twice, and the second
time was not a deletion: `sewing by hand` ended because everything in it had
moved somewhere better.

`fit` is the first section to move as a **straight substitution**: it has no
subfolders to become menu entries the way `body`'s five did, and `fFit` is
named on nine consecutive lines of `main.js` and nowhere else in the
repository, so `gui.addFolder` became `dialogGUI` and nothing else changed.
The user asked for it *"similar to files or cloth"* — a single bar entry —
and the word they used for the floating window was *modal*, which a `Dialog`
is not and must not become: not blocking the page behind it is the whole
reason these exist. Its title keeps the parenthesis the folder carried, since
`fit` alone would read as physics; measured in the page, the title draws
227.5 px in a 357 px bar, so nothing clips.

Everything else a person uses to *make a garment* is still in the panel. The queue
for the rest is in [19-todo.md](../todos/19-todo.md), which also records the thing to
avoid repeating: `drape (Cusick)` was wired up, measured correctly, and
dropped its specimen **off the edge of the screen**, because `frameScene(true)`
frames the body and a test piece placed with `besideTheBody` is not the body.
It was found by looking at a screenshot, not by reading the code — the test
ran perfectly and was invisible. `frameOn(centre, radius)` is the fix, and
anything else placed beside the body needs it.

The one thing to remember when moving one: a programmatic change to `params`
must refresh *every* lil-gui root, so call `refreshGUI()` in `main.js` rather
than `gui.controllersRecursive()`, which would silently leave the dialogs
showing stale numbers.

## A menu, when entries belong together

`MenuBar.menu({ id, label })` makes a bar entry that drops a short list
instead of opening one dialog; `MenuBar.dialog({ ..., menu })` puts an entry
inside it. The two drop tests were the first case, 2026-10-17 — they had one
bar entry each, reading `drop: disc` and `drop: accordion`, which is a prefix
doing a container's job.

The reason is not tidiness. The bar is flat and **ten sections are still
waiting to move onto it**: fifteen entries in one scrolling row is this
document's opening complaint one level up — the one you want is off the edge.
A menu groups without taking anything away, because **the menu holds no state
of its own**. That is also the reason the user gave for `body ▾`, asked
whether it wanted one dialog or five: *"do submenus, that's more
extendible"* — and it is why a section with subfolders becomes a menu of
dialogs rather than one dialog with its subfolders intact, which would be
this document's opening complaint one level down. Its entries are the same `Dialog`s, with the same ids, the same
remembered positions and the same toggle, so moving an entry under a menu
does not move the window it opens; and both can still be open side by side,
which is what the dialogs exist for.

Three rules it follows, each because the alternative is a menu you have to
tidy up after:

* it closes on the next click anywhere else, on `Escape`, and on choosing
  something;
* the bar entry stays lit while **any** dialog under it is open, so the bar
  still says what is on screen without being opened first;
* an entry whose dialog is already open carries a dot. Without it, picking an
  open entry closes the dialog and looks like the menu did nothing.

Two things measured rather than assumed:

* **The popup is positioned from `getBoundingClientRect()`, not from an entry
  count.** The bar scrolls sideways when the window is narrow, so an entry is
  not where its index says it is. Verified aligned: `popLeft 253 = btnLeft
  253`, `popTop 35 = btnBottom 35`.
* **The dismiss handler has to survive a non-Element target.** The
  capture-phase `pointerdown` listener called `ev.target.closest(...)`, and
  `closest` is an `Element` method — a pointerdown targeting the document
  itself threw `TypeError: ev.target.closest is not a function` out of the
  listener. Found by driving it, not by reading it.

Driven through the page, the whole interaction:

```
boot                        bar [files, cloth, drop test]   0 dialogs open
menu down                   drop test <down>                0 dialogs open
picked disc                 drop test lit, disc dotted      1 dialog open
clicked on the garment      menu closed, disc still open    1 dialog open
picked disc again           drop test unlit, no dot         0 dialogs open
```

## A title is a name; what a section is *for* goes in the hint

Three of the four titles were sentences. They were clipped, and the clipped
part was the half worth reading — `.dlg-title` is `overflow: hidden;
text-overflow: ellipsis` at the dialog's own width, measured at **357 px**:

| title | measured | shown |
|---|---|---|
| `the cloth itself -- shared by every test` | 379 px | `…shared by every te` |
| `drop test -- the pleated strip, for thickness` | 427 px | `…the pleated strip, for th` |

So a title that explains itself loses its explanation first. The fix is not a
wider dialog; it is that these were two different things wearing one slot:

* **`title`** is a name. `cloth`, `the disc with a hole`, `the pleated strip`.
  All four now fit at 357/357.
* **`hint`** is what the section is for, as a tooltip on the title bar *and*
  on the entry that opens it — readable in full, and readable before the
  dialog is opened, which the title never was.

Two of the qualifiers turned out to be scaffolding the bar had already
replaced. `drop test -- ` prefixed both drop titles; they sit under a
`drop test ▾` menu now, so the title was repeating its own container. And
`the cloth **itself**` was distinguishing the fabric from the tests that use
it — which is what a separate `cloth` entry says structurally. The one piece
of real information in that title, *that every test shares these numbers and
changing one changes all of them*, was the part being cut off; it is the hint
now, where it can be read.

## A menu of commands, and the labels it put right

Two more entries went on the bar on 2026-11-28, and they are a different kind
of entry: `actions ▾` and `import / export ▾` hold **commands**, not dialogs.
The user's criterion was what the thing does to the screen — *"'try the
current pattern on', then J, then W and X are actions that change what's on
screen so they should go in an action menu. Export/import actions should go in
their own menu."* `Menu.command({ label, run, hint })` in `dockui.js` fires on
the pick and closes the menu, with no window in between; a command has no open
state, so it never carries the dot and is not counted by `_sync` — a menu of
commands alone is never lit, which is right, because nothing of it is on
screen.

What made it a request rather than a tidy-up is that the same eight things
were written out **fourteen times over seven sections** — four copies of
`[J]`, three of `exportPattern` under three different names. All fourteen rows
are gone, so each is pressed in one place now, and the `files` dialog is left
holding what it is for: **saving is not exporting**, a saved form being read
back by this program and an exported SVG being printed and cut.
[action-menus-spec.md](../todos/action-menus-spec.md), with every entry driven
through a real click on the served page in
[action-menus-todo.md](../todos/action-menus-todo.md) item 3.

**Two more actions joined them on 2026-11-29**, on the user's instruction —
*"'draft, sew and hang it' is also an action so it must be moved to the action
menu. Same for 'put the pieces on the table'"*. So `draft, sew and hang it
[K]` left `flare and gathers` and `put the pieces on the table [T]` left `the
cutting table`, and the actions menu reads six entries: the two whole-garment
routes, the table, then the numbered three. The panel fell from **78 rows to
76**, both counts read off the served container, and neither folder lost its
other rows — `flare and gathers` kept its seven sliders and `the cutting
table` kept its tools, which was §5 of that spec still standing: a section
named for an action it no longer performs. **Both halves are answered since**:
the cutting table is gone and its tools are a toolbar
([cutting-table-dialog-spec.md](../todos/cutting-table-dialog-spec.md)), and
`flare and gathers` is a dialog on the `patterns` menu, with four rows left
behind under a new name
([patterns-menu-spec.md](../todos/patterns-menu-spec.md)).
[action-menus-todo.md](../todos/action-menus-todo.md) item 7.

**And on 2026-11-29 one of the commands became a dialog again.** The user:
*"Currently, the sewing parameters are always visible on the right. The goal is
to move them to the sew action. When the menu is clicked, the modal box must
appear with the sewing parameters, and a button to start/stop the sewing."* So
`2. sew / stop the seams [W]` keeps its label and its place, fifth of six, and
stops being a `Menu.command`: it is a `dialogGUI({ ..., menu: actionsMenu })`
holding **seven rows** — the toggle, then the six numbers that were the `sew`
subfolder of `sewing by hand`. Those six had stood on screen all day under a
heading named after the key that had already left for this menu, which is
§5 of that spec answered rather than restated.

Two things follow, and both are the command's three consequences read
backwards: **the `actions` entry does light and the entry does carry the dot**
while the window is open, because a dialog is a thing on screen; and **the
button's label is the phase**, `Start` or `Stop` — the user's own words, after
the first version repeated the menu entry's wording inside the window it opens
— synced from `updateHUD` beside `MenuBar.setBrand`, because a pass also ends
when the stall detector stops it and a button reading *stop* over a still
garment is a lie about the next press. The panel fell from **76 rows to 70**,
read off the served container; the section kept `select` and `move the
selection`.
[sew-dialog-spec.md](../todos/sew-dialog-spec.md), driven entry-click,
button-click and `w` key in
[sew-dialog-todo.md](../todos/sew-dialog-todo.md) item 2.

**And later the same day the section that had held them stopped existing.**
The user: *"we want to move the select and move the selection controls into a
modal dialog that appears when running the 'lay the pieces out' action"*, then
*"Do the action and open the window as part of running"*, and *"The window
cannot be closed while there are pieces that can be moved or selected, but can
be collapsed"*. So this is the opposite shape to the sew dialog, and the
difference is what the entry is for: **`1. lay the pieces out [J]` stays a
command**, because it takes no arguments, and the window it opens holds what
is done *afterwards*. Three things are new, and each is measured on the served
container ([arrange-dialog-todo.md](../todos/arrange-dialog-todo.md) item 2):

* **A dialog on no entry.** `MenuBar.dialog({ entry: false })`: nothing on the
  bar opens `select and move the pieces`, and `startAssembly` does — the one
  path the menu entry and the `J` key already share. It opened at `520,46`,
  857 px tall, by a real click on the entry and again by a dispatched
  `keydown`.
* **A dialog that refuses to close.** `Dialog.setPinned` removes the `×`
  rather than disabling it, and `close()` returns early; `syncArrangeDialog`
  pushes `canArrange()` from `updateHUD`, beside `syncSewButton`, so `X` and
  `clearDrop` release the pin without knowing the window exists. Clicked while
  pinned, it stayed `block`; folded, it went to 37 px and back to 857; after
  `W` and `X` had welded, the `×` returned and closed it.
* **Buttons in a grid.** `.btn-grid` in `index.html` lays a folder's function
  controllers out in a grid and gives every other controller the whole row,
  since lil-gui moves a button's `.name` *inside* the button and leaves no
  label column to keep aligned. 27 rows in single file would be about
  1 400 px; the window was 857, with both folders open. **25 rows by the end of
  that day**: `where are they? (numbers)` turned out to be an eleventh
  console-only readout and the user had it removed
  ([console-readouts-todo.md](../todos/console-readouts-todo.md) item 5), and
  `grow: add whatever shares a seam [G]` went the same way once what it
  actually selects had been measured
  ([arrange-dialog-todo.md](../todos/arrange-dialog-todo.md) item 5). The
  window is still 857 px either way, because a grid row is as tall as its
  taller cell and both rows had a neighbour. **Two of the window's 27 rows
  were removed within hours of a person reading them**, which is the argument
  for the window and against the panel in one line: a row nobody can find is a
  row nobody questions.

  It was two columns of 210.5 px until **2026-11-29**, when the user asked for
  the `±` pairs to read `label | − | + | label | − | +`
  ([arrange-dialog-todo.md](../todos/arrange-dialog-todo.md) item 7). The grid
  is **six columns** now — `1fr auto auto 1fr auto auto`, measured on the
  served page as `118.5px 39px 39px 118.5px 39px 39px` — a button that carries
  its own label spans three of them, a sign button one, and a pair's name is a
  `.btn-label` div, which is not a controller at all because lil-gui has no
  controller for text. Six names instead of twelve: `move the selection` fell
  from **12 rows to 9** and the window from **856.5 px to 709.5 px**, the two
  read the same hour off `:8778` (`git archive HEAD`) and `:8777`.

The panel fell from **70 rows to 43**, both read off the served container in
the same hour, and lost a section: `sewing by hand -- select, move, sew` is
gone, which answers §5 of
[sew-dialog-spec.md](../todos/sew-dialog-spec.md) and the `sewing by hand` half
of §5 of [action-menus-spec.md](../todos/action-menus-spec.md).
[arrange-dialog-spec.md](../todos/arrange-dialog-spec.md).

## The first toolbar: the cutting table, 2026-11-29

The dialogs are not the only shape on the bar. **`the cutting table -- edit
the pieces` became a toolbar and two windows** the same day, at the user's
request — *"'the cutting table' menus must appear only after 'put the pieces
on the table', in a floating collapsible dialog, like 'fit' or 'files'. But
the tools must appear in a toolbar, and the other settings must only appear
when they are relevant to the selected tools"* — and *"Toolbars live under the
menu bar"*.

What decided which of the section's thirteen rows went where is not what the
code was (all thirteen were lil-gui controllers) but what each was *for*,
which is the criterion the actions menu was drawn on:

* **Eight tools → a strip under the bar.** `Toolbar` in `dockui.js`: buttons,
  the chosen one lit, no title bar, no fold, no close, nothing remembered —
  *a toolbar is where a thing is and a dialog is where you put it.* Its height
  is published as `--toolbar-h`, and the HUD and the panel start at
  `calc(var(--bar-h) + var(--toolbar-h))`, so the strip **shifts** them rather
  than covering their first row. The button carries the tool's **name** and
  the gesture is its tooltip — `select`, not `select -- drag to orbit` — which
  is the parenthetical habit [arrange-dialog-spec.md](../todos/arrange-dialog-spec.md)
  §6 named and left.
* **Four tool settings → one window that follows the tool.** `dart intake`,
  `spread`, `what mirror does`, `join: refuse past`, each on screen only while
  its own tool is chosen, through `fillDialogGUI` — the gesture the
  measurement form already used for a unit change. The other four tools read
  **`<tool> has no parameter`**, at the user's instruction: a window that
  answers rather than one that vanishes. Nothing on the bar lists it, so it is
  **pinned** — collapsible, not closable — the second `entry: false` dialog
  and the second `setPinned`.
* **Eight controls belonging to no tool → a dropdown on the strip.** `the
  table ▾`, which is `MenuBar.menu({ host })` — the same `.menu-pop`, so a
  toolbar dropdown is not a second popup to keep in step. Five are commands;
  the three that are numbers (the two allowances and the grain) cannot be
  menu entries, so a sixth entry opens `allowance and grain`, which **is**
  listed and therefore closes normally. The contrast is the rule: *listed, so
  closable; unlisted, so pinned.*

All three appear and disappear together, on `table && table.visible` — the
predicate `updateHUD` was already reading — pushed from the HUD paint as
`syncTableUI()` beside `syncSewButton` and `syncArrangeDialog`. It is false
**both** ways out, and the second is the one a reading of the buttons would
miss: `clear the table` hides the table, and so does `J`, because
`startAssembly` calls `table.hide()` before it lifts the pieces. Lifting the
pieces onto the body *is* leaving the cutting table, and the arranging window
takes the toolbar's place on screen.

The panel fell from **43 rows to 30** and lost its fifth section, read off the
served container. [cutting-table-dialog-spec.md](../todos/cutting-table-dialog-spec.md).

That work also closed the first of the two labels this section used to list:

* **`app/index.html` advertised `T try on`**, and `t` opens the cutting
  table. The whole strip was checked key by key against the handler, as the
  entry asked: `T` says *cutting table*, `space` says *relax / play*, and
  **`X` is listed at last** — a key that welded and dropped a garment while
  saying nothing. The same sentence was in the **HUD**, which the grep for the
  strip would not have found; it was caught by looking at the screenshot, and
  it names the actions menu now.
* **`main.js` titles the lil-gui panel `'bodice'`.** Still open. The same word
  the menubar stopped claiming, one panel over, and wrong for the same reason:
  `params.garment` also offers `skirt`, `dress`, `torso` and `full`.
