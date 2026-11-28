# Remove the tile library and the shell it builds — SPEC

Paired with [tile-library-todo.md](tile-library-todo.md) (rule 11).

## 0. The premise

**From the user, 2026-11-28:** *"Ok let's remove that"*, said of the tiled
shell after asking what "build a tiled shell" is for, what it is step two of,
whether the shell can be edited as pattern pieces, and what can be done with
its results.

The four answers are why. The shell is the project's founding idea — a garment
built from a library of standard triangles, snapped onto a surface and only
then unfolded — and the project left that idea for drafting cloth pattern
pieces and draping them. Tree node 8, "The standard-triangle library is
retired", recorded the premise as retired on 2026-11-26 and listed the code
that still serves it. This pair removes that code.

## 0b. How uncertainty is handled

**From the user, 2026-11-28:** *"If you find anything that you're not sure can
be removed, stay conservative."*

This governs every item in the queue and overrides the scope in §2.1 wherever
the two meet. A thing is removed when it has been **shown** to have no caller
outside the library — by grep over `app/`, `tools/`, `test/` and `sim/`, and
by driving the page. Anything else **stays, and is named in §6** for the user
to decide. A removal that turns out to be wrong is paid for by whoever next
presses a key that no longer works; a thing left in costs a listing in §6.

So the queue has two kinds of item: deletions, which carry their evidence, and
holds, which carry their doubt.

## 1. What the measurements said

Driven on the served page, 2026-11-28 (`tools/viewshot.py --url
http://127.0.0.1:8777`), and read out of the source the same day. The full
account is tree nodes 19 and 20.

- **The shell is not an input to anything.** `openTable` (**T**) calls
  `currentArrangePattern()`, which returns the loaded pattern or drafts a
  skirt; it never reads `asm`. Pressed with a 220-tile shell on screen, the
  table came up `4 pieces, 4 seams, 4 darts` — the default skirt, drafted from
  nothing.
- **The pattern path builds its own shell.** `patternJSON` calls
  `buildGridShell` a second time with `u: 1, cols: params.gores, rows:
  params.patternRows` and flattens that. Driving `re-draft for this body` left
  `asm.tiles.length` at 220 before and after.
- **The shell does not fit the body it is built on.** Six of its own HUD
  thresholds are in warning at the default `module u` of 2.0 cm: `fit rms /
  max` 1.10 / 4.18 cm, `corners inside body` 3.78 cm, `faces cutting in` 13
  tiles, `seam strain rms / max` 12.1 % / 62 %, `edge conflicts` 31.
- **Quantising improves only what it quantises.** **Q** after **R** moved seam
  strain rms 12.1 → 10.1 %, max 62 → 45 %, conflicts 31 → 14, and left `fit`,
  `corners inside body` and both defect figures unmoved.
- **The live path barely touches the library.** `Assembly.addTile` is called
  only from `lattice.js`; the whole garment path uses `addRawTile`. In
  `panels.js:171` the `byId[tl.tileId]` lookup is assigned and **never read** —
  the comment below it says to use the actual geometry instead.

## 2. The resolved questions

Put to the user and answered, 2026-11-28.

1. **How far does the removal go?** The whole tile library: `app/js/tiles.js`,
   `bestTile`, `quantize`, `growOntoSurface`, `Assembly.addTile`,
   `seedOnSurface`, `proposeVertex`, `attach`, `tileHistogram`, the
   `angleSums({nominal})` branch, the shell GUI folder, the **R**, **Q**, **S**
   and **G** keys, and the `tile` and `gore` colour modes. **`buildGridShell`
   survives**, rewritten onto `addRawTile`, because the pattern path is its
   real caller.
2. **Where do `vLo`, `vHi`, `ease` and `covers` go?** Into the `pattern`
   folder, next to `gores`, `patternRows` and the export buttons — what they
   actually drive once the shell is gone.
3. **What happens to the tile tests?** They go with the library. The gate's
   count drops from **312** — measured on the untouched tree, 2026-11-28, by
   [tile-library-todo.md](tile-library-todo.md) item 1, which also found that
   the 306 the documents asserted was six checks out of date. The new number
   is recorded in §5 and in `CLAUDE.md`'s command list, which states it.
4. **What happens to the retired document sections?** They are cut. **No
   history note and no history document** — the user, 2026-11-28: *"No history
   note, we have the git commit history for that."* `README.md`'s opening,
   `docs/01-geometry.md` §1–§2, `docs/04-software.md`'s shell section and
   `docs/05-physical-kit.md` lose the retired bodies and the superseded
   markers over them, rather than keeping a marker over stale text that reads
   as current (rule 10).
8. **A section number is an identifier, not an ordinal.** Asked whether cutting
   `01-geometry.md` §1–§2 should renumber §3–§10 and so break about sixteen
   citations, the user answered *"why do they have to go 1, 2, 3, and not 2, 7,
   11 for example?"* and then *"don't update the numbers, only delete."* So a
   deleted section leaves a gap: `01-geometry.md` runs 3–10 and
   `04-software.md` runs 1, 2, 3, 7, 8. This is rule 11's reasoning about todo
   items one level up — things are cited by identifier, so identifiers do not
   move — and it is why §2.4 turned out to be a local edit after all.
   Repairing a citation that points at *deleted* content is a different thing
   and was done (rule 10).

## 3. The open questions this raises

5. **`tools/sweep.mjs` and `tools/ease_sweep.mjs` are tile-shell
   instruments and stop running when the library goes.** `sweep.mjs` trades
   module size against "library quantisation error"; `ease_sweep.mjs` asks how
   much ease a shell of flat tiles needs, because a flat tile spanning a curved
   region sags `h^2/(8R)` and cuts in. Neither appears in `CLAUDE.md`'s command
   list. Both import `quantize`, so both break — but instruments live in the
   repository (rule 3) and the *question* `ease_sweep` asks survives the
   library, since `ease` still feeds the drafted pattern. **They are a hold,
   not a deletion** (§0b): §6 item H1.
7. **The flattened pattern's handedness was never controlled, and the
   removal fixed it.** `alignPanel` cannot mirror a panel — its rotation is a
   rotation and its "flip" is `x -> -x, y -> -y`, a 180 degree turn — so each
   panel inherited the handedness of `flatten`'s seed triangle, which came
   from `bestTile`'s best-fit permutation, and that includes reflections.
   Measured by the sign of the `uv -> xy` Jacobian on the 8-gore bodice,
   2026-11-28: **`+ + - - + + - -` before, 4 of 8 gores mirrored**; a mirrored
   piece is the wrong piece once the fabric has a right side. After
   [tile-library-todo.md](tile-library-todo.md) item 2 it is `+ + + + + + + +`,
   and that is by construction — the grid's four splittings all wind
   counter-clockwise in `(u,v)`.

   **So §5 criterion 3 is amended**, with the user's agreement (2026-11-28,
   "fix it inside item 2"): the drafted pattern is identical in panel count,
   seam count, point count and area to the cent, and its gores are
   **uniformly handed**, where four of them were mirrored before. Four gores
   move, exactly congruent, pairwise distances preserved to 0.000000000 cm.
   Nothing was added to `alignPanel` to achieve it; a normalisation was
   written, measured, and reverted as unnecessary.

   What is **not** fixed is that nothing *enforces* it. A panel source that
   wound its triangles the other way would mirror its pieces silently, and
   `alignPanel` is the function that would have to notice. Named, not solved
   (rule 10); the skirt path does not reach `flatten`, so nothing in the
   repository is exposed today.

6. **The "step one / step two" numbering goes with the shell.** Step two was
   the shell. `app/js/body.js:3`, `app/js/main.js:150` and the HUD line at
   `app/js/main.js:2349` (*"step one: the body. turn on shell or press T to try
   a pattern on"*) all state it, and the folder label `shell (step two)` is
   the other half. The HUD line must point at **K** and **T** instead.
   **Done 2026-11-28**, [tile-library-todo.md](tile-library-todo.md) item 5,
   which also found a fifth location no grep for "step" would reach: the
   on-screen key legend in `app/index.html`, still promising the four deleted
   keys. It was found by looking at a screenshot (rule 9).

## 4. What is not being removed

So that a later reader does not take this further than it went:

- `buildGridShell`, as a plain quad grid on `addRawTile`.
- `relax`, `settle` and the clearance reports in `app/js/relax.js`. `settle`
  takes its quantiser as a parameter, so it loses its callers' argument, not
  its body; it is left exactly as it is under §0b.
- `Assembly` itself, `addRawTile`, `angleDefects`, `edgeStrains`, `stats`,
  `toOBJ`, `toJSON`: the garment path's own machinery.
- The **E** OBJ export, which acts on whatever `asm` holds, garment included.

## 5. Acceptance

1. `app/js/tiles.js` is gone and nothing imports it; `grep -rn "tiles.js"` over
   `app/`, `tools/` and `test/` is empty. **Met 2026-11-28**, item 3.
2. The page loads with no error and the garment workflow is unchanged, driven
   on **both** copies and the report says which is which: the repository copy
   under `tools/viewshot.py`'s own server, and the **served** container after a
   rebuild and restart (rule 12). **K**, **T**, **J**, **W**, **X** reach the
   same figures as tree node 6 records for them.

   **Met 2026-11-28**, [tile-library-todo.md](tile-library-todo.md) item 8, with
   one amendment: the two copies agree on every geometric figure and on "no page
   error", but **node 6 is not the baseline it was written to be**. Its numbers
   were driven on 2026-11-26, before the body became a function of its
   measurements (`6d4e03f`, 2026-11-27), so the skirt is drafted to a different
   waist and the stitch count differs for that reason. The comparison that
   carries the criterion is repository against served, which is exact.
3. A pattern still drafts and still flattens: `re-draft for this body` gives 8
   panels on this body, and **T** puts them on the table. **Amended by §3 item
   7**: identical in panel count, seam count, point count and area, and
   uniformly handed where four gores were mirrored before. **Met 2026-11-28**
   by [tile-library-todo.md](tile-library-todo.md) item 2.
4. `node test/run.mjs` is green at its new count, and that count is written
   into `CLAUDE.md` and here. Run before committing (rule 6). **The baseline
   is 312 pass / 0 fail in 9 min 26 s**, item 1. **Met 2026-11-28 at 291 pass
   / 0 fail**, item 7: 21 checks went with the library.
5. Every document that describes the tile library is corrected in the same
   turn (rule 10): the four in §2.4, plus `CLAUDE.md`'s command list, and the
   knowledge tree's nodes 8, 19 and 20, which describe code that will no longer
   exist. **The documents were done 2026-11-28**, item 6; the tree is item 9.
6. **Nothing in §6 was removed**, and §6 is complete: anything the queue found
   and could not prove unused is listed there rather than deleted (§0b).
   **Met 2026-11-28**, item 10. All four holds stand untouched, and the two
   defects the work uncovered — unenforced handedness (§3 item 7) and the
   camera left over the cutting table (item 8) — are named here rather than
   fixed.

**All six criteria met, 2026-11-28**, by items 1 to 10. The gate moved from
**312 to 291 pass / 0 fail**; the drafted pattern is identical in panel count,
seam count, point count and area, and its gores are uniformly handed where four
of eight were mirrored; and the repository copy and the served container agree
on every geometric figure.

## 6. Holds — found, not removed, put to the user

Each of these is reachable from the library but **not proven dead**, so under
§0b it stays and is named here. None of them blocks the queue.

- **H1. `tools/sweep.mjs` and `tools/ease_sweep.mjs` — RESOLVED 2026-11-28.**
  They imported `quantize` and stopped running when it went. I left them broken
  and asked; the user: *"If it's broken, fix it."* **Both were fixed rather
  than deleted**, and the asking was the error — a broken instrument in the
  tree is not a decision to defer. See
  [tile-library-todo.md](tile-library-todo.md) item 11.
- **H2. `params.module` — RESOLVED 2026-11-28, removed.** It named the tile
  size, and the only thing still reading it was `exportOBJ`, for a filename
  (`bodice-shell-u2.obj`) that was wrong twice over: what **E** exports is
  usually a sewn garment, not a bodice shell, and no module sizes it. The OBJ
  is now named after what is in hand — `loadedName`, else `garment`, else
  `mesh` — and `Assembly.toOBJ`'s header reports the mesh's own cell size
  instead of "module u". `params.module` is gone.
- **H3. The saved format — RESOLVED 2026-11-28, and its limit written down.**
  `toJSON` writes `label` and `sides` and no `tileId`; `fromJSON` accepts a
  file that has `tileId` and no `sides`, and measures the sides from the
  vertices, which are in the file. Four gate checks hold it, and they state
  what **cannot** be recovered: an edge's target is the length the cloth was
  *cut* to, and the vertices are where it is *now*. Those agree only while the
  mesh is unstrained. So an old file of a fresh grid recovers its lengths
  **exactly (0.0e+0 cm)**, and an old file of a relaxed or draped mesh recovers
  the lengths it has, **0.54 cm from the ones it was cut to**. That is a real
  loss for old files of deformed meshes, and it is stated rather than
  glossed.
- **H4. The surviving prose — RESOLVED 2026-11-28, reworded not deleted.**
  `docs/01-geometry.md` §3–§10 and `docs/03-prior-art.md` kept speaking the
  library's vocabulary: "tile it with the library", "without leaving the
  library", "the library needs the 3-4-5 at two scales", "your tile library".
  The mathematics under those sentences is still true and still cited, so the
  sentences were reworded to stand without a catalogue — the closure rule
  reference became the property it names, adaptive sizing became a statement
  about halving a cell quartering its area, and the seam-allowance algebra
  became "a triangle with edges 3k, 4k, 5k". `03-prior-art.md` now says in two
  lines that it was written against the first premise and does not depend on
  it. Nothing was deleted; the one remaining mention is that note.

An item moves out of this list only when the user says so, and then it becomes
a numbered item in the todo, never a silent edit.
