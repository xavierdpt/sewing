# Two menus on the bar: the actions, and import/export — SPEC

Paired with [action-menus-todo.md](action-menus-todo.md), which is its queue
(rule 11). This document holds the requirement and the resolved questions; the
todo holds the work they imply.

## 0. The premise

**From the user, 2026-11-28:** *"'try the current pattern on', then J, then W
and X are actions that change what's on screen so they should go in an action
menu. Export/import actions should go in their own menu."*

**Widened by the user, 2026-11-29:** *"'draft, sew and hang it' is also an
action so it must be moved to the action menu. Same for 'put the pieces on the
table'. And these two actions, as other actions, must be documented in the user
guide."* So two of the three items §1 had opened rather than done are now
asked for — `K` and `T` — and the criterion is confirmed to be the one §1 read
off it: a thing that changes what is on screen belongs on the menu, wherever it
was written.

So two new menubar entries, and they are a different kind of entry from every
one on the bar so far. `body ▾` and `tests ▾` group **dialogs**: windows that
hold numbers, which stay open while the garment is watched. These two group
**commands**: things that happen once, when picked. The grouping criterion the
user gave is not the code's — it is *what the thing does to the screen*: the
actions change what is on it, the exports and the import move a file
across the edge of the program.

The second half of the request is **"their own menu"**, which the answer to
§2 widens: every export and import in the program goes on it, wherever it was.

## 1. What goes on each menu

**Resolved with the user, 2026-11-28, and widened 2026-11-29.** Six actions,
in the order a garment is made, and four file operations:

| `actions ▾` | runs | key |
|---|---|---|
| `try the current pattern on` | `tryOnCurrent` | — |
| `draft, sew and hang it` | `startSkirt` | **K** |
| `put the pieces on the table` | `openTable` | **T** |
| `1. lay the pieces out` | `startAssembly` | **J** |
| `2. sew / stop the seams` | `toggleSewing` | **W** |
| `3. weld what closed, and drop` | `finishAssembly` | **X** |

**Superseded for one row, 2026-11-29:** `2. sew / stop the seams [W]` is no
longer a command. It is a dialog on this menu — the button and the six numbers
the pass reads — because the user asked for the sewing parameters to move to
the sew action ([sew-dialog-spec.md](sew-dialog-spec.md)), which is §5's
reading of `sewing by hand`'s orphaned `sew` subfolder answered. Its label and
its place in the list are unchanged; what changed is that picking it opens a
window, so the `actions` entry now lights and the entry carries a dot while it
is open.

The last two rows arrived 2026-11-29 (todo item 7). They sit between the
try-on and the numbered sequence because that is the order a garment is made
in: the two whole-garment routes first — one geometric, one the flared skirt
drafted, sewn and hung in a single press — then the table the pieces are
edited on, then the three steps that lift, sew and drop them. Their rows left
`flare and gathers` and `the cutting table`, by §2.

| `import / export ▾` | runs | key |
|---|---|---|
| `import a pattern (JSON) and try it on` | `importPatternFile` | **I** |
| `export the pattern as SVG` | `exportPattern` | **P** |
| `export the pattern as JSON` | `exportPatternJSONFile` | — |
| `export the garment as OBJ` | `exportOBJ` | **E** |

The numbering `1. 2. 3.` is kept from the folders it came from, because J → W
→ X is a real sequence and the menu is now the only place it is written down.
`try the current pattern on` is not numbered: it is the other route, the one
that puts a pattern on the body with no physics at all
(see `fit (static, no physics)`), not step zero of this one.

**`re-draft for this body` and `re-drape what is on screen now` are still not
on the actions menu.** Both change what is on screen and both fit the
criterion; `K`, which was the third of these, was asked for on 2026-11-29 and
done, and these two were not. They stay named rather than done, by rule 0's
scope clause: item 6 of the todo, now two items wide instead of three.

## 2. The duplicates are removed, not left behind

**Resolved with the user, 2026-11-28:** *"Remove the duplicates"*, and, on
what the export menu should hold, *"What matters is that the export actions
are in the menus."*

So the menu is the one place each of these is pressed. Fourteen rows come out of
the panel and the `files` dialog, measured by `grep -n` over `main.js`
before the change:

| row removed | was in |
|---|---|
| `export pattern SVG [P]`, `export pattern JSON` | `pattern` folder |
| `import pattern JSON [I]`, `try the current pattern on` | `try a pattern on` folder |
| `1. lay the pieces out [J]`, `2. sew / stop the seams [W]`, `print the pattern [P]` | `flare and gathers` folder |
| `1. lay the pieces out [J]` | `sewing by hand` folder |
| `2. sew / stop the selection [W]`, `3. weld what closed, and drop [X]` | its `sew` subfolder |
| `export OBJ [E]` | `view` folder |
| `load a pattern and try it on [I]`, `print the pattern SVG [P]`, `export the garment OBJ [E]` | `files` dialog |

Fourteen rows, over seven sections — the same four actions and four file
operations written out three to five times each, which is why the request
came: a thing that is in four places has no place.

**Two more rows came out on 2026-11-29**, with the two actions of §1: `draft,
sew and hang it [K]` out of `flare and gathers` and `put the pieces on the
table [T]` out of `the cutting table`. Each was the only button in its folder
that did a whole thing, and each was in exactly one place, so nothing was
de-duplicated here — the row moved to where the actions are. The panel went
from **78 rows to 76**, both read off the served container; the two sections
stayed, with their sliders and their tools.

**The `files` dialog keeps save and load.** Its three file-crossing rows move
to the new menu, and what is left is `name this dress form`, save/load of the
dress form and save/load of the pattern — the two things in the program that
are *work*, measured with a tape or edited piece by piece, as its own header
comment says. Saving is not exporting: a saved form is reloaded by this
program, and an exported SVG is printed and cut.

**Two folders keep their name while losing their only button.** `try a pattern
on` is left holding `gravity` and `drape iterations`, which are what the try-on
reads; `sewing by hand`'s `sew` subfolder is left holding six numbers the sewing
reads. A section named for an action it no longer performs is a label worth
watching, and §5 records the reading taken of it. **The `sew` subfolder went on
2026-11-29**, six rows and all, into the dialog its menu entry now opens
([sew-dialog-spec.md](sew-dialog-spec.md)); `try a pattern on` still stands.

## 3. A menu entry that is not a dialog

`MenuBar.menu` builds entries by `MenuBar.dialog({ ..., menu })`, and
`Menu._addItem` takes a `Dialog`. There is no way to put a command on a menu,
so one is added: **`Menu.command({ label, hint, run, key })`**, in
`app/js/dockui.js`.

**Resolved with the user, 2026-11-28:** *"Fire the action directly"*, over
wrapping each action in a one-button dialog. So picking the entry runs the
action and closes the menu, with no window in between and two clicks saved.

What it must not break, all three being properties the existing menu has:

- the menu still closes on the next click anywhere, on `Escape`, and on
  choosing something — a command entry closes it the same way a dialog entry
  does;
- `Menu._sync` lights the bar entry while **any dialog under it is open**. A
  command has no open state, so it is not counted: a menu of commands alone
  is never lit, which is correct, because nothing of it is on screen.
- the dot (`.menu-item.on`) says *this dialog is already open*. A command
  never carries one.

The key goes in the label in brackets, as the panel's buttons wrote it
(`[J]`), because that is where a person reads it and because the help strip at
the bottom of the page is not always visible.

## 4. The help strip is corrected in the same turn

`app/index.html` advertises `T try on`; `t` is bound to `openTable()`. That is
[19-todo.md](19-todo.md)'s open item *"The help strip is wrong about a key
someone presses"* and [17-interface.md](../docs/17-interface.md)'s first
*"label that is still wrong"*, and it is in scope here for two reasons: this
work is about where the actions are pressed, and the strip is where the keys
are promised. **X is absent from the strip** as well, which is the same fault
in the other direction — a key that does something and says nothing.

Every key the strip names is dispatched as a real `keydown` and checked
against what it does, not against what the handler reads like (rule 9).
That open item is marked done against this pair, not renumbered.

## 5. Code that no longer fits, named rather than changed (rule 10)

- **`try a pattern on` is now a folder of two sliders named after a button on
  another menu.** Its two numbers, `gravity` and `drapeIters`, belong with the
  try-on; the honest shapes are a `try on` dialog holding both the command and
  its two numbers, or those two numbers moving into `fit`. Not done: the
  user asked for the action to be on the actions menu, and moving the section
  is [19-todo.md](19-todo.md)'s migration item, which still owns this folder.

  **Answered 2026-11-29, by the first of those two shapes**
  ([pattern-dialog-spec.md](pattern-dialog-spec.md) §2): both numbers are the
  `trying it on` section of `band and gores`, the dialog on the `patterns`
  menu that holds the band drafter, and its last button is `tryOnCurrent`
  itself. The folder stopped existing. **That closes this section** — all four
  folders named here for carrying an action's name have been resolved, the
  other three on the same day: `sewing by hand`, `the cutting table` and
  `flare and gathers`.
- **`params.gravity` is read by two sections at two scales** — `fit`'s `fall
  (cm/iter)` at 0–0.2 and `try a pattern on`'s `gravity` at 0–0.03 — already
  recorded in [fit-dialog-todo.md](fit-dialog-todo.md) item 3. Removing the
  try-on button does not touch it.
- **`sewing by hand`'s `sew` subfolder was six numbers under a heading named
  after the key that had left it.** Answered on 2026-11-29, not by this pair:
  the user asked for the sewing parameters to move into the sew action, and
  they are the dialog that entry now opens
  ([sew-dialog-spec.md](sew-dialog-spec.md)). What that spec names in turn is
  the section itself, which keeps a name for an action it no longer performs —
  **answered later the same day**, when `select` and `move the selection` left
  for the window `1. lay the pieces out [J]` opens and the section stopped
  existing ([arrange-dialog-spec.md](arrange-dialog-spec.md)).
- **`exportPattern` is three labels for one function**: `export pattern SVG`,
  `print the pattern` and `print the pattern SVG` all called it. One label
  survives, which is the point of this work; the variance is noted because it
  is how three places came to disagree about what the button was called.

## 6. Acceptance

Items 1, 2 and 3 of [action-menus-todo.md](action-menus-todo.md) are done
(2026-11-28): `Menu.command`, the two menus with the fourteen rows removed,
and the whole thing driven on the served page — eight entries picked by a real
click, every key dispatched. Item 5 carried the documents and the tree. Item 7
added `K` and `T` (2026-11-29), to the same standard: both picked by a real
click on the served page, both panel rows gone, and the user guide given them,
which the user asked for in the same breath as the move.


- Driven on the **served page** with
  `python3 tools/viewshot.py out.png --url http://127.0.0.1:8777` after a
  rebuild (rule 12), not on `app/` alone — the menus are wiring, and wiring is
  the thing rule 9 is about.
- Each of the eight entries picked through a real click, and what it did read
  back from the page: not that the handler exists, that pressing it acts.
- The panel's section list re-counted the same way
  [17-interface.md](../docs/17-interface.md) counts it, so the document's
  figures are measured rather than inferred from this diff.
- `node test/run.mjs` green before the commit (rule 6).
- `17-interface.md`, `04-software.md` and the tree corrected in the same turn
  (rule 10, rule 0), and the user guide under tree node **20** given the two
  menus — the user asked for the guide to be updated *"by updating the
  existing content and adding what's missing"*, so node **22**'s sentence
  placing `try the current pattern on` *in `try a pattern on`* is corrected as
  part of this, not left for the next reader.
