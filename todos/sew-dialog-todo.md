# The sewing parameters move into the sew action — TODO

The queue for [sew-dialog-spec.md](sew-dialog-spec.md). Newest on top; an item
is marked done, never deleted, and the spec references it back (rule 11).

- [x] **5. The button is named `Start` and `Stop`** — done 2026-11-29, asked
      for by the user on reading item 1: *"I ask for the button to be named
      Start / Stop, I don't understand why I see 'sew the seams' / 'stop where
      it is' instead."* It had been given the menu entry's own wording, which
      is the sentence the person has just read on the way in, repeated inside
      the window it opened; the request had said *"a button to start/stop the
      sewing"* and I read it as a description of the function rather than as
      the name. No key in brackets either: the entry that opens the window
      carries `[W]` already.

      `sewRunCtl.name('Start')` and `syncSewButton`'s two strings, in
      `main.js`. **Driven on the served page** after a rebuild (rule 12): the
      dialog's rows read `Start | sewing speed, cm/s | thread strength,
      gram-force | stitch slacker than cloth, x | count a seam closed within,
      cm | force open seams shut (the old way) | colour the stitches by`; with
      the pieces laid out, the button was clicked **while labelled `Start`** —
      *sewing 134 stitches on 7 seam(s): 13.4 cm to take up at 4 cm/s* — the
      label read **`Stop`** once the pass was running, and clicking it there
      gave *stopped: 9.2 cm still to take up* and **`Start`** again.

      The spec's §2 table and its *"One button"* paragraph, and
      `17-interface.md`'s sentence about the label, say `Start` / `Stop` now;
      tree node **31** likewise. Item 2's readings below are left as they were
      measured, with the labels of that hour.

- [x] **4. Correct the documents and the tree** — done 2026-11-29, in the same
      turn as the change (rule 10, rule 0).

      `17-interface.md`: the bar reads *twelve dialogs and nine commands*, the
      `actions ▾` row says *five commands and one dialog* and names what the
      sew dialog holds, the migration note records that this took a
      *subfolder* and no section, and *"A menu of commands"* gains the
      2026-11-29 paragraph with the 76 → 70 reading and the lit-entry
      consequence. `15-manual-sewing.md`: the **W** row of its key table and
      the *"W is a toggle"* paragraph say where the `sewing speed, cm/s` slider
      is now. `04-software.md`: the key list's preamble says `W` has a button
      of its own as well. `action-menus-spec.md`: §1's table row is marked
      **superseded** rather than rewritten, §2's *"Two folders keep their
      name"* records that the `sew` subfolder went, and §5 gains the row that
      names this pair as its answer. `19-todo.md`'s migration item: one of its
      two orphaned folders is answered, and the panel reads 70 rows.

      The tree, in one editing session after a `before-sew-dialog` snapshot:
      node **14** gains *"One of the six went back to being a dialog"* and its
      figures become twelve dialogs and 70 rows — it was 23 characters under
      the 8192 limit, so the paragraph was paid for by trimming prose whose
      detail lives in the documents, and it closes at 8190; node **23**
      retitled nothing but now opens on *five commands and the sixth that
      opens a window*, with its `2.` row and its *"never lights up"* paragraph
      corrected; node **6** (`Circle-skirt workflow`) says where W's numbers
      live. A new child of 23, node **31** *The sew dialog: the button and the
      six numbers* — the seven rows, why the label is the phase, and the two
      things to expect. Link rows: **31 → 14**, **23 → 31**, **6 → 31**.
      `kt_check`: no problems.

- [x] **3. `node test/run.mjs`** — the gate (rule 6). Done 2026-11-29:
      `ALL CHECKS PASSED`, exit 0, no `FAIL` line. As expected, nothing here is
      in what the gate covers: the dialog is page wiring and the six numbers
      keep their names in `params`.

- [x] **2. Drive the served page** — done 2026-11-29, on the rebuilt
      container, every figure read off `:8777` and not off `app/`.

      The bar is unchanged at seven entries, and `actions ▾` still reads six:
      `try the current pattern on | draft, sew and hang it [K] | put the pieces
      on the table [T] | 1. lay the pieces out [J] | 2. sew / stop the seams
      [W] | 3. weld what closed, and drop [X]`.

      `2. sew / stop the seams [W]` **picked by a real click**: the dialog
      opened (`display: block`), titled `sew the seams`, **7 rows** — `sew the
      seams [W] | sewing speed, cm/s | thread strength, gram-force | stitch
      slacker than cloth, x | count a seam closed within, cm | force open seams
      shut (the old way) | colour the stitches by`. The menu closed (0 pops
      open), and this time **the `actions` entry lit and the entry carried the
      dot** — the opposite of what items 3 and 7 of
      [action-menus-todo.md](action-menus-todo.md) measured, and correct, since
      a dialog is a thing on screen (spec §1).

      **The button sews and stops.** `1. lay the pieces out [J]` picked, frames
      pumped, then the dialog's first button clicked: *sewing 134 stitches on 7
      seam(s) (S02, S01, dart@P0, S03, dart@P1, S04, dart@P3): 13.4 cm to take
      up at 4 cm/s*, then *sewing in wasm (src/sewcloth)*. Its label read back
      as **`stop where it is [W]`** after the pass began; clicked again:
      *stopped: 9.2 cm still to take up -- press W to carry on*, a seam table,
      and the label back to **`sew the seams [W]`**.

      **The key still does it, with the dialog shut.** `k`, `j`, `w` dispatched
      as real `keydown`s: *4 panels, waist ring 78.3 cm*, *4 pieces laid out …
      76 stitches on 4 seams*, *sewing 76 stitches on 4 seam(s): 16.9 cm to
      take up* — and the hidden dialog's button read `stop where it is [W]`
      while `display` was `none`, so `syncSewButton` follows the garment and not
      the window.

      Frames have to be pumped between the picks, for the reason
      [action-menus-todo.md](action-menus-todo.md) item 3 records: `withBusy`
      defers the work and headless Chrome fires no rAF.

      The panel, counted as [17-interface.md](../docs/17-interface.md) counts
      it: **7 sections, 70 rows** (76 before), no `sew` folder anywhere in it,
      and none of the six row names found in it.

- [x] **1. The dialog, the button, and the six rows out of the panel** — done
      2026-11-29. `dialogGUI({ id: 'sew', label: '2. sew / stop the seams [W]',
      title: 'sew the seams', menu: actionsMenu })` in `main.js`, built at the
      actions-menu site so the entry keeps its place in the pop-up (entries
      append in creation order); `sewRunCtl` first, then the six controllers
      moved across unchanged, with their `onChange`s onto `sim`; `syncSewButton`
      called from `updateHUD` beside `bar.setBrand`; the `sew` subfolder of
      `fHand` removed, with a comment saying where it went. No change to
      `dockui.js`: `MenuBar.dialog` already took `menu`.
