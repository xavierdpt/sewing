# A flattened panel is laid out face up — SPEC

Paired with [handedness-todo.md](handedness-todo.md) (rule 11).

## 0. The premise

**From the user, 2026-11-28:** *"fix the unfixed defects"*, of the two this
repository had just named but not repaired. This is the first.

Found while removing the standard-triangle library
([tile-library-spec.md](tile-library-spec.md) §3 item 7): the drafted pattern's
gores came out with **arbitrary handedness**. Four of the eight bodice gores
were mirrored relative to the other four — exactly congruent, pairwise
distances preserved to 0.000000000 cm, and the wrong piece once the fabric has
a right side.

## 1. Why it happened

`alignPanel` (`app/js/panels.js`) could not mirror a panel even in principle:
its rotation is a rotation, and its "flip" is `x -> -x, y -> -y`, which is a
180 degree turn. So a panel came out with whatever handedness `flatten`'s seed
triangle carried, and that came from the vertex order stored on the triangle —
which, while the tile library existed, came from `bestTile`'s best-fit
permutation. That permutation set includes **reflections**, so the handedness
of each gore was decided by which library tile happened to win a snap.

Removing the library made the output uniform but not correct-by-rule: every
triangle `buildGridShell` emits winds counter-clockwise in `(u,v)`, so the
panels agreed with each other by construction. **Agreement by construction is
not enforcement** — a panel source that wound its triangles the other way would
mirror its pieces silently, and nothing would notice.

## 2. The rule

**A panel is laid out as seen from outside the body.** A triangle whose stored
normal points outward appears counter-clockwise to a viewer outside the
surface, so its flattened copy must have positive signed area in the same
vertex order. Stated as a predicate: `sign(n · outward) === sign(area2D)`,
where `outward` is the radial direction from the body's axis — the same
reference `tileNormal` falls back to when it is given no surface.

`alignPanel` enforces it by mirroring in `x` alone, after the rotation and the
up-flip, so neither is undone.

## 3. What this changes in the output

**Every gore is mirrored relative to what the code produced before.** Measured
2026-11-28 on the 8-gore bodice: `flatten` emits all eight at handedness
**0** — mirrored, by the rule above — and `alignPanel` now turns all eight
over. Before this change nothing turned them over, so the pattern that came out
was the mirror of the pattern that comes out now.

Areas, seam counts, point counts and every length are unchanged; a reflection
is an isometry. What changed is which face of the piece the drawing shows.

This is a deliberate choice of convention and not a repair of a measurement: a
pattern piece is conventionally drawn as it lies with the fabric's right side
up, and the garment's right side is its outside.

## 4. Acceptance

1. `panelHandedness(asm, flat)` is exported from `app/js/panels.js` and returns
   1 for every gore of the drafted bodice.
2. The gate asserts it, and asserts that the rule is **doing work**: `flatten`
   emits the gores at 0 and `alignPanel` turns them over, while a shell whose
   triangles are wound the other way is emitted at 1 and left alone. A check
   that cannot fail is not a check.
3. `node test/run.mjs` is green at its new count, recorded here and in
   `CLAUDE.md`. Run before committing (rule 6).
4. The pattern is otherwise unchanged: 8 panels, 8 seams, the same areas.

**Criterion 4 did not cover the arrangement, and it should have.** It asks
whether the pattern changed and not whether anything downstream reads the
handedness this pair had just reversed. One thing does: `layOut` maps pattern
`+x` onto the body's `+u`, so from this change onwards **J** laid every gore
back-to-front and **W** could not close its seams — measured 2026-11-28, 296
stitches a mean of 28.93 cm apart where a flipped arrangement starts them 9.45
cm apart. The convention here is right and stands; the turn belongs to the
arrangement, and that is
[arrange-handedness-spec.md](arrange-handedness-spec.md).
