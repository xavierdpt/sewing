# A face-up piece is laid onto the body face out — SPEC

Paired with [arrange-handedness-todo.md](arrange-handedness-todo.md), which is
its queue (rule 11). This document holds the requirement and the resolved
questions; the todo holds the work they imply.

## 0. The premise

**From the user, 2026-11-28:** *"after 'try the current pattern on', it looks
fine, but after 'J' the pieces are flipped, so W doesn't work well."*

Measured the same day and true: a pattern drafted from the body band — the
`pattern` folder's gores, the only thing `covers` drafts — is laid out by **J**
back-to-front, every piece of it, and the seams it leaves cannot be sewn shut
because each seam's two sides land about a quarter-turn apart on the cylinder.

This is **not** a defect in the unfold. It is the arrangement half of
[handedness-spec.md](handedness-spec.md), which was closed earlier the same day
and which deliberately changed the convention the pieces are drawn in.
`app/js/arrange.js` was never told.

## 1. The measurement

Driven on the real page (rule 9) with `python3 tools/viewshot.py`, and then
reproduced headlessly against the pattern `tools/make_pattern.mjs` writes, both
2026-11-28, 8 gores, 36 rows.

**What the page says.** `re-draft for this body`, then **J**:

> 8 pieces laid out around the body, all selected. 296 stitches waiting on 8
> seams and no darts; the widest is **38.7 cm** open.

Pressing **W** then starts the wasm feed and the pass never reports a finished
sewing — twice, at a 900-frame and a 3000-frame budget with 40 s allowed. It
stops "when the seams stop getting closer", and these seams stop getting
closer early. The skirt, for comparison, closes 4 of 4 seams to 0.21 cm in
about 4 s.

**Why 38.7 cm.** For every one of the **576 triangles of all 8 gores**, the map
from the body's `(u, v)` to the piece's `(x, y)` **reverses orientation** —
`corr(u, x) = -0.96 … -0.98`, `corr(v, y) = +0.99`. `placePanel`
(`app/js/arrange.js`) sends pattern `+x` to increasing `u`, by design and in
its own comment, so each gore is laid mirrored **within its own station span**.
Gore `k` occupies the body's `u` interval `[k/8, (k+1)/8]` either way, but
reversed, so the seam edge that should meet its neighbour ends up at the far
side of the piece — a quarter of the arrangement circumference away. At the
25 cm standoff radius that circumference is 157.1 cm, and a quarter of it is
39 cm.

**The gap, and the gap with the pieces flipped.** `layOut` on that pattern, and
then the same arrangement with `flip` toggled on every placement:

| arrangement | stitches | mean gap | max gap |
|---|---|---|---|
| as **J** lays it | 296 | **28.93 cm** | 32.98 cm |
| every piece flipped | 296 | **9.45 cm** | 19.14 cm |

9.45 cm is not zero and is not meant to be: the pieces are rolled onto a
cylinder 25 cm in radius while the band they were cut from tapers, and closing
that remainder is exactly what **W** is for. 28.93 cm is not something **W**
can close.

## 2. Why the try-on path looks fine

`sew` (`app/js/patternio.js`) never reads `uv`. It splits each panel's outline
at its highest and lowest point into a left chain and a right chain — by mean
`x`, so a mirrored piece simply swaps which chain it calls left — and sends the
chains to successive stations in panel order. It reconstructs the tube from the
pieces' **order**, so handedness cannot reach it.

`layOut` is the opposite: it reads each panel's own `uv` for its station
(`panelStation`) and its height (`panelTopY`), and then maps pattern `x` onto
`u` through the cylinder. It is the only path in the project that depends on
the handedness of a flattened piece, which is why it is the only one the
convention change broke.

## 3. What went wrong in the process

[handedness-spec.md](handedness-spec.md) §3 states plainly that *"the pattern
this now produces is the mirror of the one it produced this morning"*, and its
§4 criterion 4 is *"the pattern is otherwise unchanged: 8 panels, 8 seams, the
same areas"*. Both are true. Neither asks whether anything **downstream of the
pattern** reads the handedness it had just reversed, and **J** was not driven
after that change — so a convention was changed in `panels.js` and the one
consumer that depends on it was left behind. That spec is corrected to say so
(rule 10); this is the shape of rule 9 one level up, as rule 7's lesson is:
specifying the convention and omitting its consumers.

## 4. The resolved questions

1. **Is the unfold reverted?** *No.* The gores are drawn face up on purpose —
   a pattern piece is conventionally drawn with the fabric's right side up, and
   the garment's right side is its outside
   ([handedness-spec.md](handedness-spec.md) §2–3). Reverting it would restore
   mirrored printed pieces, which is the defect that pair was opened to fix.
   **A piece drawn face up is laid onto the body face out, and the turn belongs
   to the arrangement.**
2. **Where does the turn go — `placePanel` or `defaultPlacements`?**
   *`defaultPlacements`.* `placePanel` is the rigid map a person then edits by
   hand with `M`, `F`, the arrow keys and the rest (`TRANSFORMS`), and `flip`
   is one of the fields they edit. Putting the turn in `placePanel` would make
   `flip: false` mean "flipped" and take the field away from the person;
   putting it in the default placement makes it the starting arrangement, which
   is what it is. `M` still mirrors from there.
3. **Can it be unconditional?** **No, and this is the trap.** Measured
   2026-11-28, same method: the flared skirt's 4 panels are
   orientation-**preserving**, `0 of 280` triangles reversed per panel, against
   `72 of 72` for every bodice gore. `flaredSkirtPattern`
   (`app/js/skirt.js`) builds its pieces directly and never passes through
   `alignPanel`, so the convention never reached it. **J** on a skirt works
   today (76 stitches, 16.9 cm of gap, 4 of 4 seams closed to 0.21 cm), and an
   unconditional flip would break it exactly as the gores are broken now.
4. **So what is the predicate?** The sign of the `(u, v) → (x, y)` Jacobian of
   the panel's own triangles, computed with `u` unwrapped about the panel's
   circular mean. It is well defined for any panel whose points carry `uv`, it
   is uniform across a panel because flattening is rigid, and it separates the
   two cases without a flag: `72/72` reversed for a gore, `0/280` for a skirt
   panel. A panel with no `uv` is not flipped — `panelStation` already falls
   back to `pi/nPanels` for it, and there is nothing to be consistent with.
   Unwrapping matters: a gore straddling `u = 0` regressed across the wrap
   inverts the sign, which is the same mistake
   [19-todo.md](19-todo.md) records against the first handedness reading.
5. **Is this a new pair rather than an item on the handedness queue?** *A new
   pair.* The handedness pair's subject is how a piece is **drawn**, and it is
   closed with all four items marked; this is how a piece is **placed**, in a
   different module, and it is a change to behaviour someone presses. Rule 11's
   "something new gets a new pair" covers it, and the handedness spec gets a
   pointer rather than a reopened item.

## 5. Named, not fixed

Two things this measurement turned up that are **not** in scope here, written
down rather than worked around (rule 10):

- **The skirt pattern is drawn to the opposite convention from the gores.**
  `flaredSkirtPattern` emits orientation-preserving panels, so a printed skirt
  SVG shows the pieces face **down** while a printed bodice SVG shows them face
  up. Both are in `patternSVG` at true scale, and nothing on the drawing says
  which way up its pieces are. Entry points: `flaredSkirtPattern`
  (`app/js/skirt.js`), which does not call `alignPanel`, and
  `panelHandedness` (`app/js/panels.js`), which is the predicate that would
  catch it. Fixing it means re-measuring every skirt figure in the repository,
  which is its own pair.
- **Nothing warns that a seam cannot be sewn.** `layOut` reports *"the widest
  is 38.7 cm open"* and **W** starts a 9.7 s pass regardless; the comment at
  `assemble.js:114` already names the symptom — *"lay one in back to front and
  its stitches cross each other in an X instead of running parallel"* — and
  the code never checks for it. A stitch set whose mean gap is a quarter of the
  arrangement circumference is a mis-arrangement, not a sewing job, and saying
  so before the pass is cheaper than watching it stall.

## 5b. The second defect this uncovered: one cylinder for every height

Fixing the handedness made a smaller error visible, reported by the user the
same day as *"the bottom is correct, but some are not correct at the top"*, and
guessed by them as *"some gores skip 2 around the shoulders"*. The pairing does
not skip — stitches come from shared pattern vertices — but the placement
spreads the tops far enough that it reads that way.

`defaultPlacements` wraps every piece onto **one cylinder**, radius `rMax +
standoffCm`, which is 25.0 cm for this band: 157.1 cm of circumference, 19.63
cm of arc per station at 8 gores. The band's top edge is the neck ring, 38.7 cm
of girth against 97.9 at the low hip, so the gores are 6.4–10.4 cm wide at the
top and 12.1–14.8 at the bottom. Eight tops totalling 67.6 cm are spread around
a 157.1 cm ring, which leaves about 11 cm of hole at the top of each seam.

Measured on the served page, 2026-11-28, the gap by height band after **J**:

| height | stitches | median gap | worst |
|---|---|---|---|
| y ~ 40 cm | 12 | 5.8 cm | 32.0 cm |
| y ~ 30 cm | 50 | 10.4 cm | **39.8 cm** |
| y ~ 20 cm | 57 | 12.1 cm | 17.6 cm |
| y ~ 10 cm | 52 | 5.0 cm | 16.6 cm |
| y ~ 0 cm | 31 | 12.5 cm | 15.5 cm |
| y ~ -10 cm | 41 | 8.2 cm | 14.2 cm |
| y ~ -20 cm | 40 | 8.3 cm | 10.5 cm |
| y ~ -30 cm | 13 | 7.1 cm | 10.6 cm |

**All 8 stitches over 18 cm are at y 33.0–36.0 cm** — between the shoulder
landmark at 33.74 and the neck at 38.14 — and all 8 are on S03 (P2-P3) and S07
(P6-P7), the symmetric pair whose tops are the two narrowest. Nothing below
y = 30 exceeds 17.6 cm.

This is **not** the handedness and is **not fixed here** (rule 10, named). The
shape of a fix is a wrap whose radius follows the band — a cone or the body's
own girth at each height — in `placePanel`, which is the module's model of what
"rolled onto the cylinder" means and so is a change of substance, not a
parameter. It wants its own pair.

## 6. Acceptance

1. `defaultPlacements` returns `flip: true` for a panel whose `(u, v) → (x, y)`
   map reverses orientation, and `flip: false` for one that preserves it, with
   the predicate exported from `app/js/panels.js` beside `panelHandedness` so
   the gate can assert it rather than trust that it was called.
2. The gate asserts the predicate **does work**: the 8 bodice gores come out
   `flip: true` and the 4 skirt panels `flip: false`, in one check each. A
   check that cannot fail is not a check
   ([handedness-todo.md](handedness-todo.md) item 3).
3. `layOut` on the 8-gore bodice starts at a mean stitch gap of **≈9.45 cm**,
   not 28.93, and a max of ≈19.14 — the figures §1 measures for the flipped
   arrangement.
4. The skirt is **unchanged**: `layOut` on the 4-panel flared skirt gives the
   same 76 stitches and 16.9 cm of gap it gives today, to the figure.
5. Driven on the page (rule 9), not inferred: **J** then **W** on a freshly
   drafted 8-gore bodice closes **8 of 8 seams**, and the widest remaining gap
   is reported. Today the pass never finishes; the acceptance is that it does.

   **Met in part, 2026-11-28, and the shortfall is section 5b's defect, not
   this one.** Before: **W** sat at 39.78 cm of widest gap for 25 s and took up
   **0.00 cm** — the pass reported nothing and no seam closed. After: one press
   takes up 23.5 cm of the 39.8 and stops at *"as close as it gets: 16.3 cm
   still to take up — press W to carry on"*, widest gap 39.8 -> 17.44 cm.
   Pressing it again converges — 16.3, 15.9, 15.1, 10.4 cm, widest gap down to
   11.46 — so the seams do close progressively, but **not 8 of 8 in one pass**,
   and what is left is the shoulder band of section 5b. This criterion stays
   open against that pair rather than this one.
6. Measured on **both** artifacts, and the report says which is which: the
   repository copy under `tools/viewshot.py`'s own server, and the served page
   under `--url http://127.0.0.1:8777` after a rebuild and restart (rule 12,
   [served-page-spec.md](served-page-spec.md) §4).
7. `node test/run.mjs` green at its new count, recorded here and in
   `CLAUDE.md`. Before committing (rule 6).
8. [handedness-spec.md](handedness-spec.md) is corrected in the same turn
   (rule 10) to say that its §4 criterion 4 did not cover the arrangement, with
   a pointer here. The tree's `How a pattern is unfolded from the body` and
   `covers: which band of the body a pattern is drafted over` are corrected
   with it (rule 0): the first says *"nothing in the repository is exposed
   today"*, which §1 disproves.
