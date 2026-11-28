# Remove the tile library and the shell it builds — TODO

The working queue for its spec, [tile-library-spec.md](tile-library-spec.md).
The cycle is read the spec, pick the next item, add it on top here with an
identifier, do it, mark it done here, and reference it from the spec. An
identifier is never reused or renumbered.

---

## Open

**Opened 2026-11-28**, from the user: *"Ok let's remove that"* — the tiled
shell, and with it the standard-triangle library it is built from. The spec's
§2 holds the four answers that set the scope.

**And from the user the same day:** *"If you find anything that you're not
sure can be removed, stay conservative."* So an item deletes only what it can
show is unreachable, and everything else goes to the spec's §6 to be asked
about. The spec's §0b is the rule; §6 is where the doubts collect.

- [x] **1. Take the baseline. DONE 2026-11-28.** `node test/run.mjs` on the
      untouched tree: **312 PASS, 0 FAIL, exit 0, `ALL CHECKS PASSED`**, 38
      sections, in **9 min 26 s**. Counted as lines matching `^\s*PASS`; a
      bare substring count gives 313, the extra being the comment at
      `test/run.mjs:813` that contains the word PASSED.
      **The documents said 306, and they were out of date, not wrong.**
      Commit `6d4e03f` ("The body was not a function of its measurements")
      added exactly six `check(` calls and did not update the count; 306 + 6
      = 312. So the completed pairs that record 306 recorded it correctly on
      2026-11-27 and are left alone, and the two places that state it as a
      count a *future* run must meet are corrected (rule 10):
      `CLAUDE.md`'s command list, and `body-measurements-spec.md` §criterion
      4, whose pair is still open with three items unchecked.
      **312 is the number item 7 measures the removal against.**
      *Acceptance:* sets the baseline for the spec's §5 criterion 4.

- [x] **2. Put `buildGridShell` on `addRawTile`. DONE 2026-11-28.** The
      registration loop now measures each triangle's three sides from its own
      vertices and calls `addRawTile(tri, sides, 'grid')`, keeping the `cell`
      tag `coarsenStrips` requires and the `gridUV` hints. `bestTile`, the
      `perm` reordering and `meanTileErr` are gone from it. `allow` is
      accepted and ignored, with the reason in the docstring, until item 3 —
      no caller passes it (checked across `app/`, `tools/`, `test/`).

      **The pattern did not come out identical, and the acceptance was
      changed with the user rather than quietly met.** Captured before and
      after by driving the page's own `export pattern JSON` button
      (`tools/viewshot.py`, a `Blob` shim to read the file without
      downloading it): 8 panels, 8 seams, 74 points each, every area equal to
      the cent — but **4 of the 8 gores came out mirrored**, exactly
      congruent, pairwise distances preserved to **0.000000000 cm**.

      **The cause was a pre-existing defect, not this change.** `flatten`
      seeds each panel with `place2D` on whatever vertex order the triangle
      carries, and `alignPanel` cannot mirror anything — its rotation is a
      rotation and its "flip" is `x -> -x, y -> -y`, a 180 degree turn. So
      handedness was inherited from `bestTile`'s best-fit permutation, which
      includes reflections, and it was arbitrary: measured against the body's
      own `(u,v)` by the sign of the `uv -> xy` Jacobian, the before state is
      `+ + - - + + - -` — **4 of 8 mirrored**. A mirrored piece is the wrong
      piece once the fabric has a right side.

      **The removal fixes it by construction.** After the change the same
      measurement is `+ + + + + + + +`. That is structural, not luck: the
      grid's four splittings — `[a,b,d]`, `[a,d,c]`, `[a,b,c]`, `[b,d,c]` —
      all wind counter-clockwise in `(u,v)`, so every seed is handed alike.
      The user chose "fix it inside item 2"; the fix turned out to be the
      rewrite itself. **An `alignPanel` normalisation was written, measured,
      and reverted** — it made the output uniform in the *opposite*
      convention, flipping all 8 gores for no gain. What remains there is a
      comment recording that handedness is inherited and which function would
      have to notice if a future panel source wound the other way.

      **Mine to own:** the first report of this said "3 of 8 before, 1 of 8
      after, neither uniform". Both figures were wrong. P08 is the gore that
      spans the `u = 0` seam, and my measurement regressed `u` across the
      wrap, inverting its sign. Unwrapping it gives 4 of 8 before and uniform
      after — which reverses the conclusion, since the rewrite alone was
      already the fix. Rule 1: the instrument was wrong before the hypothesis
      was.

      **The gate caught one more thing**, and it is the same fact from the
      other side: `edge strain is driven down` asserted `after < before`,
      which was a property of the *snapped* shell — born at the library's
      nominal lengths, so born strained (12.1 % rms) and relieved by relax.
      The grid is now born at **0.00 %**, so the check was unsatisfiable, not
      failing. Replaced by what is still worth gating — fitting an unstrained
      grid to a curved body costs strain, and that cost must stay small:
      **0.00 % -> 1.9 %**, gated under 5 %. It goes with the block in item 7.

      **Measured:** `node test/run.mjs` **312 PASS / 0 FAIL, exit 0** — the
      item 1 baseline, unmoved. `node tools/try_pattern.mjs` and `node
      tools/skirt_poses.mjs`, the two live `buildGridShell` callers outside
      the page, both run and report as before.
      *Acceptance:* the spec's §5 criterion 3, as amended in §3 item 7.

- [x] **3. Delete the library and its callers. DONE 2026-11-28.** Run
      **after item 4**, not before it: §0b forbids deleting a name with a live
      caller, and until the page stopped calling them `quantize` and
      `growOntoSurface` had one. The identifiers are not renumbered (rule 11);
      only the order of execution changed.

      Gone: **`app/js/tiles.js`** (93 lines, deleted outright); `bestTile`,
      `quantize` and `growOntoSurface` from `lattice.js`; `addTile`,
      `seedOnSurface`, `proposeVertex`, `attach`, `tileHistogram` and the
      `nominal` branch of `angleSums` from `assembly.js`; the dead `byId`
      lookup at `panels.js:171` and the `byId` import with it; the `allow`
      parameter of `buildGridShell`, which item 2 had left accepted and
      ignored. `grep -rn "tiles.js"` over `app/`, `tools/` and `test/` is
      empty, and `grep -rn "\.tileId"` over `app/`, `tools/`, `test/` and
      `sim/` finds no reader.

      **Three things the deletion forced, each decided by measurement:**

      - `stats.areaCm2` had a branch returning the library tile's **nominal**
        area, which is not the area of the triangle on screen. It now always
        measures the geometry.
      - `toJSON` serialised `tileId` and no side lengths, because the lengths
        lived in the library, so `fromJSON` could not rebuild a triangle
        without it. It now writes `label` and `sides`. **An old file still
        reads** (the spec's §6 H3): its vertices are in the file, so when
        `sides` is absent they are measured from them, and `tileId` is
        accepted and ignored.
      - `test/run.mjs`'s `exports` block built its OBJ and JSON from
        `settled`, the output of the deleted settle loop. Repointed at the
        relaxed grid shell, which is the same kind of object and exercises the
        same two exporters.

      **`tools/sweep.mjs` and `tools/ease_sweep.mjs` were NOT deleted** (the
      spec's §6 H1). Both import `quantize` and now fail at the import, which
      was confirmed by running one. Each carries a header saying it is broken
      on purpose, why, and that the decision to delete it is the user's —
      `ease_sweep`'s with the note that the question it asked outlives the
      library, since `ease` still feeds the drafted pattern.

      **Measured:** the drafted pattern is **byte-identical to item 2's**, so
      the deletions moved nothing. `node test/run.mjs` **291 PASS / 0 FAIL,
      exit 0**.
      *Acceptance:* the spec's §5 criteria 1 and 6.

- [x] **4. Take the shell out of the page. DONE 2026-11-28.** Run before item
      3, for the reason recorded there. Gone from `app/js/main.js`: the
      `shell (step two)` folder, the `explicit joining` folder, `rebuildShell`,
      `doQuantize`, `doSettle`, `doGrow`, `params.showShell`,
      `params.growMax`, `params.front`, `TILE_COLOURS`, `GORE_COLOURS`, the
      `tile` and `gore` colour modes, the **R**, **Q**, **S** and **G** keys,
      the `module u` and `tiles used` HUD rows, and `quantize`/`LIBRARY` from
      the `globalThis` console exports. `buildGridShell` stays exported there,
      since it is still the pattern's.

      `covers`, `ease`, `vLo` and `vHi` moved into the **`pattern`** folder
      (the spec's §2.2), with a comment saying they were never the shell's —
      `patternJSON` reads all four.

      **Kept, against the item's own wording, under §0b:**
      - **`clearShell`** is not shell-specific. It nulls the assembly and
        disposes the meshes, and six other places call it as the general
        reset. Kept under its name.
      - **The shell branch of `updateHUD`** could not be shown dead: it is
        whatever `asm` holds when there is no `sim` and no garment. Only the
        two rows that read deleted code were removed, and `tiles` was renamed
        `triangles`.
      - **`params.module`** stays (the spec's §6 H2): `exportOBJ` reads it for
        the OBJ's comment and filename, and **E** survives for garments.

      **Measured** on the repository copy: **K** then **T** gives `4 pieces, 4
      seams, 0 darts` — the figure tree node 6 records for K's skirt — with
      **no page error**, and the panel is down from ten sections to **eight**:
      `fit · pattern · try a pattern on · flare and gathers · sewing by hand ·
      the drape · the cutting table · view`.

- [x] **5. Retire the step numbering. DONE 2026-11-28.** Step two was the
      shell, so the numbering went with it.

      - **The HUD line** (`app/js/main.js`) said *"step one: the body. turn on
        **shell** or press **T** to try a pattern on"* — the old pipeline in
        one sentence, offering a control that no longer exists. It now reads
        *"the body. press **K** to draft a skirt for it, or **T** to try a
        pattern on."*
      - **`app/js/body.js`'s header** said "This is step one". Now "This comes
        first", with a line recording what step two had been.
      - `app/js/main.js:150`'s `// step one is the body on its own` went with
        `params.showShell` in item 4.
      - **`docs/17-interface.md`** (rule 10, same turn): the "body is step one"
        wording, and the measured list of what is still in the single panel,
        which named `shell (step two)` and `explicit joining`. Re-measured
        rather than hand-edited, with the command the document itself gives:
        **eight sections**, not ten. The document now also records *why* the
        count fell, which it had not anticipated — a section can stop existing
        instead of migrating to the bar.

      **Driving the page caught what grep could not**, which is rule 9 exactly.
      The screenshot showed the on-screen key legend in `app/index.html` still
      promising **`R` rebuild · `Q` quantise · `S` settle · `G` grow** — four
      keys item 4 had deleted. A legend is a promise about what the keys do, so
      it is corrected with them: it now lists `space`, **K**, **T**, **J**,
      **W**, **U**, **I**, **P**, **E**, **C**, checked against the twelve
      `k === '...'` branches that remain. The comment above `arrangeKey` also
      explained itself by naming G and R as the letters already spoken for;
      both are free now, so it names the rule instead of the stale example.

      **Measured** on the repository copy: the legend reads back as written and
      the HUD line reads *"the body. press K to draft a skirt for it, or T to
      try a pattern on."*

- [x] **6. Cut the retired document sections. DONE 2026-11-28.** No history
      note — the user.

      **The obstacle, and the user's answer to it.** `docs/01-geometry.md`
      §1–§2 are cited by number from seven places outside the file, and cutting
      them looked like it would renumber §3–§10 and break about sixteen further
      citations across six documents and four source files. Put to the user,
      who answered: *"why do they have to go 1, 2, 3, and not 2, 7, 11 for
      example?"* — **a section number is an identifier, not an ordinal**, which
      is rule 11's own reasoning about todo items applied one level up. So
      nothing was renumbered anywhere, and the problem disappeared. Then:
      *"don't update the numbers, only delete."*

      **Deleted:**
      - `docs/01-geometry.md` §1 (the tile library) and §2 (angle closure), and
        the superseded blockquote over them. The file now runs 3, 4, 5, 6, 7,
        8, 9, 10 and every surviving `§n` citation still resolves.
      - `docs/04-software.md` §4 (the joining engine, `attach`), §5 (tiling and
        fitting) and §6 (measured results — the two tables were output of the
        instruments H1 left broken, and the rest was `settled` figures from the
        deleted loop). The file runs 1, 2, 3, 7, 8.
      - **`docs/05-physical-kit.md` entirely** — all six sections were the
        physical tile kit, with no non-tile content.
      - `README.md`'s opening premise, its superseded blockquote, the
        tile-engine sentence under "The code", the `05-physical-kit` table row,
        and the two broken sweep tools from the command list.

      **Citations into deleted content were repaired, which is not
      renumbering** (rule 10): `02-joining.md` twice, `01-geometry.md` four
      times. A link checker over `docs/`, `README.md` and `CLAUDE.md` reports
      **no dangling markdown link**, and no `§` citation points at a deleted
      section.

      **Three more things were stale rather than retired**, found by sweeping
      for the premise and fixed in the same turn: `docs/04-software.md`'s
      module listing still named `tiles.js`, which no longer exists; its claim
      that `test/run.mjs` exercises "the tile library, the closure rule,
      explicit joining, grid tiling, the settle loop, greedy growth" named six
      things the gate no longer does; and its build-order item 1 was "adaptive
      tile size", argued from the library having the 3-4-5 at two scales.

      **`CLAUDE.md` rule 10's own cost note** ended "Every one of those is now
      marked" — true on 2026-11-26, not after this. It now records that the
      marking is the part that mattered, because it made this removal a
      decision rather than an archaeology.

      **Left alone, and why:** the tile library is still named in
      `docs/01-geometry.md` §3, §4 and §6 and in `docs/03-prior-art.md`. In the
      first it is the subject of mathematics the user chose to keep; in the
      second it is what the prior-art survey was written against. Neither is a
      retired body with a marker over it.

      **Measured:** `node test/run.mjs` **291 PASS / 0 FAIL, exit 0**.
      *Acceptance:* part of the spec's §5 criterion 5.

- [x] **7. Run the gate and record the new count. DONE 2026-11-28.** Done
      inside item 3, because the deletions and the tests that exercised them
      had to move together or the gate would have been red in between.

      Removed from `test/run.mjs`: the `tile library` block (the angle
      alphabet, every tile closing to 180 deg, R345's angles), the
      `closure rule from docs/01-geometry.md section 2` block, `explicit
      joining: one tile attached to another by a RELATION`, `local/global
      settle: relax + requantise to the library`, and `greedy frontier growth
      (the explicit relation mode)` — with the `LIBRARY`, `flatVertices`,
      `angleAlphabet`, `quantize`, `growOntoSurface` and `settle` imports.

      **One block was kept against expectation.** `angle defect uses real
      geometry, not nominal library angles` names the library only in its
      title: it builds two grid shells at `u = 1` and `u = 2` and checks that
      per-vertex defect falls with refinement while total curvature does not
      (Gauss-Bonnet). Both functions survive, so the checks survive; the title
      is now `angle defect is resolution independent (Gauss-Bonnet)`.

      **The gate is 291 PASS / 0 FAIL, exit 0, `ALL CHECKS PASSED`** — 21
      checks fewer than item 1's 312, all of them the library's. Written into
      `CLAUDE.md`'s command list and the spec's §5 criterion 4.
      *Acceptance:* the spec's §5 criterion 4.

- [x] **8. Drive both copies. DONE 2026-11-28.** Rule 12: rebuilt
      (`appdocker.sh build`, all 13 steps re-run, image `bd3ad6b2f1aa`),
      stopped, started. **Staleness judged by content, not the clock**:
      `GET /js/tiles.js` on `:8777` is **404**, and the served `lattice.js`
      exports `buildGridShell` and nothing else — its only match for
      `quantize|bestTile` is the comment saying they were removed.

      **K, T, J, W, X driven on both copies with the same script**, byte for
      byte: the repository copy under `tools/viewshot.py`'s own server, and the
      served container under `--url http://127.0.0.1:8777`.

      | | repository | served |
      |---|---|---|
      | **K** drafts | 4 panels / 4 seams, waist ring 78.28 cm, hem 160 cut vs 159.9 hung | identical |
      | **T** tables | 4 pieces, 4 seams, 0 darts, `will it sew? yes`, worst seam mismatch 0 cm | identical |
      | **J** arranges | 1872 triangles, 1064 verts, 4 of 4 selected, 0 of 4 sewn | identical |
      | **W** sews | **4 of 4 seams**, widest gap **0.21 cm**, thread 10 of 250 gf | identical |
      | **X** welds and drapes | `sewcloth-wasm`, **0 cm inside at 0 of 5720 points**, stretch 3.76 / 44.7 %, 10 folds 5.3 cm deep, hem 160 vs 159.8, unevenness 0.66 cm | identical |
      | page errors | none | none |

      **One figure differs and it is not geometry:** the drape's solve time,
      32.46 s against 33.31 s. `drapeLine` prints `performance.now() - d.t0`
      (`app/js/main.js:1472`) — wall clock, so a 2.6 % difference is the
      machine, not the code. Every geometric number matches, including the
      waist ring to fourteen decimal places.

      **The driving method was wrong twice before it was right**, and both are
      rule 1: headless Chrome never fires rAF, so the first script's
      `await wait(14000)` passed no simulated time at all — `W` reported
      "13.6 cm to go" after fourteen seconds and `X` refused with "nothing has
      been sewn yet". Time passes only through `__pump`. The second script
      pumped but capped at 6000 and 9000 frames, picked out of the air, and hit
      the 500 s timeout. Measuring first gave **~215 ms of wall clock per
      frame** on this 1872-triangle mesh, and the caps became a time budget:
      K 20, T 10, J 20, W 400, X 400 frames, worst case 183 s. W stopped itself
      at 220.

      *Acceptance:* the spec's §5 criterion 2.

      **Found while driving, not mine, not fixed** (rule 10): after **T** then
      **J**, the camera is still looking straight down at where the cutting
      table was, so the garment hangs off-screen while the HUD reports it
      correctly. `openTable` snaps the camera down (`app/js/table.js:200`) and
      `table.hide()` only sets `group.visible = false` (`table.js:118`) — there
      is no counterpart that puts the camera back. Pre-existing: this change
      touches no camera code, and `app/js/table.js` is unmodified. It is the
      same fault `docs/17-interface.md` already records for `drape (Cusick)`,
      which "was wired up, measured correctly, and dropped its specimen off the
      edge of the screen". Named here; a fix is a new pair.

      **For item 9:** tree node 6 records **44 stitches on 4 seams, 22.1 cm** to
      take up and "3 of the 4 seams refusing to close ... 1.7 cm at the widest".
      Today the same keys give **76 stitches, 16.9 cm, 4 of 4 closed to
      0.21 cm**. That is not this change: node 6 was driven 2026-11-26 and the
      body became a function of its measurements on 2026-11-27 (`6d4e03f`), so
      the skirt is drafted to a different waist. The node needs re-measuring,
      not correcting from inference.

- [x] **9. Correct the knowledge tree. DONE 2026-11-28.** Snapshot taken
      first (`kt/data/snapshots/before-tile-library-removal-item-9.db`, 19
      nodes, 13 links), content changed through an editing session, `kt_check`
      clean afterwards. The tree is 18 nodes now.

      - **Node 8, retitled "The standard-triangle library was removed"**, and
        rewritten from a record of a retirement into a record of a removal:
        what went, from which file, and the three things kept because they
        could not be shown dead. It carries the section-number principle in
        the user's own words, and the two held instruments with the reason they
        were not deleted.
      - **Node 19, retitled "How a pattern is unfolded from the body."** Its
        old title contrasted the pattern's shell with "the one on screen",
        which no longer exists, so the contrast had become meaningless while
        the content was still true. Rewritten around what survives — the
        one-cell strip with no interior vertices, and `flatten` reading
        geometry rather than stored lengths — plus the handedness finding,
        including the `u = 0` wrap that made my first measurement of it wrong.
      - **Node 20, "What the tiled shell reports, and what can be done with
        it", retired into node 8.** Its subject is gone. The one part worth
        keeping was merged by hand first: the shell's six HUD thresholds in
        warning, which is the removal's justification rather than a description
        of a feature.
      - **Node 6, "Circle-skirt workflow", re-measured, not inferred.** It
        described `covers` as living in the `shell (step two)` folder and
        offered the shell path (**R**, **G**) as an alternative to a circle
        dress — both gone. Its **W** and **X** figures were also stale for a
        reason that is not this change, and the node now says so: 44 stitches
        and 22.1 cm were measured 2026-11-26, before the body became a
        function of its measurements, and today the same keys give **76
        stitches, 16.9 cm, 4 of 4 seams closed to 0.21 cm**, with the drape
        reporting **0 cm inside at 0 of 5720 points**. The caveat about
        under-resolved steps now also applies to today's numbers, which were
        taken at a frame budget rather than at a settle.
      - **Node 1, the root**, still opened with the triangle-library premise
        and called a reconfigurable physical tiling the measuring instrument.
        Rewritten from the new `README.md`; the body is the instrument.
      - **Node 2, the geometry hub**, no longer frames the tiling question as
        current, and records that `docs/01-geometry.md` now starts at section 3.
      - **Four link notes** described the old titles and were repointed.

      **Checkpointed and proved** (rule 0): `PRAGMA wal_checkpoint(TRUNCATE)`,
      then the `.db` copied **alone** and read with `KT_DB=<copy>` — the clone
      sees 18 nodes, both new titles, and no node 20. `git status` shows
      `docs/knowledge.db` modified.
      *Acceptance:* the rest of the spec's §5 criterion 5.

- [x] **10. Report the holds. DONE 2026-11-28.** The spec's §6, read back to
      the user with what each is waiting on. Nothing in §6 was removed, which
      is the spec's §5 criterion 6.

      | | what it is | waiting on |
      |---|---|---|
      | **H1** | ~~`tools/sweep.mjs` and `tools/ease_sweep.mjs`, left broken~~ | **resolved by item 11: both fixed, nothing deleted** |
      | **H2** | ~~`params.module`~~ | **resolved by item 12: removed, the OBJ named after what is in hand** |
      | **H3** | ~~`tileId` accepted and ignored~~ | **resolved by item 12: four gate checks, including what cannot be recovered** |
      | **H4** | ~~`01-geometry.md` 3–10 and `03-prior-art.md`~~ | **resolved by item 12: reworded, nothing deleted** |

      Two more were added by the work rather than by the plan, and are named
      in the spec's §3 rather than §6: the flattened pattern's handedness is
      correct but **unenforced** (§3 item 7), and after **T** then **J** the
      camera stays pointed at where the cutting table was, so the garment
      hangs off-screen (item 8). Neither is caused by this change; both are
      written down rather than fixed.

- [x] **11. Fix the two broken instruments. DONE 2026-11-28.** The user, on
      finding them left broken: *"why are you asking ? If it's broken, fix
      it."* Right — item 3 put them in the spec's §6 as a decision to defer,
      and a broken instrument in the tree is not that. H1 is resolved by
      repair, not by a ruling.

      Both lost only `quantize` and the settle loop. `buildGridShell`, `relax`,
      `faceClearanceReport`, `clearanceReport` and `stats` all survived, so
      `settle(sh, torso, quantize, { relaxOpts })` became `relax(sh, torso,
      {...})` in each.

      - **`tools/sweep.mjs`** swept the library module `u` against the
        quantisation error each size left behind. That residual no longer
        exists, so the column went and the surviving question stayed: a finer
        grid follows the body more closely and costs seam length for it.
        Measured: `u` 1.0 to 4.0 cm gives fit rms **0.139 → 0.654 cm** against
        seam length **54.1 → 13.1 m**, over 798 down to 50 triangles.
        **A column was mislabelled on the first pass** — `facesIn` printed
        `deepestPenetrationCm`, which is the *corner* measure. It now reports
        `faceClearanceReport`, the face measure, which is the one that matters
        because a flat triangle sags below the surface it spans (rule 2).
      - **`tools/ease_sweep.mjs`** needed no change of question at all: chord
        sag `h^2/(8R)` is a property of any flat triangle, not of a catalogue.
        Measured: faces cutting into the body fall **68 → 2** as ease goes
        0.4 → 3.0 cm at `u = 2`.

      **One finding worth stating:** the old answer, "about 2.5 cm of ease at
      `u = 2` and no face cuts in", **no longer holds** — 2.5 cm now leaves 4
      faces in and 3.0 cm leaves 2. That is the measurement-generated body
      (2026-11-27) and the unsnapped grid, not a regression here. The document
      that asserted it, `docs/04-software.md` §6, was deleted by item 6, so
      there is nothing to correct; it is recorded here instead.

      Both restored to `README.md`'s command list, which item 6 had removed
      while they were broken.

      **One thing the fix exposed.** `relax.js`'s `settle` now has **no caller
      anywhere**: the page's button went in item 4, the gate's block in item 7,
      and these two tools were its last. It still compiles, but its third
      argument is a quantiser, and no quantiser exists in the project. It is
      **named as orphaned in its own docstring, not deleted** — removal is the
      user's call (rule 10). What *was* removed is `main.js`'s dead `settle`
      import and its `globalThis` export, because exposing a function on the
      console that cannot be called is an advertised capability that does not
      work (rule 9).

      **Measured:** `node test/run.mjs` **291 PASS / 0 FAIL**; both tools run;
      the page loads with no error and `typeof globalThis.settle` is now
      `undefined`.

- [x] **12. Settle H2, H3 and H4. DONE 2026-11-28.** The user: *"Then do H2,
      H3, H4 ... why are you asking ? Just do it."* All three were decisions I
      had parked; none needed a decision from anyone once looked at.

      - **H2 — `params.module` removed.** Its last reader was `exportOBJ`,
        naming the file `bodice-shell-u2.obj` — wrong twice, since **E**
        usually exports a sewn garment and no module sizes it. The OBJ is now
        `${loadedName || 'garment' || 'mesh'}.obj`, and `Assembly.toOBJ`'s
        header reports the mesh's own cell size rather than "module u".
      - **H3 — the format, with its limit measured.** Four checks in the gate:
        the new form carries `sides` and no `tileId`; an old file with
        `tileId` and no `sides` still loads; **an unstrained mesh recovers its
        lengths exactly, 0.0e+0 cm**; and a strained one recovers the lengths
        it *has*, **0.54 cm from the ones it was cut to**.
        **The first version of that last check asserted exact recovery and
        failed**, and it was right to. An edge target is the as-cut length and
        the vertices are the deformed state; they agree only while the mesh is
        unstrained. My H3 note had said "an old file still reads" without that
        caveat. The checks now assert both halves, including the one that is a
        loss.
      - **H4 — the surviving prose reworded, not deleted.**
        `docs/01-geometry.md` §3–§10 and `docs/03-prior-art.md` still said
        "tile it with the library", "without leaving the library", "the library
        needs the 3-4-5 at two scales", "your tile library". The mathematics
        under them is true and still cited, so each sentence was reworded to
        stand without a catalogue. `03-prior-art.md` gains two lines saying it
        was written against the first premise and does not depend on it.

      *Acceptance:* the spec's §6, which now has **no open holds**.

- [x] **13. Fix the two defects this pair named. DONE 2026-11-28.** Each got
      its own pair, since they are new subjects rather than items on this
      queue (rule 11):

      - **[handedness-spec.md](handedness-spec.md)** — `alignPanel` now decides
        handedness instead of inheriting it, `panelHandedness` exposes the
        invariant, and the gate asserts the rule is *doing work* rather than
        agreeing with an accident. **It mirrors every gore relative to this
        morning's output**: `flatten` emits them face down and nothing used to
        turn them over.
      - **[table-camera-spec.md](table-camera-spec.md)** — `topDown()` records
        the camera and `hide()` restores it, so **T** then **J** no longer
        leaves the garment off-screen. Measured as three numbers, not judged
        from a picture: `65.19, 19.91, 152.46` after **K**, over the table
        after **T**, and back to `65.19, 19.91, 152.46` after **J**.

      **The gate is 291 -> 298 pass / 0 fail**, seven checks added: four for
      the format, three for handedness. Written into `CLAUDE.md`.

## Done

All ten items, 2026-11-28. They are kept above, marked, rather than
moved here: the spec is read against the ticks (rule 11).
