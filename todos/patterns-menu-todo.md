# a patterns menu, and the flared skirt behind a dialog on it — TODO

The queue for [patterns-menu-spec.md](patterns-menu-spec.md). Newest on top; an
item is marked done, never deleted, and the spec references it back (rule 11).

- [x] **4. `node test/run.mjs`, then commit on `master`** — done 2026-11-29.
      The gate reported **ALL CHECKS PASSED**, exit 0, and the commit is
      `fa46b6a`, *"the pattern producers get a menu named for what they
      make"*, on `master` (rule 14).

      **One commit for both pairs**, not two. The two pieces of work touch the
      same lines of `app/js/main.js` and `docs/17-interface.md` and the same
      binary `docs/knowledge.db`, the second having been done in the same turn
      as the first, so there is no clean split to stage —
      [19-todo.md](19-todo.md)'s *"one per commit"* is not honoured here, and
      that is said rather than hidden.

      **A stale gate run had to be killed.** The first run was started against
      the tree as it stood after item 1 and was still going when
      [pattern-dialog-todo.md](pattern-dialog-todo.md) changed `main.js` again;
      two concurrent runs of this suite contend, so it was killed (exit 144,
      which is the kill and not a failure) and the surviving run is the one
      against the committed tree. Starting the gate before the work is finished
      buys nothing: rule 6 says before committing, and that is the only
      deadline it has.

- [x] **3. Correct the documents and the tree** — done 2026-11-29, in the same
      turn as the change (rule 10, rule 0).

      `docs/17-interface.md`: the bar reads **eight entries over fourteen
      dialogs and nine commands** — a figure
      [pattern-dialog-todo.md](pattern-dialog-todo.md) item 3 had to correct
      the same day, by counting on the page instead of carrying the
      paragraph's own arithmetic forward: it is fifteen on the bar and
      eighteen in all. Left as written, because this is the record of what was
      done here — with `patterns ▾` in it and a row of its own
      in the entry table, the `patterns` paragraph says what the menu is named
      for, the panel's reading becomes `pattern · try a pattern on · loose
      ends -- waistband, sewing time, asym darts · the drape · view`, **21
      rows** against 30 earlier the same day, and the sentence that said
      `flare and gathers` *"keeps its seven sliders"* is corrected — with the
      note that this is the first section the migration **reduced** rather
      than emptied or deleted. `docs/12-flare.md` §3: the six parametric
      fields are the dialog's `the pattern` section, on the `patterns` menu.
      `docs/04-software.md`: the key list's preamble says `J` has a button of
      its own as well, beside the sentence that says the same of `W`.
      `todos/sew-dialog-spec.md` §5: its `stitchSeconds` bullet is **marked
      corrected, not rewritten** — it reads the row as belonging to `K`'s run,
      and `startSkirt` does not read it either. `todos/19-todo.md`'s migration
      item: 30 → 21 rows, and the `patterns` menu recorded as the grouping
      that item asked for, begun.

      The tree: a new node **37**, `Triangulated Garment System > User guide >
      The patterns menu: where a pattern is drafted from`, linked both ways
      with **6**, **14**, **22** and **23**. Node **14** (the bar entries, the
      dialog count, the panel's sections and rows, and a paragraph for a menu
      named for what its dialogs make), node **23** (the `K` row and the
      *"other extreme"* paragraph, which said the sliders are in the panel),
      node **6** (the `Drafting the circle (K)` opening, which named the
      folder), node **22** (where a long skirt's flare comes from, and the
      `pattern` folder's own queued move). `kt_check` reports no problems.

      **Three of the four nodes were at or near the 8192-character limit**, so
      each correction was paid for by compressing text whose facts live in a
      linked child: node 14 went 8175 → 8179 while gaining two paragraphs,
      node 6 8191 → 8180. Node 14 is over half the limit and reads as two
      topics — the `dockui.js` machinery and the state of the migration — and
      splitting it is restructuring, so it is named here rather than done
      ([19-todo.md](19-todo.md) is where the migration's own queue lives).

- [x] **2. Measure what the spec's §6 last bullet predicts** — done
      2026-11-29, on the served page, and **the prediction holds exactly**.

      Driven on `:8777` after the rebuild: the button pressed at the defaults
      answered *4 test darts cut (2x) … 110.26 cm2 taken out* and *4 pieces
      laid out around the body, all selected. 134 stitches waiting on 4 seams
      and 4 darts*; `params.skirtPanels` was then set to 8 and
      `params.skirtHemCm` to 300 and the button pressed again — **no draft
      line at all**, and *4 pieces laid out around the body … 134 stitches* a
      second time. The four-panel, 160 cm pattern was laid out again, because
      `currentSkirtPattern`'s `if (!fresh && loadedPattern …)` shortcut hands
      back the pattern in hand.

      Nothing changed by this item, as the spec said: making the button draft
      fresh either stops it being the same function as `[J]` or changes `[J]`,
      and `[J]` was not in the request. The reading is in the spec's §6 and in
      tree node **37** under its own heading, because a person who changes a
      slider and sees the old skirt needs to find this written down. **This is
      the item to put to the user**, since the window's whole shape is
      set-the-values-then-press.

      One note on method: the first attempt measured nothing, because
      `startAssembly` runs inside `withBusy` and both presses were made in one
      synchronous `--eval`, so both drafted after the probe had already set the
      sliders — both reported 8 panels. The measurement needs an `async` eval
      with a wait between the presses; `cdp.js` passes `awaitPromise: true`,
      so it takes one.

- [x] **1. The `patterns` menu, and `flare and gathers` as a dialog on it** —
      done 2026-11-29, the spec's §2, §3 and §4 in one item because the menu
      with no entry and the dialog with no menu are each untestable.

      `app/js/main.js`: `patternsMenu` declared between the `fit` dialog and
      `actionsMenu`, so the bar is in the order of the work; `skirtDialog`
      built where `fSkirt` was, with `the pattern` (6 rows), `the test darts`
      (2) and `laying out` (1) as subfolders and `lay the pieces out [J]`
      running `startAssembly` itself, last in the window. `fSkirt` keeps four
      rows as `fLoose`, titled `loose ends -- waistband, sewing time, asym
      darts`. The console line that read *Turn them off in "flare and
      gathers"* now says *in patterns > "flare and gathers"*, since the
      instruction was a folder's name and is a path. The `actions` menu was
      not touched.

      **Driven on the served page** after a rebuild and restart (rule 12),
      never on the repository's `app/`:

      - the bar reads `(unsaved) | body | fit | patterns | actions | import /
        export | files | cloth | tests`;
      - the `patterns` popup holds exactly one entry, `flare and gathers`;
      - the dialog opens with `the pattern` → `panels (2, 4, 6, 8) / hem
        circumference cm / length cm / gather (1 = flat, 2 = dirndl) / waist
        ease cm / triangle edge cm`, `the test darts` → `cut the test darts in
        [J, K] / test dart size (1 = as drafted)`, `laying out` → `arrange
        this far out, cm`, and `lay the pieces out [J]` last;
      - the button, clicked for real, printed *4 test darts cut (2x): 18.24,
        9.12, 18, 26.4 deg, 110.26 cm2 taken out. Drafted 16.59 cm wider at
        the waist to pay for them, so it finishes at 78.32 cm against the
        body's 78.3 cm* and then *4 pieces laid out around the body, all
        selected. 134 stitches waiting on 4 seams and 4 darts (58 of the
        stitches); the widest is 13.4 cm open* — the same 134 stitches on 4
        seams that `1. lay the pieces out [J]` reports, which is what "the
        same function" means;
      - the panel reads **5 sections, 21 rows**: `pattern · try a pattern on ·
        loose ends -- waistband, sewing time, asym darts · the drape -- how
        the cloth falls · view`, against 30 rows before this item.

      One thing worth knowing for the next drive: a `Dialog` is
      `position: fixed`, so `offsetParent` is **null** for an open one and
      `.filter(d => d.offsetParent)` finds no dialogs at all. Use
      `getBoundingClientRect().width > 0`.
