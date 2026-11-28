# A face-up piece is laid onto the body face out — TODO

The working queue for its spec,
[arrange-handedness-spec.md](arrange-handedness-spec.md). The cycle is read the
spec, pick the next item, add it on top here with an identifier, do it, mark it
done here, and reference it from the spec. An identifier is never reused or
renumbered.

---

## Open

**Opened 2026-11-28**, from the user: *"after 'try the current pattern on', it
looks fine, but after 'J' the pieces are flipped, so W doesn't work well."*

- [x] **1. Measure it, and find out which half is wrong. DONE 2026-11-28.**
      Driven on the page and reproduced headlessly: all 576 triangles of all 8
      gores reverse orientation from `(u, v)` to `(x, y)`, `layOut` starts the
      296 stitches a mean of 28.93 cm apart, and the same arrangement with
      every piece flipped starts them 9.45 cm apart. The cause is
      [handedness-spec.md](handedness-spec.md)'s deliberate face-up convention,
      closed earlier the same day, which `app/js/arrange.js` was never told
      about — not a defect in the unfold. Recorded as the spec's §1, §2 and §3.

- [x] **2. The predicate, exported and asserted. DONE 2026-11-28.** A function in
      `app/js/panels.js`, beside `panelHandedness`, that answers whether a
      panel's `(u, v) → (x, y)` map reverses orientation: per-triangle
      Jacobian sign, `u` unwrapped about the panel's circular mean, and no
      answer for a panel whose points carry no `uv`. The gate asserts it
      returns reversed for all 8 bodice gores and preserved for all 4 skirt
      panels — the two cases that must not be treated alike.

      `panelUVReversed(panel)` answers from the **finished piece**, not from
      the shell: a panel of an exported pattern carries its points' `uv` and
      nothing else, and that is all `layOut` has when it decides which way
      round to lay a piece down. It returns the reversed fraction, so `1 1 1 1
      1 1 1 1` for the gores and `0 0 0 0` for the skirt, and `null` where the
      question does not apply.
      *Acceptance:* the spec's §6 criteria 1 and 2.

- [x] **3. Flip at the default placement. DONE 2026-11-28.** `defaultPlacements`
      (`app/js/arrange.js`) sets `flip: true` for a panel the predicate calls
      reversed, and leaves `flip: false` otherwise. Not in `placePanel`: `flip`
      is a field a person edits with `F` and `M`, and the default placement is
      where the starting arrangement belongs (the spec's §4.2).
      *Acceptance:* the spec's §6 criteria 3 and 4.

- [~] **4. Drive J and W on the page. PARTLY DONE 2026-11-28.** A freshly drafted 8-gore bodice, **J**
      then **W**, on the repository copy and then on the served container after
      a rebuild and restart (rule 12). Report both, and say which is which.
      Today the pass never reports a finished sewing; the item is done when 8
      of 8 seams close and the widest remaining gap is a number in the report.

      **The arrangement is verified on both artifacts and agrees**: J gives 296
      stitches at a mean gap of 9.33 cm on the served container, p90 16.36, and
      9.45 cm mean headless, against 28.93 before. **W now sews** where it
      previously took up 0.00 cm in 25 s: one press takes up 23.5 cm of 39.8
      and stops at 16.3 cm, and further presses converge — 15.9, 15.1, 10.4 cm,
      widest gap 17.44 -> 11.46.

      **It does not close 8 of 8 in one pass**, and the item stays open for
      that reason. What is left is the shoulder band, y 33–36 cm, all 8 of the
      stitches over 18 cm on S03 and S07 — the spec's §5b defect, which is the
      single-cylinder wrap and not this pair's subject. The remaining work here
      is a re-drive once §5b has its own pair and that pair has landed.

      **A measurement note for whoever drives this next**, since it cost an
      hour: `tools/viewshot.py --frames N` pumps **after** every `--eval` has
      run, and `withBusy` defers each action by 50 ms, so a J dispatched in one
      eval has not built its arrangement by the time the next eval runs — a W
      sent then arms nothing and reports nothing, which looks exactly like a
      broken W. Timers do not fire inside a `__pump`, so a `setTimeout` chain
      inside a single eval does not work either. What works is one action per
      `--eval` with a `__pump(300)` eval between them as the delay: that is
      long enough for the deferred work to run, and the pumps are what advance
      the wasm pass, since headless Chrome never fires `requestAnimationFrame`.
      Three drives were discarded before this was understood, two of them
      reported here as "W stalls" when W had never started.
      *Acceptance:* the spec's §6 criteria 5 and 6.

- [x] **5. The gate. DONE 2026-11-28.** `node test/run.mjs`:
      **304 pass / 0 fail**, `ALL CHECKS PASSED`, from 298 before — the six
      checks of item 2 and 3, and `check(` calls 269 -> 275. `CLAUDE.md`'s
      recorded count is updated with it.
      *Acceptance:* the spec's §6 criterion 7.

- [x] **6. Correct the documents and the tree. DONE 2026-11-28.** Done with
      item 1 rather than with the fix, because all three were false as soon as
      the measurement existed (rule 10 corrects on the spot).
      [handedness-spec.md](handedness-spec.md) now says its §4 criterion 4 did
      not cover the arrangement, and points here. In the tree, `How a pattern
      is unfolded from the body` (id 19) said *"nothing in the repository is
      exposed today"* and now records which consumer was exposed and the skirt's
      opposite convention; `covers: which band of the body a pattern is drafted
      over` (id 22) offered **J** as the route to a simulated garment and now
      says that route is broken for the pattern it drafts, with what to do
      instead. Both through an editing session, over the snapshot
      `before-arrange-handedness-corrections`.
      *Acceptance:* the spec's §6 criterion 8.

## Done

Items 1, 2, 3, 5 and 6, 2026-11-28, marked above rather than moved here
(rule 11). Item 4 is the page drive, and is the one still open.

- [ ] **7. Open the pair for the single-cylinder wrap.** The spec's §5b: every
      piece is rolled onto one cylinder of radius `rMax + standoffCm`, 25.0 cm
      here, so stations are 19.63 cm of arc apart while the gores are 6.4–10.4
      cm wide at the top — 67.6 cm of cloth spread around a 157.1 cm ring. A
      wrap whose radius follows the band is a change to `placePanel`'s model,
      so it is its own `<subject>-spec.md` + `-todo.md` (rule 11), not an item
      here. This item is the writing of that pair, and it is what criterion 5
      is waiting on.
