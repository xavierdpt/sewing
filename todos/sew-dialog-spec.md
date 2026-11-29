# The sewing parameters move into the sew action — SPEC

Paired with [sew-dialog-todo.md](sew-dialog-todo.md), which is its queue
(rule 11). This document holds the requirement and the resolved questions; the
todo holds the work they imply.

## 0. The premise

**From the user, 2026-11-29:** *"Currently, the sewing parameters are always
visible on the right. The goal is to move them to the sew action. When the menu
is clicked, the modal box must appear with the sewing parameters, and a button
to start/stop the sewing."*

The six numbers the sewing pass reads were the `sew` subfolder of `sewing by
hand -- select, move, sew`, in the single lil-gui panel down the right edge —
on screen whether anything was being sewn or not, and nowhere near the key
that sews. `W` and `X` had left that folder for the actions menu on 2026-11-28
([action-menus-spec.md](action-menus-spec.md) §2), which is what left the
numbers standing under a heading named after an action on another menu: that
spec §5 named it as code that no longer fits, and this pair is the answer to
it.

**"Modal box" is the user's word for a dialog, and a `Dialog` is not modal** —
it does not block the page behind it, which is the whole reason these exist
(`docs/17-interface.md`; the same reading was taken in
[fit-dialog-spec.md](fit-dialog-spec.md)). The garment has to stay watchable
while the seams close, so nothing here is made modal.

## 1. The entry stops being a command

`2. sew / stop the seams [W]` keeps its place and its label on `actions ▾` —
fifth of six, between `1. lay the pieces out [J]` and `3. weld what closed,
and drop [X]`, because J → W → X is still the sequence. What changes is the
kind of entry: `Menu.command` → `MenuBar.dialog({ ..., menu })`, which is
`dialogGUI` in `main.js` and needed no new machinery in `dockui.js`.

So the three consequences `Menu.command` was written for come back the other
way round, and that is correct rather than a regression: the `actions` bar
entry **does** light while this dialog is open, and the entry **does** carry
the dot that means *this window is on screen*. A dialog is a thing on screen,
and the bar's job is to say what is.

## 2. What is in the dialog

Seven rows: the button, then the six numbers in the order the folder had them.

| row | what it is |
|---|---|
| `Start` / `Stop` | `toggleSewing` — the one button, both directions |
| `sewing speed, cm/s` | `params.sewSpeedCmPerSec`, live onto `sim.opts` |
| `thread strength, gram-force` | `params.maxTensionGf`, live onto `sim` |
| `stitch slacker than cloth, x` | `params.stitchSoftness`, live onto `sim.alphaStitch` |
| `count a seam closed within, cm` | `params.weldTolCm` |
| `force open seams shut (the old way)` | `params.forceSeamsShut` |
| `colour the stitches by` | `params.stitchColour` |

**The button is first**, not last: the entry was an action before this dialog
existed, so opening the window puts the action under the pointer rather than
under six sliders.

**One button, named `Start` and `Stop`.** The user, 2026-11-29, on reading the
first version: *"I ask for the button to be named Start / Stop, I don't
understand why I see 'sew the seams' / 'stop where it is' instead."* It had
been given the menu entry's own wording, which is the sentence the person just
read on the way in, repeated inside the window it opened; `Start` and `Stop`
are what the request said and what a transport control is called. The key is
not bracketed into it, because the entry that opens the window already carries
`[W]`.

`toggleSewing` is already a toggle, so a start button and a stop button would
be two rows for one function. The label cannot be fixed, because a pass ends
without anyone pressing anything — the stall detector stops it when the seams stop getting
closer, and `pauseSewing` runs from `X` as well — so a button reading *stop*
over a garment that is no longer sewing is a lie about what the next press
does. `syncSewButton` reads `assembling.phase`, writes `Stop` while a pass runs and
`Start` otherwise, and is called from `updateHUD`, beside `MenuBar.setBrand`, for the reason that comment gives:
everything that changes what is in hand calls `updateHUD`, so the label
cannot disagree with the garment. It compares before it writes, so a HUD paint
that changes nothing touches no DOM.

**The key is unchanged.** `w` still dispatches `toggleSewing` from the keydown
handler, with the dialog open or shut, and the label still follows — measured
both ways (todo item 2).

## 3. What stays in the panel

`sewing by hand -- select, move, sew` keeps `select` and `move the
selection`: choosing the pieces and placing them is the arranging W needs done
first, and the user asked for the sewing parameters, not for the section.
The folder is now **named after the one thing it no longer does**, which is
the same reading [action-menus-spec.md](action-menus-spec.md) §5 took of `try
a pattern on` and is recorded here in §5 rather than acted on.

> **Superseded the same day**, 2026-11-29: the user asked for these two
> subfolders to move into a window that `1. lay the pieces out [J]` opens,
> which empties the folder and ends the section
> ([arrange-dialog-spec.md](arrange-dialog-spec.md)). Left as written, because
> it is the record of what was decided here.

## 4. The documents this contradicts, corrected in the same turn (rule 10)

- `docs/17-interface.md`: the `actions ▾` row of the bar table had six
  commands and now has five and a dialog; the ten-command count falls to nine
  and the eleven dialogs rise to twelve; the panel reads **70 rows**, not 76.
- `docs/15-manual-sewing.md` §4 and §6 point at the `sewing speed, cm/s`
  slider as part of the manual-sewing panel; it says where it is now.
- `todos/action-menus-spec.md` §1's table row for `2. sew / stop the seams
  [W]` says `toggleSewing` as a command, and its §5 named this folder as code
  that no longer fits: the row is marked as superseded by this pair rather
  than rewritten, since that spec is the record of what was decided then.
- The tree: node **14** (`A menu of commands`, the migration figures), node
  **23** (`The actions menu`), node **6** (`Circle-skirt workflow`, which
  lists the keys and the folders that lost their buttons).

## 5. Code that no longer fits, named rather than changed (rule 10)

- **`sewing by hand -- select, move, sew` is a folder named after an action on
  another menu**, now that both the step buttons and the numbers have left it.
  The honest shapes are a rename to what it does (`select and place the
  pieces`) or two dialogs on the bar; both are the panel migration's work,
  which [19-todo.md](19-todo.md) owns, and neither was asked for.
  **Answered 2026-11-29**, and by neither shape: both subfolders moved into
  one window opened by the action that makes them useful, and the folder is
  gone ([arrange-dialog-spec.md](arrange-dialog-spec.md)).
- **`params.stitchColour` and `params.weldTolCm` are read outside the
  sewing.** `weldTolCm` is what `finishAssembly` welds within and what the
  seam report calls closed, and `stitchColour` colours the stitch lines
  whenever they are drawn. Putting them behind an action's window is where the
  user asked for them; it is worth knowing that two of the six outlive the
  pass.
- **`fSkirt`'s `seconds to sew the seams` (`params.stitchSeconds`) is a
  seventh sewing number, and it stayed in `flare and gathers`.** It belongs to
  `K`'s one-press run rather than to a hand pass, which is why it was not
  moved; it is named because *sewing parameters* read literally would have
  included it.

  **That last reading is wrong, and is corrected by
  [patterns-menu-spec.md](patterns-menu-spec.md) §6:** `startSkirt` does not
  read it either. `grep -rn stitchSeconds app/` returns its declaration, its
  row, and three lines of `assemble.js` — the **headless** path, which takes
  its own default of `2.0` and never reads `params`. The row has been inert in
  the page since this dialog took `sewSpeedCmPerSec`. Left here as the record
  of what was decided then; the row is now in the panel's `loose ends`.

## 6. Acceptance

Items 1 and 2 of [sew-dialog-todo.md](sew-dialog-todo.md) are done
(2026-11-29): the dialog, the button, the panel rows removed, and the whole
thing driven on the served page.

- Driven on the **served page** with
  `python3 tools/viewshot.py out.png --url http://127.0.0.1:8777` after a
  rebuild (rule 12), not on `app/` alone — this is wiring, and wiring is what
  rule 9 is about.
- The entry picked by a real click, the button pressed by a real click, and
  the `w` key dispatched as a real `keydown`: a pass that actually starts and
  actually stops, read back from the page.
- The panel re-counted the way `docs/17-interface.md` counts it, so its
  figures are measured rather than inferred from the diff.
- `node test/run.mjs` green before the commit (rule 6).
- The documents of §4 and the tree corrected in the same turn (rule 10,
  rule 0).
