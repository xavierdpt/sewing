# the cutting table becomes a toolbar and a per-tool dialog — SPEC

Paired with [cutting-table-dialog-todo.md](cutting-table-dialog-todo.md),
which is its queue (rule 11). This document holds the requirements and the
resolved questions; the todo holds the work they imply.

## 0. The premise

**From the user, 2026-11-29:** *"'the cutting table' menus must appear only
after 'put the pieces on the table', in a floating collapsible dialog, like
'fit' or 'files'. But the tools must appear in a toolbar, and the other
settings must only appear when they are relevant to the selected tools."*

`the cutting table -- edit the pieces` is one of the six sections left in the
single lil-gui panel, **13 rows**, and the last one
[19-todo.md](19-todo.md)'s migration item names as *"the one left that wants
to be open beside the garment at once, which is the case the dialogs were
built for"*. Its opening already left for the `actions` menu on 2026-11-28 as
`put the pieces on the table [T]`
([action-menus-spec.md](action-menus-spec.md)); *"only the opening moved to
the menu"*, and this pair is the rest of it.

Every one of the 13 rows is inert until there is a table: `table` is null
before the first `T` and `table.visible` is false after it is cleared, and
each row begins `if (table)` or `if (!table) return`. They are the arranging
window's case exactly — controls that stand on screen all day and do nothing
until an action has put something on the screen to work on
([arrange-dialog-spec.md](arrange-dialog-spec.md) §0).

**This pair is not one window.** The user's three sentences name three
surfaces, and they are not interchangeable: the **tools** go in a toolbar, the
**tool's own setting** goes in a dialog that follows the selection, and the
controls belonging to **no** tool go behind a dropdown in the toolbar. What
decides which is not what the code is — all 13 are lil-gui controllers today —
but what each one is *for*, which is the same criterion the actions menu was
drawn on (`The menubar and its floating dialogs`, node 14).

## 1. The predicate is `table && table.visible`, and it is already in the code

The user, 2026-11-29: *"After I choose 'put the pieces on the table', I see
the pieces on the table, and I expect to see the 'cutting table' related menus
appear in that context. When I leave the cutting table, I expect to see the
menus related to the 'cutting table' disappear."*

`table.visible` is `this.group.visible` (`app/js/table.js:130`), and
`updateHUD` already reads `if (table && table.visible)` to decide whether the
HUD shows the table's report (`main.js:2233`). So "in that context" needs no
new reading of the program's state:

- `openTable()` (`T`) calls `table.show(...)`, which sets it true.
- `clear the table` calls `table.hide()`, which sets it false.
- **`J` leaves the table too**, and this is the half that would have been
  missed by reasoning from the button labels: `startAssembly` calls
  `table.hide()` before it lays the pieces out (`main.js:900`). Lifting the
  pieces onto the body *is* leaving the cutting table.

So one `syncTableUI()` ([todo item 1](cutting-table-dialog-todo.md)), called
from `updateHUD` beside `syncSewButton` and `syncArrangeDialog`, for the reason the comment there already gives:
everything that changes what is in hand paints the HUD. Nothing that hides the
table has to know the toolbar exists.

## 2. The toolbar lives under the menubar — [done, item 1](cutting-table-dialog-todo.md)

The user, 2026-11-29: *"Toolbars live under the menu bar, I'm surprised that
you ask."*

- A `Toolbar` in `dockui.js`, beside `MenuBar` and `Dialog`: DOM only, no
  three.js and no lil-gui, which is what that module is (`docs/17-interface.md`).
- A strip the width of the window at `top: var(--bar-h)`, and **`--toolbar-h`
  is a variable, 0 when no toolbar is up.** The HUD (`#hud`) and the panel
  (`.lil-gui.autoPlace`) both start at `--bar-h` today; both start at
  `calc(var(--bar-h) + var(--toolbar-h))` instead, so the toolbar **shifts
  them rather than overlaying them**. One variable, set in one place, is why
  this is not three sites to keep in step.
- It is shown and hidden by §1's predicate. It does not collapse and does not
  move: a toolbar is not a dialog, and nothing about it is remembered.

### The eight tools, as buttons

Generated from `IMPLEMENTED` and `PLANNED` in `patternedit.js`, as the
dropdown was, so **a planned tool still appears in the toolbar before it
works** — the discipline `docs/14-editing.md` §4 records, and rule 9's own
lesson: a tool nobody can find is a tool nobody can ask for. `PLANNED` is
empty today and the five lines that read it stay.

**The button carries the tool's name; the gesture is its tooltip.** `select`,
`dart`, `spread`, `turn`, `move`, `mirror`, `cut in two`, `join` — with *drag
to orbit*, *drag from the apex outwards* and the rest on hover. The dropdown
read `select -- drag to orbit` as the *name* of the option, which is the
page-wide habit [arrange-dialog-spec.md](arrange-dialog-spec.md) §6 named and
left: *"the tool radio's `select -- drag to orbit` family all put the
explanation in the name"*. **This pair is where that one lands**, because a
toolbar button has no room for the sentence anyway. `TOOL_GESTURE` keeps the
words; they move from the option's key to the button's `title`.

The selected tool is **lit**, the way a menubar entry is lit while its dialog
is open (`.menubar-item.on`), and pressing a button sets `params.tool` and
`table.tool` through the one path the dropdown's `onChange` used, so
`sayPlanned` and `updateHUD` still run.

**No keys.** The user, 2026-11-29: *"No tool key."* No tool has one today, and
`U`, `T`, `J`, `W`, `X` are unaffected.

## 3. The settings dialog follows the tool, and says when there is nothing — [done, item 3](cutting-table-dialog-todo.md)

Four of the eight tools have a parameter, and four have none:

| tool | its setting |
|---|---|
| `dart` | `dart intake, degrees` |
| `spread` | `spread, degrees` |
| `mirror` | `what mirror does` (*cut 2, one reversed* / *open out on the fold* / *flip this piece over*) |
| `join` | `join: refuse past, cm` |
| `select`, `turn`, `move`, `cut in two` | none |

One dialog, not four, whose **title and body are rebuilt when the tool
changes**. `fillDialogGUI` already exists for exactly this gesture — it is how
the measurement form is destroyed and rebuilt on a unit change, and it
reassigns `dlg.gui`, which is what `refreshGUI` iterates (`main.js:2418`). So
the dialog is one `Dialog` with a remembered position, and picking `dart` after
`mirror` does not move the window.

**A tool with no parameter says so.** The user, 2026-11-29: *"The settings
dialog must say the tool has no parameter."* So the window does not vanish and
does not stand empty: it reads `move has no parameter`. That is a plain div and
not a controller, because **lil-gui has no controller for text** — the same
fact that made `.btn-label` a div in the arranging window
([arrange-dialog-spec.md](arrange-dialog-spec.md) §3).

**Collapsible, not closable.** The user, 2026-11-29: *"The settings dialog
must be collapsible but not closeable."* Which is `Dialog.setPinned`, built for
the arranging window and unchanged here:

- `entry: false` — nothing on the bar lists it. That is only safe where the
  dialog is pinned, because an unlisted window that can be closed is one a
  person cannot get back ([arrange-dialog-spec.md](arrange-dialog-spec.md) §2),
  and here it is pinned for exactly as long as it exists.
- Pinned is **derived, never stored**: `syncTableUI()` reads §1's predicate.
  The `×` is removed rather than disabled, and the fold button is untouched —
  collapsing to the title bar is how the garment gets the screen back.
- The window is **closed** when the table goes, since §1 says it disappears;
  the pin is dropped first, or `close()` would refuse.

## 4. The eight controls that belong to no tool, and the three that are numbers — [done, item 2](cutting-table-dialog-todo.md)

The user, 2026-11-29: *"The seven controls that are parts of no tools appear
from a dropdown in the toolbar."* The count was **mine and it was wrong** —
there are **eight**, because `allowance: seams, cm` and `allowance: hem, cm`
are two rows and I had asked about them as one. The eight are also not all of
one kind, and that is what decides the shape:

| in the dropdown | what it is |
|---|---|
| `undo [U]` | a command |
| `look down at the table` | a command |
| `clear the table` | a command |
| `true the darts` | a command |
| `replay these edits onto this body` | a command |
| `allowance and grain` | **an entry that opens a dialog** |

**Five are commands and three are numbers**, and a dropdown cannot hold a
slider: `.menu-pop` holds `.menu-item` buttons, and `Menu.command` makes a
button (`dockui.js`). The three — `allowance: seams, cm`, `allowance: hem, cm`
and `grain on piece 1, degrees` — are properties of the **pattern**, not of a
tool and not of the table (`applyAllowance`'s own comment: *"The allowance is a
property of the pattern, not of the printer"*), so they go in a small dialog
of their own, listed in the dropdown. **No new machinery:** a menu that holds
commands and dialogs together is what `Menu` already is, and
`dialog({ ..., menu })` is how an entry goes inside one.

That dialog is the `fit`/`files` shape and **not** §3's: it is listed, so it
can be got back, so it closes normally and is not pinned. It too goes when the
table goes.

**`Menu` gains a host.** It appends its own button to `bar.el` today. The
dropdown is the same popup — same `.menu-pop`, same close-on-click-anywhere and
Escape, which live on `MenuBar` — hung from a button in the toolbar instead, so
`menu({ host })` is one parameter rather than a second popup to keep in step.

## 5. What is left behind — [done, item 4](cutting-table-dialog-todo.md)

`the cutting table -- edit the pieces` is **removed** from the panel: all 13
rows and the folder heading. That is the fifth of the six sections
[19-todo.md](19-todo.md)'s migration item is counting down, and the panel goes
to **five sections** — pattern, try a pattern on, flare and gathers, the
drape, view — with the row count re-measured the way `docs/17-interface.md`
counts it, on the served page.

`params.tool` stays in `params` under the `// the cutting table` comment
(`main.js:241`), because the table reads it and so does the HUD's `tool` row
through `toolDescription()`. The HUD row is a **readout, not a control**, and
is not moved by this pair.

## 6. The documents this contradicts, corrected in the same turn (rule 10) — [done, item 4](cutting-table-dialog-todo.md)

- `docs/17-interface.md`: the panel's section list and its row count, the
  dialog count, and a paragraph for this toolbar beside the arranging window's.
- `docs/14-editing.md` §4: *"The tool menu also lists the five gestures that
  are planned"* and *"the folder lists the four planned commands"* — the tool
  menu is a toolbar now and the folder is gone; and the table of tools, which
  names the fields *"beside it"*.
- `todos/19-todo.md`'s migration item: a section leaves the panel, so the
  countdown moves, and *the cutting table* stops being the one it recommends
  next.
- `todos/arrange-dialog-spec.md` §6 says *"`tool: 'select'` ... is `view`'s
  pointer-tool radio"*. **It is not** — the control is in
  `the cutting table -- edit the pieces` and `params.tool` is declared under
  that comment. A wrong location in a spec is read as a location, so it is
  corrected here rather than noted.
- The tree: node **14** (the migration figures, the dialog count, and the
  first toolbar), node **23** (`The actions menu`, whose `T` entry now opens a
  toolbar as well as a table), node **6** (`Circle-skirt workflow`, which
  lists the panel's folders), and a new node for the toolbar in the user guide.

## 7. Code that no longer fits, named rather than changed (rule 10)

- **`undo [U]` is the table's undo and nothing else's.** The key handler
  (`main.js:3657`) and this entry both call `table.undo()`, so the one global
  key that reads as general is a table command living in a table dropdown.
  Named, not changed: a general undo is a different piece of work.
- **`grain on piece 1, degrees` is wired to `panelIndex: 0`** and always was
  ([19-todo.md](19-todo.md) already names this: *"the house error in
  miniature"*). Moving it into a dialog does not make it less wired to piece
  one, and the dialog's label still says `piece 1` so that it cannot be read
  as the pattern's grain.
- **`sayPlanned` alerts, and `PLANNED` is empty.** Five lines of machinery with
  nothing to list. Kept deliberately (§2), and this is the second pair to say
  so.

## 8. Acceptance — met 2026-11-29

Every item of [cutting-table-dialog-todo.md](cutting-table-dialog-todo.md) is
done: the toolbar, the dropdown and its dialog, the window that follows the
tool, the section removed from the panel, the whole thing driven on the served
page, `node test/run.mjs` green, and the documents and the tree corrected in
the same turn. Two defects were found **by driving rather than by reading**
and are recorded in the todo: the panel that did not shift because an inline
style said `--bar-h` twice, and the `has no parameter` note that accumulated
one line per tool ever picked. A third — a dropdown that could not be closed
by pressing it again — was found while writing item 2.


- Driven on the **served page** with
  `python3 tools/viewshot.py out.png --url http://127.0.0.1:8777` after a
  rebuild (rule 12), not on `app/` alone — this is wiring, and wiring is what
  rule 9 is about.
- `put the pieces on the table [T]` **picked by a real click**, and the
  toolbar read back: eight buttons, the selected one lit, the dropdown, and
  the settings dialog open with the `×` gone.
- A real click on `dart`: the dialog's title and its one slider change. A real
  click on `move`: it reads `move has no parameter`. The dart intake then
  **measured to still reach the table** (`table.intakeDeg`), not inspected.
- A real click on `clear the table`, and again `J`: the toolbar, both dialogs
  and `--toolbar-h` all go, **both ways out**.
- The HUD and the panel measured as **shifted, not covered**, with the toolbar
  up and without it.
- The panel re-counted the way `docs/17-interface.md` counts it.
- `node test/run.mjs` green before the commit (rule 6).
- The documents of §6 and the tree corrected in the same turn (rule 10,
  rule 0).
