# a patterns menu, and the flared skirt behind a dialog on it — SPEC

Paired with [patterns-menu-todo.md](patterns-menu-todo.md), which is its queue
(rule 11). This document holds the requirement and the resolved questions; the
todo holds the work they imply.

## 0. The premise

**From the user, 2026-11-29**, asked what `flare and gathers` does and whether
it is a pattern producer: *"In that case we want to create a new "patterns"
menu, add a submenu for that, put the settings in a dialog, with a button to
validate which will do the same thing as what "lay the pieces out" does
today."*

So this pair is **not** another step of the panel migration for its own sake
([19-todo.md](19-todo.md)'s migration item). The reason the section moves is
that it was identified as **a pattern producer's argument list**, and a
producer belongs on a menu named for what it makes rather than in a folder on
the right-hand panel. The migration gets a sixth section out of the panel as a
side effect, not as the point.

## 1. What `flare and gathers` actually is

Read out of `app/js/main.js` and `app/js/skirt.js`, 2026-11-29, by following
what each row is read *by* (rule 9) rather than by reading the folder's name.

The producer is **`flaredSkirtPattern`** (`app/js/skirt.js`): N panels, each a
circular sector, the waist edge measured off the body's waist ring at a given
ease, the hem set by a slider, and
`hem = waist + 2·π·circleFraction·length` — the formula is
`docs/12-flare.md` §1. It has **three callers in the viewer**, which is the
first thing the folder's name hides:

| what reads the sliders | where | what it then does |
|---|---|---|
| `startSkirt` — `draft, sew and hang it [K]` | `main.js:840` | drafts, sews flat, pins the waistband, hangs it |
| `currentSkirtPattern` — reached by `[T]` and `[J]` | `main.js:3512` | drafts **only if nothing is in hand**, then tables or lays out |
| `cutAsymmetricDarts` — a button in the folder | `main.js:3478` | drafts fresh, cuts the lopsided fixture, puts it on the table |

**Only six of the folder's thirteen rows are that producer's arguments.** The
other seven are read by four other parts of the program, and the folder is a
producer's dialog with four sections' rows mixed into it:

| row | `params` | read by |
|---|---|---|
| `panels (2, 4, 6, 8)` | `skirtPanels` | the draft |
| `hem circumference cm` | `skirtHemCm` | the draft |
| `length cm` | `skirtLengthCm` | the draft |
| `gather (1 = flat, 2 = dirndl)` | `skirtGather` | the draft |
| `waist ease cm` | `skirtEaseCm` | the draft (via `waistRing`) |
| `triangle edge cm` | `skirtEdge` | the draft |
| `cut the test darts in [J, K]` | `skirtDarts` | the draft, in `currentSkirtPattern` |
| `test dart size (1 = as drafted)` | `dartScale` | the draft, and `cutAsymmetricDarts` |
| `arrange this far out, cm` | `standoffCm` | **the laying out** — `layOut` at `main.js:901` |
| `seconds to sew the seams` | `stitchSeconds` | **nothing in the viewer** — see §6 |
| `waistband (off = it slides off)` | `pinWaist` | **the weld and drop** — `finishAssembly`, `main.js:1306` |
| `waistband reaches this far, cm` | `waistPinReachCm` | the same, via `waistPinReach` |
| `cut asymmetric darts into it` | — | its own producer route onto the cutting table |

## 2. The menu is `patterns`, and it is designed for two producers

`bar.menu({ id: 'patterns', label: 'patterns' })`, placed **after `fit` and
before `actions`**, so the bar reads
`(unsaved) | body | fit | patterns | actions | import / export | files | cloth | tests`.
That order is the order of the work: a body, a fit, a pattern drafted over it,
then the actions that assemble it.

A menu holds no state of its own (`docs/17-interface.md`): its entries are
dialogs with their own ids and remembered positions, so grouping two producers
here never stops both being open at once. The menu takes **one entry now** —
`flare and gathers` — and the second is named in §5 rather than built, because
a menu designed for one producer when there are two is how the panel got the
way it is.

## 3. The dialog, and its rows grouped by section

The user, 2026-11-29, asked which rows should move: *"'cut the test darts' is
part of the process, since if it's not checked, there are no test darts. So
group them by section in the dialog. For those that you don't know what do
with them, keep them in the right panel."*

**That gives the criterion, and it is not "is it a draft argument":** it is
*does the press read it*. `cut the test darts` is a checkbox that changes what
comes out of the draft, so it moves even though it is not a sector dimension.
Applied to all thirteen, three sections move and four rows stay.

`dialogGUI({ id: 'skirt', label: 'flare and gathers', title: 'flare and
gathers', menu: patternsMenu })`, holding three lil-gui subfolders and then the
button:

- **`the pattern`** — the six draft arguments, in the order they are in now.
- **`the test darts`** — `cut the test darts in [J, K]` and `test dart size`.
  Both are read by `currentSkirtPattern`, which is the function the button
  reaches, so they are arguments to this press in exactly the way the user
  said.
- **`laying out`** — `arrange this far out, cm` alone. It is **not** a draft
  argument, and it moves anyway because `startAssembly` reads it at the press
  (`main.js:901`): it is an argument to the button, and the button is what
  this window is for. The alternative home is the arranging window
  ([arrange-dialog-spec.md](arrange-dialog-spec.md)), and it is the wrong one
  — that window opens *after* `layOut` has already run, so a standoff set
  there changes nothing until the next press.
- **The button, last.** The sew dialog put its button *first*, deliberately
  ([sew-dialog-spec.md](sew-dialog-spec.md) §1), because there the entry was
  an action before the window existed and the press is what the person came
  for. This window is the opposite shape and the user's word for it is
  *validate*: the values are set, then the press is made. A button above the
  values it reads would be the only control in the page you scroll past to get
  to its arguments.

**Four rows stay in the panel**, each named in §6 rather than quietly moved:
`seconds to sew the seams`, the two waistband rows, and `cut asymmetric darts
into it`. The folder `flare and gathers -- pattern pieces assembled` therefore
**survives with four rows**, and it is renamed rather than left claiming to be
the flared skirt's section — a folder named for a dialog on another menu is
[action-menus-spec.md](action-menus-spec.md) §5's defect, and this pair will
not create a fresh copy of it. Its new name is the honest one for what is left
in it: **`loose ends -- waistband, sewing time, asym darts`**. This is the
first section the migration **reduces** rather than empties or deletes — the
panel fell from 30 rows over five sections to **21 over five**, measured on
the served container ([patterns-menu-todo.md](patterns-menu-todo.md) item 1).

## 4. The button does what `[J]` does, and both keys stay

The user, 2026-11-29: *"The validate button does the same as what J does,
that's what I said"* — and read literally that is exact, not approximate.
`1. lay the pieces out [J]` runs `startAssembly`, which calls
`currentArrangePattern` → `currentSkirtPattern`, which **drafts the flared
skirt from these sliders when nothing is in hand** and lays the pieces around
the body with gravity off, nothing moving, the arranging window open.

- The button is **`startAssembly`**, the same function, not a copy of its
  steps. One path, not two (rule 9: the wiring is the feature).
- It is labelled **`lay the pieces out [J]`**, naming the action and its key,
  because a button whose label is `validate` tells a person nothing about what
  is about to happen to the screen.
- **`1. lay the pieces out [J]` stays on the `actions` menu, unchanged.** It
  is not a duplicate of this button: `J` lays out *whatever is in hand* — a
  pattern off the cutting table, an imported file, a bodice drafted over a
  band — and only falls back to drafting a skirt when nothing is. The button
  here is the skirt's way in; `J` is every pattern's.
- **`draft, sew and hang it [K]` stays too.** The user, 2026-11-29: *"K is not
  a duplicate, it does more than J"* — `startSkirt` sews the seams flat, pins
  the waistband on over a third of a second and hangs the result, which is
  three things `startAssembly` does not do. It keeps its place on `actions`,
  where it moved the same day
  ([action-menus-spec.md](action-menus-spec.md) §1).

So the `actions` menu is **untouched by this pair**: six entries, five
commands and one dialog.

## 5. The second producer, named and queued (rule 10)

The **`pattern`** folder is the project's other producer — `covers`,
`vLo`/`vHi`, `ease (cm)`, `gores (panels)`, `vertical resolution` and
`re-draft for this body` — and it drafts a bodice, dress or torso over a band
of the body (`patternJSON` in `main.js`; the band is `band()` in
`app/js/body.js`). It is the second entry this menu is shaped for, and the
user agreed it is not this pair's work.

It is **not moved here**, and the reason is worth writing down: its
`re-draft for this body` button changes **nothing on screen** — measured, the
viewport and the readout come back byte-identical — so its validate press is
not `startAssembly` and the dialog is not this dialog with different sliders.
Deciding what that button should do is its own question and gets its own pair.

**Answered the same day, on the user's instruction** — *"Then do the other
one, as you suggested"* — by
[pattern-dialog-spec.md](pattern-dialog-spec.md), whose §2 takes the answer out
of the code rather than out of taste: the press is `try the current pattern
on`, because `tryOnCurrent` is `drapePattern(currentPattern())` and the two
numbers it reads were the whole of the orphan folder `try a pattern on`. A
press was in one section of the panel and its arguments in another. The entry
is labelled `band and gores`, and `re-draft for this body` keeps its row above
the button as the draft-only route.

## 6. Code that no longer fits, named rather than changed (rule 10)

- **`seconds to sew the seams` (`params.stitchSeconds`) is read by nothing in
  the viewer.** `grep -rn stitchSeconds app/` returns its declaration
  (`main.js:173`), its row (`main.js:2948`) and three lines in
  `app/js/assemble.js` — which is the **headless** path, and takes its own
  default of `2.0` rather than reading `params`. The viewer's sewing speed is
  `params.sewSpeedCmPerSec`, in the sew dialog. So this row has been inert in
  the page since the sew dialog took the sewing numbers.
  [sew-dialog-spec.md](sew-dialog-spec.md) §5 named it as *"a seventh sewing
  number"* belonging to `K`'s run; that reading is **wrong, and corrected
  here** — `startSkirt` does not read it either. A row that moves no needle is
  worse than a missing row, because it will be turned.
- **The two waistband rows are read by `finishAssembly`, which is `[X]`**, not
  by any draft. They are the weld-and-drop's arguments and they are sitting in
  a producer's folder; their home is a dialog on `3. weld what closed, and
  drop`, which does not exist. Not built here, not asked for.
- **`cut asymmetric darts into it` is a fourth route that produces a
  pattern**, after `K`, `T`/`J`'s fallback and this button: it drafts a fresh
  skirt, cuts the lopsided fixture into it and puts it on the cutting table,
  bypassing the validate press entirely. By §3's criterion it does not move —
  the button does not read it — but it is a producer verb left in a folder
  named `loose ends`, and that is a thing to resolve, not to keep.
- **`skirtEaseCm` and `params.ease` are two different eases.** This folder's
  `waist ease cm` is the waist ring's; the `pattern` folder's `ease (cm)` is
  the offset surface the band is drafted over, and the fit dialog measures
  against *that* one (`covers: which band of the body a pattern is drafted
  over`, tree node 22). Two rows a person reads as the same number will be in
  two dialogs on the same menu once §5 happens.
- **`loadedName` is set to `skirt-${panels}panel` by the draft**, at
  `main.js:867` and in `putOnTable`, so the bar's brand cell changes when this
  button is pressed. That is correct and is noted only because the dialog now
  has no other visible effect if the draft is skipped — the press on a page
  that already holds a skirt reuses the pattern in hand and the sliders are
  *not* read. **A person who changes a slider and presses the button on an
  already-drafted skirt gets the old pattern laid out**, which is
  `currentSkirtPattern`'s `if (!fresh && loadedPattern…)` shortcut doing what
  it was built to do for `T`. Named, measured in the todo, and not changed
  here: making the button draft fresh is a behaviour change to `J` as well,
  and `J` was not in the request.

  **Measured, and it holds exactly** ([patterns-menu-todo.md](patterns-menu-todo.md)
  item 2, on the served page, 2026-11-29): pressed at the defaults, then
  `skirtPanels` set to 8 and `skirtHemCm` to 300 and pressed again — **no
  draft line at all**, and *4 pieces laid out around the body … 134 stitches*
  a second time. The four-panel, 160 cm skirt, laid out twice. This is the
  one thing in this pair worth putting back to the user, because the window's
  whole shape is set-the-values-then-press, and `draft, sew and hang it [K]`
  is the only press that always drafts.

## 7. The documents this contradicts, corrected in the same turn (rule 10)

- `docs/17-interface.md`: the bar's entry list gains `patterns` and the dialog
  count rises; the panel's section list and row count change; line 184's
  reading of the seven folder titles; and lines 343–347, which say
  `flare and gathers` *"keeps its seven sliders"* — it keeps four rows and a
  new name.
- `docs/12-flare.md`: wherever it says where the flared skirt's controls are.
- `docs/04-software.md`: the key list, if it names the panel for these.
- `todos/sew-dialog-spec.md` §5's `stitchSeconds` bullet: marked as corrected
  by §6 above, not rewritten — it is the record of what was decided then.
- `todos/19-todo.md`'s migration item: the section count.
- The tree: node **14** (`The menubar and its floating dialogs` — the bar
  entries, the dialog count, the panel's remaining sections), node **23**
  (`The actions menu` — unchanged in substance, but it must stop being the
  only place the flared skirt's sliders are said to live), node **6**
  (`Circle-skirt workflow` — the folder that holds `K`'s arguments), node
  **22** (`covers` — its pointer to *"the `flare and gathers` folder"*), and a
  new node for the patterns menu.

## 8. Acceptance

**Items 1, 2 and 3 of [patterns-menu-todo.md](patterns-menu-todo.md) are done
(2026-11-29):** the menu, the dialog, its three sections, the button, the four
rows left behind under a new name, the stale-pattern measurement §6 predicted,
and the documents and the tree. Item 4, the gate and the commit, is what is
left.

- The `patterns` entry, its one submenu, the dialog's three sections and the
  button **driven on the served page** with
  `python3 tools/viewshot.py out.png --url http://127.0.0.1:8777` after a
  rebuild (rule 12) — not on the repository's `app/`. This is wiring, and
  wiring is the thing rule 9 says cannot be read off the source.
- The press is measured, not asserted: the console line the draft prints
  (`N panels, waist ring … cm, hem … cm (flare …x, gather …x)`) and the one
  the lay-out prints (`N pieces laid out around the body, all selected. …
  stitches waiting on … seams`), both read back off the served page.
- The panel's row count re-measured the same way, as every move in this
  migration has been.
- `node test/run.mjs` before the commit (rule 6), on `master` (rule 14).
