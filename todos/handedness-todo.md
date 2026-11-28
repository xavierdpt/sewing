# A flattened panel is laid out face up — TODO

The working queue for its spec, [handedness-spec.md](handedness-spec.md). The
cycle is read the spec, pick the next item, add it on top here with an
identifier, do it, mark it done here, and reference it from the spec. An
identifier is never reused or renumbered.

---

## Open

**Opened and closed 2026-11-28**, from the user: *"fix the unfixed defects"*.

- [x] **1. State the rule and enforce it. DONE 2026-11-28.** `alignPanel`
      (`app/js/panels.js`) now decides handedness instead of inheriting it: a
      triangle whose stored normal points outward must have positive signed
      area in the flattened copy, and a panel that disagrees is mirrored in
      `x` alone — after the rotation and the up-flip, so neither is undone.
      *Acceptance:* the spec's §4 criterion 1.

- [x] **2. Expose the invariant so the gate can assert it. DONE 2026-11-28.**
      `panelHandedness(asm, flat)` returns the fraction of a panel's triangles
      that agree with the rule. It is 1 or 0 and never between, because
      flattening is rigid: a panel cannot mirror one triangle without
      mirroring all of them. Exporting it means the gate checks the property
      rather than trusting that the function was called.

- [x] **3. Make the check non-vacuous. DONE 2026-11-28.** The first version
      asserted only that every gore comes out at 1, which it did **before and
      after** reversing every triangle's winding — so it could not fail and
      proved nothing. Measuring either side of `alignPanel` showed what is
      really happening:

      | shell | out of `flatten` | after `alignPanel` |
      |---|---|---|
      | as built | `0 0 0 0 0 0 0 0` | `1 1 1 1 1 1 1 1` |
      | every triangle reversed | `1 1 1 1 1 1 1 1` | `1 1 1 1 1 1 1 1` |

      So the rule corrects one case and leaves the other — which is what
      enforcement looks like, and what the gate now asserts in two checks.
      *Acceptance:* the spec's §4 criterion 2.

- [x] **4. Say what it changes. DONE 2026-11-28.** `flatten` emits these gores
      mirrored, and nothing turned them over before, so **the pattern this now
      produces is the mirror of the one it produced this morning**. Every
      length, area, seam and point count is identical — a reflection is an
      isometry — and what changed is which face of the piece the drawing
      shows. Recorded in the spec's §3 as a choice of convention rather than a
      repair, since a pattern piece is conventionally drawn with the fabric's
      right side up and the garment's right side is its outside.
      *Acceptance:* the spec's §4 criteria 3 and 4.

## Done

All four items, 2026-11-28, marked above rather than moved here (rule 11).
