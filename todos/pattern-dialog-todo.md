# the band drafter joins the patterns menu — TODO

The queue for [pattern-dialog-spec.md](pattern-dialog-spec.md). Newest on top;
an item is marked done, never deleted, and the spec references it back (rule
11).

- [x] **4. `node test/run.mjs`, then commit on `master`** — done 2026-11-29,
      in the same run and the same commit as
      [patterns-menu-todo.md](patterns-menu-todo.md) item 4: **ALL CHECKS
      PASSED**, exit 0, commit `fa46b6a`. That item records why the two pairs
      share one commit.

- [x] **3. Correct the documents and the tree** — done 2026-11-29, in the same
      turn as the change (rule 10, rule 0).

      `todos/action-menus-spec.md` §5 is the one with a real conflict rather
      than a count, and this pair **closes that section**: its `try a pattern
      on` bullet is marked as answered by the first of the two shapes it had
      proposed — a dialog holding the command and its two numbers — and all
      four folders it had named for carrying an action's name are now
      resolved, the other three the same day. `docs/17-interface.md`: the bar
      reads **eight entries over fifteen dialogs**, with `patterns ▾` holding
      both producers and its table row naming both; the panel's reading
      becomes `loose ends -- waistband, sewing time, cutting out · the drape --
      how the cloth falls · view`, **three sections, 12 rows**, with the note
      that nothing left in the panel is used to make a garment; and eight of
      the fifteen original sections have now moved. `docs/04-software.md`: the
      same bar, the same three sections, and the two producers named.
      `todos/patterns-menu-spec.md` §5: its open question marked answered.
      `todos/19-todo.md`: the `patterns` menu recorded as **finished**, and
      the migration's garment-making half with it.

      **A count this pair had to fix rather than update.** That paragraph had
      said *"twelve dialogs"* and then, after
      [patterns-menu-todo.md](patterns-menu-todo.md) item 3, *"fourteen"*, each
      time counting only what one reading happened to reach, and naming **one**
      dialog as being on no bar entry when there are three. Counted on the
      served page instead — `document.querySelectorAll('.dlg').length` against
      the entries of every popup — it is **fifteen on the bar and eighteen in
      the page**: the arranging window and the cutting table's tool window,
      both `entry: false`, and `allowance and grain`, which hangs off the
      toolbar's own dropdown.

      **`docs/09-pattern.md` needed no change**, checked rather than assumed:
      it is the unfold algorithm and names no folder for these controls.

      The tree: a new node **38**, `… > User guide > The patterns menu > band
      and gores: the dialog that drafts over the body`, linked both ways with
      **14**, **21** and **22**. Nodes **37** (two entries now, and the
      question it left open answered), **22** (every sentence about *"the
      `pattern` folder"*), **14** (the bar and panel figures, and the
      garment-making half finished), **21** (where `ease` is set). `kt_check`
      reports no problems.

      **Node 20 (`User guide`) is full** — five children since node 37 — so the
      new node hangs under **37**, which is where a dialog on a menu belongs
      anyway: node 23 holds its own dialogs the same way. Nodes 14, 21 and 37
      were all within 170 characters of the 8192 limit, so each correction was
      paid for by compressing text whose facts live in a linked child.

- [x] **2. Measure the spec's §5 both ways** — done 2026-11-29 on the served
      page, and **both predictions hold**.

      The brand cell is what makes this measurable: `currentPattern()` sets
      `loadedName` to `bodice-${gores}gore` when it drafts, and the menubar's
      leftmost cell reads it, so the name on the bar says which pattern was
      tried on. `re-draft for this body` at `bodice`/8 gave *drafted 8 panels
      for the current body* and **`bodice-8gore`**; `gores` set to 12 and the
      try-on pressed gave **`bodice-8gore`** again — the eight-gore pattern
      tried on; `covers` set to `skirt` through its own handler wrote
      `vLo`/`vHi` **0.0120/0.3213**, which is node 22's measured `skirt` band,
      and the try-on then gave **`bodice-12gore`** — a fresh draft at last.
      The verdicts along the way were *good fit* for the bodice band and *TOO
      SMALL - straining badly* for the skirt band, which is the band being a
      quarter of the figure, not a defect.

      The readings are in the spec's §5 and in tree node **38** as a table.
      Nothing changed, as the spec said.

      Two things worth keeping: the async-eval method from
      [patterns-menu-todo.md](patterns-menu-todo.md) item 2 was needed again,
      since the presses run inside `withBusy`; and **`bodice-12gore` for a
      skirt band** is the last hard-coded `bodice` in the program, named in
      node 38.

- [x] **1. The `band and gores` dialog, and the two orphan folders closed** —
      done 2026-11-29, the spec's §2, §3 and §4 in one item, because the entry
      with no rows and the rows with no entry are each untestable.

      `app/js/main.js`: `dialogGUI({ id: 'pattern', label: 'band and gores',
      title: 'band and gores', menu: patternsMenu })` after `flare and
      gathers`; `the band` (covers, `vLo`, `vHi`, `ease`), `the mesh` (gores,
      vertical resolution), `trying it on` (gravity, drape iterations, out of
      the `try a pattern on` folder), then `re-draft for this body` and
      `try the current pattern on`, which is `tryOnCurrent` itself. `fPat` and
      `fTry` go; `seam allowance cm` and `fabric width cm` move to `fLoose`,
      retitled `loose ends -- waistband, sewing time, cutting out`. The
      `actions` menu is not touched.

      **Driven on the served page** after a rebuild and restart (rule 12):

      - the `patterns` popup reads `flare and gathers | band and gores`;
      - the dialog opens with `the band -> covers / vLo / vHi / ease (cm)`,
        `the mesh -> gores (panels) / vertical resolution`,
        `trying it on -> gravity / drape iterations`, and the two buttons
        `re-draft for this body` and `try the current pattern on` after them;
      - the panel reads **3 sections, 12 rows**: `loose ends -- waistband,
        sewing time, cutting out · the drape -- how the cloth falls · view`,
        with `loose ends` holding `waistband (off = it slides off) / waistband
        reaches this far, cm / seconds to sew the seams / cut asymmetric darts
        into it / seam allowance cm / fabric width cm`;
      - the bar is unchanged at eight entries, and `actions` still reads its
        six.

      The dialog is built where `fSkirt`'s is rather than where `fPat`'s folder
      was, so the two producers are next to each other in the source and the
      menu lists the skirt first. Both button functions are hoisted
      declarations, so the forward reference is fine.
