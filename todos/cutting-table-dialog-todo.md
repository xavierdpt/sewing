# the cutting table becomes a toolbar and a per-tool dialog — TODO

The queue for [cutting-table-dialog-spec.md](cutting-table-dialog-spec.md).
Newest on top; an item is marked done, never deleted, and the spec references
it back (rule 11).

- [x] **4. The section leaves the panel, and the documents and the tree are
      corrected. DONE 2026-11-29.** [cutting-table-dialog-spec.md](cutting-table-dialog-spec.md) §5 and §6.

      `the cutting table -- edit the pieces` is removed from `gui` — the tool
      dropdown is its last row, and the toolbar has been driven beside it.
      The panel re-counted on the served page the way `docs/17-interface.md`
      counts it, `node test/run.mjs` green before the commit (rule 6), and
      `17-interface.md`, `14-editing.md` §4, `19-todo.md`'s migration item,
      `arrange-dialog-spec.md` §6's wrong location and the tree all corrected
      in the same turn.

      **Measured on the served page after a rebuild** (rule 12), counted the
      way `docs/17-interface.md` counts it
      (`.lil-gui.autoPlace > .children > .lil-gui > .title`): the panel reads
      **five sections** — `pattern · try a pattern on · flare and gathers --
      pattern pieces assembled · the drape -- how the cloth falls · view` —
      and **30 rows**, against six and 43 before. Thirteen rows out, thirteen
      rows gone. The menubar is untouched at seven entries: the toolbar is
      not an entry, which is the point of it.

      `node test/run.mjs` **green** before the commit, `ALL CHECKS PASSED`,
      exit 0 (rule 6).

      **Corrected in the same turn** (rule 10): `docs/17-interface.md` (the
      counts, the `§5 still standing` clause that this answers, and a new
      section *The first toolbar*), `docs/14-editing.md` §4 (the tools are a
      toolbar, the dropdown holds the rest, `PLANNED` is empty),
      `docs/04-software.md` (`dockui.js`'s line, and `U` leaving the panel),
      `todos/19-todo.md`'s migration item (six sections → five, and its
      recommendation spent), and `todos/arrange-dialog-spec.md` §6, which
      placed `params.tool` in `view` — it was never there.

      **The tree** (rule 0): node **36**
      `Triangulated Garment System > User guide > The actions menu: the six
      things that change the screen > The cutting table's toolbar: what T
      raises`, created; nodes **6**, **14** and **23** edited, and five links
      added. `kt_check` reports no problems. Node 14 had to be trimmed to fit
      its 8192 characters for the second time in two days — it is at capacity
      and the next pair that touches it should split it, which is a change to
      the tree's shape and so is proposed, not performed.

- [x] **3. The settings dialog that follows the tool, pinned and
      collapsible. DONE 2026-11-29.** [cutting-table-dialog-spec.md](cutting-table-dialog-spec.md) §3.

      One `Dialog` with `entry: false`, rebuilt through `fillDialogGUI` when
      the tool changes: `dart intake, degrees` for `dart`, `spread, degrees`
      for `spread`, `what mirror does` for `mirror`, `join: refuse past, cm`
      for `join`, and `<tool> has no parameter` — a plain div, since lil-gui
      has no controller for text — for the other four. `setPinned` while the
      table is up, so it collapses and does not close; closed when the table
      goes, the pin dropped first.

      **What the driving caught, and reading would not have.** The window
      read `select has no parameter` **and** `move has no parameter` **and**
      every other tool ever picked, one line each: `fillDialogGUI` destroys
      the lil-gui it replaces and *nothing else*, so a note appended beside it
      survived the rebuild. Four tools deep on the served page is where that
      showed. The notes are removed by hand before each fill.

      **`globalThis.__table()` was added** for this item's acceptance: the
      table's own `tool`, `intakeDeg`, `spreadDeg`, `mirrorMode`,
      `joinToleranceCm` and `visible`. A control that moves `params` and not
      `table` looks right in the window and does the old thing on the cloth,
      and from outside the module there was no way to see which had happened
      (rule 1: build the measurement). It sits with `__dbg`, `__sel`,
      `__placements` and `__ranges`.

      **Measured on the served page after a rebuild** (rule 12), `T` and every
      tool picked by a real click:

      | tool | the window's title and body |
      |---|---|
      | `dart` | `dart` · `dart intake, degrees` |
      | `spread` | `spread` · `spread, degrees` |
      | `mirror` | `mirror` · `what mirror does` |
      | `join` | `join` · `join: refuse past, cm` |
      | `select`, `turn`, `move`, `cut in two` | `<tool> has no parameter`, and no controller |

      - **The setting reaches the table, not just the window**: the dart
        intake typed to `30` moved `__table().intakeDeg` from **15 to 30**.
      - **The `×` is gone and the fold is not**: `display: none` on
        `.dlg-close`, `block` on `.dlg-fold`; a real click on the `×` left the
        window open, and the fold button collapsed it.
      - **Both ways out take it down.** `clear the table`: `--toolbar-h`
        `0px`, strip `none`, no dialog open. `1. lay the pieces out [J]`,
        measured after the action had actually run rather than in the same
        tick: `--toolbar-h` `0px`, strip `none`, `__table().visible` false,
        and the only window on screen is `select and move the pieces` — the
        arranging window taking the toolbar's place, which is what *leaving
        the cutting table* looks like.

- [x] **2. The dropdown on the toolbar: the five commands, and a dialog for
      the three numbers.** [cutting-table-dialog-spec.md](cutting-table-dialog-spec.md) §4.

      `the table ▾` at the far end of the strip, through `Toolbar.menu`, which
      is `MenuBar.menu({ host })` — the same popup, not a second one. Five
      commands: `undo [U]`, `look down at the table`, `clear the table`,
      `true the darts`, `replay these edits onto this body`. A sixth entry
      opens `allowance and grain`, a listed (so closable) dialog holding the
      three numbers a dropdown cannot hold, since `.menu-pop` holds buttons.
      Both go when the table goes. **DONE 2026-11-29.**

      **One thing it fixed on the way.** `clear the table` was
      `{ x: () => { if (table) table.hide(); } }` and painted nothing: the HUD
      went on showing *on the table: 4 pieces* over an empty table until the
      next thing happened to repaint it. It calls `updateHUD()` now, which is
      also what takes the strip down — the same "everything that changes what
      is in hand paints the HUD" the sew and arrange dialogs hang on.

      **Measured on the served page after a rebuild** (rule 12), every step a
      real click: `T`, then the dropdown, which read `the table` and listed
      `undo [U] · look down at the table · clear the table · true the darts ·
      replay these edits onto this body · allowance and grain`. Picking the
      last opened a window titled `allowance and grain` with exactly
      `allowance: seams, cm · allowance: hem, cm · grain on piece 1, degrees`
      and its `×` **present** (`display: block`), which is the point of the
      contrast with item 3. Then `clear the table`: `--toolbar-h` back to
      `0px`, the strip `display: none`, and no dialog left open.

- [x] **1. The toolbar under the menubar, with the eight tools as buttons.
      DONE 2026-11-29.**
      [cutting-table-dialog-spec.md](cutting-table-dialog-spec.md) §1 and §2.

      `Toolbar` in `dockui.js`, a strip at `top: var(--bar-h)` whose height is
      `--toolbar-h` so the HUD and the panel shift rather than being covered;
      eight buttons generated from `IMPLEMENTED` + `PLANNED`, the tool's name
      on the button and `TOOL_GESTURE`'s words as its `title`, the selected one
      lit; shown and hidden by `table && table.visible`, pushed from
      `updateHUD` as `syncTableUI()`.

      The tool dropdown stays in the panel until item 4, so that the toolbar
      can be measured against it rather than replacing a control that was not
      driven first (rule 9).

      **What it took.** `Toolbar` in `dockui.js` (`tool`, `select`, `menu`,
      `setVisible`), `.toolbar` / `.tool-item` in `index.html`, and in
      `main.js` a `setTool(v)` that the dropdown's `onChange` and every button
      both call — one path, so there is no second place that sets `table.tool`
      and forgets `sayPlanned`. `TOOL_LABEL` carries the names and
      `toolHint()` takes the gesture out of `TOOL_GESTURE`'s existing strings,
      so the words are not written twice.

      **Two things the driving caught that reading would not have** (rule 9):

      - **The panel did not move while the HUD did.** `.lil-gui.autoPlace` in
        `index.html` says `top: var(--bar-h)` and `main.js:2444` says it again
        **inline**, which wins; changing only the stylesheet left the panel's
        first rows under the strip. Measured, not noticed: `panelTop` read
        `36` with the toolbar up and `hudTop` read `88`. Both places now say
        `calc(var(--bar-h) + var(--toolbar-h))`.
      - **A dropdown that could not be dismissed by pressing it again.**
        `MenuBar`'s document-level pointerdown closes every menu unless the
        target is inside `.menu-pop` or `.menubar-item.has-menu` — and a
        toolbar dropdown is a `.tool-item.has-menu`, so the press that should
        have closed it closed it *before* the click reopened it. The selector
        is `.has-menu` now. Found while writing item 2's entry, before it was
        pressed.

      **Measured on the served page after a rebuild** (rule 12),
      `--clear-ui-state`, `put the pieces on the table [T]` picked by a real
      click on the `actions` menu:

      | | before `T` | after `T` |
      |---|---|---|
      | `--toolbar-h` | `0px` | **`40px`** |
      | `#hud` top | 48 | **88** |
      | the panel's top | 36 | **76** |

      The eight buttons read `select · dart · spread · turn · move · mirror ·
      cut in two · join`, with `drag to orbit`, `drag from the apex outwards`
      and the rest as their `title`s, and `select` lit. **A button was
      pressed, not inspected:** a real click on `dart` lit `dart` alone and
      the HUD's `tool` row read `dart, 15 deg intake`.
