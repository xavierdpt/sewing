# select and move the pieces move into the lay-out action — SPEC

Paired with [arrange-dialog-todo.md](arrange-dialog-todo.md), which is its
queue (rule 11). This document holds the requirement and the resolved
questions; the todo holds the work they imply.

## 0. The premise

**From the user, 2026-11-29:** *"we want to move the select and move the
selection controls into a modal dialog that appears when running the 'lay the
pieces out' action."*

`select` (6 rows) and `move the selection` (21 rows) were the two subfolders
left in `sewing by hand -- select, move, sew`, the panel's tallest section.
Everything else that folder held has already left: `W` and `X` for the actions
menu on 2026-11-28 ([action-menus-spec.md](action-menus-spec.md) §2), and the
`sew` subfolder's six numbers for the sew dialog on 2026-11-29
([sew-dialog-spec.md](sew-dialog-spec.md)). That spec's §3 kept these two
deliberately — *"the user asked for the sewing parameters, not for the
section"* — and its §5 named the result as code that no longer fits: a folder
named after an action on another menu. **This pair is the answer to that
reading**, and it empties the folder, so the section goes.

These 27 rows are also the clearest case of the panel's own complaint: they
stand on screen all day, and they do **nothing at all** until `1. lay the
pieces out [J]` has put pieces on the body — `canArrange()` (`main.js`) is the
guard every one of them is behind.

**"Modal dialog" is the user's word for a dialog, and a `Dialog` is not
modal** — it does not block the page behind it, which is the whole reason
these exist (`docs/17-interface.md`; the same reading was taken in
[fit-dialog-spec.md](fit-dialog-spec.md) and
[sew-dialog-spec.md](sew-dialog-spec.md)). Arranging is done *by looking at
the garment*, so nothing here is made modal. What the user asked for instead —
a window that cannot be got rid of while it matters — is §2.

## 1. The entry stays a command, and opens the window as part of running

Asked whether `1. lay the pieces out [J]` should keep laying the pieces out or
become a window-opener with a button in it the way `2.` did, the user,
2026-11-29: *"Do the action and open the window as part of running"*.

So this is **not** the sew dialog's shape, and the asymmetry is the point:
`2.`'s entry was an action whose numbers had to be read before it was pressed,
and a dialog could hold both. `1.` takes no arguments — it lays whatever
pattern is in hand onto the body — and its window holds what is done
*afterwards*. Putting a `Lay out` button inside would be a window you open in
order to press the thing you already picked.

- `actionsMenu.command({ label: '1. lay the pieces out [J]', run: startAssembly })`
  is unchanged. The `actions` menu keeps five commands and one dialog.
- `startAssembly` opens the window at the end of its run, where it already
  calls `refreshGUI()` and `updateHUD()`.
- **The key is the same action.** `J` runs `startAssembly`, so `J` opens the
  window too — there is one path, not two (rule 9: the wiring is the feature).
- Nothing on the bar opens it. There is no entry, which needs
  `MenuBar.dialog({ entry: false })` in `dockui.js`, because §2 means it
  cannot be lost while it is useful, and when it is not useful every row in it
  is inert. The way back is to run the action again.

## 2. It cannot be closed while there are pieces to move, but it can be collapsed

The user, 2026-11-29: *"The window cannot be closed while there are pieces that
can be moved or selected, but can be collapsed"*.

**The predicate is already in the code and is already the right one.**
`canArrange() = !!assembling && assembling.phase !== 'falling'` guards
`nudgeSelection`, `selectionAction`, the drag gestures and the click-select,
so "there are pieces that can be moved or selected" is not a new reading of
the garment's state: it is the one the controls themselves use. A second
definition here would be a second thing to keep in step.

- `Dialog.setPinned(v)` in `dockui.js`: while pinned, `close()` returns
  without closing and the `×` is gone from the title bar — not merely disabled,
  since a dead button is a thing to try twice.
- `setCollapsed` is untouched, and the fold button stays. Collapsed to its
  title bar is how the garment gets the screen back, and the position is
  remembered as it always was.
- Pinned is **derived, never stored**: `syncArrangeDialog()` reads
  `canArrange()` and is called from `updateHUD`, beside `syncSewButton` and
  `MenuBar.setBrand`, for the reason the comment there already gives —
  everything that changes what is in hand paints the HUD. So `X` (which sets
  the phase to `falling`) and `clearDrop` (which sets `assembling` to null)
  release it without either of them knowing this dialog exists.
- After `X`, the window is closable and **is not closed for you**: the garment
  is falling, the rows are inert, and shutting a window the person may be
  about to need again is a decision that belongs to them.

## 3. The buttons are laid out in a grid

The user, 2026-11-29: *"Layout the 'move the selection' button in a grid so
that they take less vertical space, and same for the select buttons."*

27 controls in single file is 27 × 49 px of `--widget-height` and padding —
taller than the viewport, which is the fault that started this migration, now
inside one window. Both folders get a **grid** — two columns at first, six
from item 7, which is the same grid with the ± pairs' names taken off their
buttons and given a column of their own:

- `.btn-grid` on a folder's `domElement`, and the CSS lives with the rest of
  the dialog CSS in `app/index.html`, not in `main.js`: `dockui.js` is DOM
  only and lil-gui's structure (`.controller.function > .widget > button`,
  with the `.name` div moved *inside* the button) is what is being styled.
- **A function controller takes one cell; anything else takes the row.**
  `step, cm` and `step, degrees` are sliders with a number field, and half a
  dialog is not enough for one — `grid-column: 1 / -1` for every
  `.controller` that is not `.function`.
- A button's label **wraps** rather than being clipped: `white-space: normal`
  and a height that grows, since `grow: add whatever shares a seam [G]` does
  not fit half of 430 px on one line. The grid's rows are sized by their
  tallest cell, so a two-line label costs two lines once, not twice.
- **A ± pair is a name and two sign buttons**, and the grid is **six
  columns**, not two: `label | − | + | label | − | +`, two pairs to a row.
  The user, 2026-11-29: *"so two text labels per row, one "-" button, and one
  "+" button per label"*. The first version of this bullet put the pairs in
  creation order in the two-column grid, `−` left and `+` right, which printed
  each of the six names **twice** and spent six rows on them; this one prints
  each once and spends three. The name is a `.btn-label` div rather than a
  controller, because lil-gui has no controller for text — its labels live
  inside their widget. `arrange-dialog-todo.md` item 7.
- **What a transform means is a tooltip, not a parenthetical in its name.**
  `spin`, `tilt` and `swing`, with `in its own surface`, `lean the top out`
  and `like a door on its hinge` on hover; `flip` and `lay flat` likewise.
  The user, 2026-11-29: *"what you put in parentheseses should be tooltips"*.
  `arrange.TRANSFORMS` carries the words as `hint` beside `label`, which is
  the name `dockui.js` already uses for a tooltip. Parentheticals elsewhere on
  the page — `fit (static, no physics)`, `draw the body inset by, cm (cloth
  half-thickness)`, the tool radio — are **named, not changed** (rule 10, and
  §6 below). `arrange-dialog-todo.md` item 7.

## 4. What is left behind

`sewing by hand -- select, move, sew` is **removed**: this empties it, and an
empty folder is not a section. That is one of the two orphaned folders
[19-todo.md](19-todo.md)'s migration item lists, and the `sewing by hand` half
of [action-menus-spec.md](action-menus-spec.md) §5 and
[sew-dialog-spec.md](sew-dialog-spec.md) §5 — answered, not restated. The
panel loses the folder, its two subfolder headings and all 27 rows.

**Two of the 27 did not survive the day**, both because a person read a row
and asked what it did — which is the case for the window rather than against
it. `grow: add whatever shares a seam [G]` lost its button once what one press
actually selects had been measured; the `G` key still does it, and the defect
is named in [arrange-dialog-todo.md](arrange-dialog-todo.md) item 5 rather
than fixed. And: `where are they? (numbers)` moved
across with the rest, the user asked what it did, and it turned out to be an
eleventh console-only readout that the 2026-11-27 pass had missed — removed at
their instruction, the measurement kept as `__placements()`
([console-readouts-todo.md](console-readouts-todo.md) item 5). Every count in
this pair is left as it was measured: 27 rows, `select` 6. The window reads 26
and `select` 5 from 2026-11-29 onwards.

`seam report: tension and gaps` is read by
[console-readouts-spec.md](console-readouts-spec.md) as belonging to this
section (its table, line 2936). It is **not** one of the two subfolders and is
not moved by this pair; where it ends up is that pair's question.

## 5. The documents this contradicts, corrected in the same turn (rule 10)

- `docs/17-interface.md`: the panel's section list and its row count; the
  dialog count rises to thirteen; the parenthesis in *"Migrating the rest"*
  that says `sewing by hand` is still a section with `select` and `move the
  selection` in it; and a 2026-11-29 paragraph for this dialog beside the sew
  one's.
- `docs/15-manual-sewing.md`: wherever it says where the selection and the
  transform buttons are.
- `docs/04-software.md`: the key list, if it names the panel for these.
- `todos/sew-dialog-spec.md` §3 and §5, `todos/action-menus-spec.md` §5,
  `todos/19-todo.md`'s migration item: each marked as answered by this pair
  rather than rewritten, since they are the record of what was decided then.
- The tree: node **14** (the migration figures and the dialog count), node
  **23** (`The actions menu`, whose `1.` entry now opens a window as well as
  acting), node **6** (`Circle-skirt workflow`, which lists the folders), and
  a new child of 23 for this dialog beside node **31**.

## 6. Code that no longer fits, named rather than changed (rule 10)

- **`params.stepCm` and `params.stepDeg` are read by the keyboard too**, not
  only by these buttons: the arrow keys step by them. They move into the
  window because they are the step the *move* takes, but a person who only
  ever uses the keys now sets them in a window opened by an action. Named
  because it is the same shape as `weldTolCm` outliving the sewing pass
  ([sew-dialog-spec.md](sew-dialog-spec.md) §5).
- **`tool: 'select'` (`params`, `main.js` line 242) is a third selection
  surface**, after the buttons and the gestures, and it is not in either
  folder. **It is not `view`'s pointer-tool radio, as this bullet said until
  2026-11-29** — it was `the cutting table -- edit the pieces`'s tool
  dropdown, declared under that section's own comment, and it is the cutting
  table's toolbar now
  ([cutting-table-dialog-spec.md](cutting-table-dialog-spec.md) §6). A wrong
  location in a spec is read as a location. Not moved by this pair, not asked
  for.
- **Parenthetical labels are a page-wide habit, not a local one.** `fit
  (static, no physics)` on the bar, `draw the body inset by, cm (cloth
  half-thickness)` in the panel and the tool radio's `select -- drag to orbit`
  family all put the explanation in the name. Item 7 fixed the five in this
  window and the user scoped it there; the rest are named here, and each is a
  label and a `title` away from the same shape.
- **`entry: false` makes a dialog that nothing on the bar lists**, which is
  the first of those, and it is only safe because §2 pins it. If a second one
  ever wants it without a pin, that is a window a person can lose.

## 7. Acceptance

Every item of [arrange-dialog-todo.md](arrange-dialog-todo.md) is done
(2026-11-29): the window, the pin, the grid, the section removed from the
panel, the whole thing driven on the served page, `node test/run.mjs` green,
and the documents and the tree corrected in the same turn.

**Items 5, 6 and 7 came after that line was written**, which is what a spec
being read again looks like: two rows removed once a person read them, and
then §3's grid re-laid as a name and two sign buttons. Item 7's own
acceptance is the same shape as the rest — the pairs read
`label | − | + | label | − | +` on the **served page**, a sign button measured
to really move the selection, the saving measured against `git archive HEAD`
served beside it, the gate green, and §3, the documents and the tree corrected
in the same turn.

- Driven on the **served page** with
  `python3 tools/viewshot.py out.png --url http://127.0.0.1:8777` after a
  rebuild (rule 12), not on `app/` alone — this is wiring, and wiring is what
  rule 9 is about.
- `1. lay the pieces out [J]` **picked by a real click** and the window read
  back: open, titled, 27 rows in two folders, and the `×` gone.
- The `j` key dispatched as a real `keydown` with the window shut: it opens
  the same window.
- A real click on the `×` while pieces are on the body: the window **stays**.
  The fold button on the same bar: it collapses. `3. weld what closed, and
  drop [X]`, then the `×`: it closes.
- The grid measured, not inferred: the two folders' `.children` reporting two
  columns, and the window's height against the 27-row column it replaces.
- The panel re-counted the way `docs/17-interface.md` counts it.
- `node test/run.mjs` green before the commit (rule 6).
- The documents of §5 and the tree corrected in the same turn (rule 10,
  rule 0).
