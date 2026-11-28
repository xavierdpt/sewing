# The fit section becomes a dialog — TODO

The queue for [fit-dialog-spec.md](fit-dialog-spec.md). Newest on top; an item
is marked done, never deleted, and the spec references it back (rule 11).

- [x] **5. Correct the documents and the tree in the same turn** — done
      2026-11-28. `17-interface.md`: five entries over eleven dialogs, the
      bar table gains a `fit` row, the still-in-the-panel list falls to seven
      and the moved count rises to six, plus a paragraph on why this one was
      a straight substitution and on *modal*. `04-software.md`: the paragraph
      on where the controls live, which also lost `module size` — there is no
      such control any more, it went with the tile library. `19-todo.md`: the
      *"Eleven of the fifteen sections"* item keeps its identity and now
      records all three ways the count has fallen. Tree nodes **14** and
      **21** were corrected in one editing session; node 14's stale
      ten-section list (written before the tile library was deleted) is now
      seven, and node 21 is retitled *the relax **dialog***, its link note to
      14 rewritten. Four stale `main.js:NNNN` references were refreshed on
      the way, three of which predate this work. `kt_check`: no problems.
      *Originally:* (rule 10,
      rule 0): `17-interface.md`'s bar table, its list of what is still in
      the panel and its counts; `04-software.md`'s paragraph on where the
      controls live; `19-todo.md`'s *"Eleven of the fifteen sections"* item,
      which loses one more section and keeps its identity; tree node 14's
      migration figures and its stale ten-section list, and node 21's
      opening, which calls this folder the first section of the fixed panel.

- [x] **4. `node test/run.mjs`** — the gate (rule 6). Done 2026-11-28:
      **298 pass / 0 fail**, `ALL CHECKS PASSED`, the count CLAUDE.md
      records. Nothing in this move touches anything the gate covers, and
      the gate agrees.

- [x] **3. Rebuild the app image, restart the container, and drive the served
      page** (rule 12) — done 2026-11-28. `appdocker.sh build && stop &&
      start`, then `tools/viewshot.py --url http://127.0.0.1:8777`. **The
      served page agreed with the repository figure for figure**: the same
      bar `body · fit · files · cloth · tests`, the same seven sections left
      in the panel, the same nine rows in the same order, the title at
      227.5 px in a 357 px bar, and the same relax displacement — 3.4469 cm
      mean, 7.2116 cm max over 296 vertices. Acceptance 7.

- [x] **2. Move the folder into a dialog** — done 2026-11-28, `main.js`
      only, `gui.addFolder('fit (static, no physics)')` →
      `dialogGUI({ id: 'fit', label: 'fit', title: 'fit (static, no
      physics)', hint, width: 430 })`, declared where the folder was. Driven
      on the repository copy: bar
      `(unsaved) · body ▾ · fit · files · cloth · tests ▾` with `fit` second
      (acceptance 2, 3); the panel down to **seven** sections and none of
      them `fit` (1); **nine** rows in the dialog in the spec's order (3);
      the title drawing **227.5 px** in a **357 px** bar, `scrollWidth ===
      clientWidth`, so nothing clips and the full name is kept (4); fold and
      close buttons present, and a reload with `{x:300, y:420,
      collapsed:true, open:true}` in `sewing.dockui.v1` reopening it exactly
      there (2); `relax` pressed from the dialog at `iters` 120 on the
      296-vertex try-on bodice, no simulation, moving it **3.4469 cm per
      vertex, 7.2116 cm at most** (5); and `params.gravity` set to 0.02 from
      the *try a pattern on* slider leaving `fall (cm/iter)` showing the
      stale `0.005` until a `covers` change called `refreshGUI()`, after
      which it read `0.02` (6).
      *Originally:* `gui.addFolder(...)` becomes
      `dialogGUI({ id: 'fit', label: 'fit', title, hint, width: 430 })`,
      declared where the folder was so the bar order falls out of it
      (spec §2.3). Then drive the repository copy with `tools/viewshot.py`
      for acceptance 1-6 — the bar entries, the nine rows, the panel's
      remaining seven, the title's clip width, a `relax` press, and
      `refreshGUI()` reaching the new root.

- [x] **1. Write the spec and this todo** (rule 11). Done 2026-11-28, from
      the tree (nodes 14 and 21) plus `grep -rn 'fFit'` for the line numbers
      and to establish that nothing outside `main.js` names the folder.

## Named, not fixed

The three faults node 21 measured in this section on 2026-11-28 are carried
across unchanged, by spec §2.6 — this is a move, and each of them is a change
to behaviour the user did not ask for (rule 10's second half):

1. **`params.gravity` is written by two sliders over different ranges.** The
   `params` literal in `main.js` sets `gravity: 0.0` in its relaxation block
   and `gravity: 0.005` twenty lines later, so the duplicate key wins. This
   dialog's `fall (cm/iter)` goes to 0.2; the `try a pattern on` folder's
   `gravity` goes to 0.03; typing in either leaves the other displaying a
   stale number until something calls `refreshGUI()`.
2. **`space` is hard-coded to 20 sweeps and relaxes in one state out of
   three**, so the row's own label `relax [space]` is true only where there
   is a mesh and no simulation, and even there the key ignores `iters`.
3. **`relax` on a page with no garment does nothing and says nothing** — the
   fault the tree calls *"No control answers into the console"* (node 15) in
   its other direction.
