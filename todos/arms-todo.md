# Shoulders, arms and forearms — TODO

The working queue for its spec, [arms-spec.md](arms-spec.md). The two are a
pair in `todos/` (rule 11): the spec holds the requirements and the resolved
questions, this document holds the work they imply.

**How this document is maintained.** The cycle is: read the spec, pick the next
item from it, add it **on top** here with an identifier, do it, mark it done
here, and reference it from the spec. Then read the spec again. An identifier is
never reused or renumbered once given, because code comments and the spec cite
it (`todos/arms-todo.md item 1`). Work that is not this spec's gets its own new
spec + todo pair, not an item here.

---

## Open

**Opened 2026-11-29**, from the user: shoulders, arms and forearms need to be a
real body mesh with real movement — the shoulder rising with the arm, the
forearm tapering to the wrist, the elbow growing longer round the outside when
bent, and the shoulders able to shrug. The spec's §1 is what exists, §2 the five
targets, §4 the missing parameters and §7 the seven questions only the user can
settle.

- [x] **10. Couple the shoulder ring to the arm raise, and give it a shrug.
      DONE 2026-11-29.** Spec §7i. **T2 and T5 both deliver.** `shoulderRaise`
      is the shrug; `scapularRise` is the share of an arm raise the girdle
      carries, linear in `armRaise` because a constant 2:1 scapulohumeral ratio
      implies that. The joint follows for free — item 7 made it a surface
      point, so nothing new had to be wired to move it.

      **The round trip is safe by construction, not by luck.** The lift is zero
      at the neck ring and on the centre-back line, which is exactly where
      `neckCircumference` and `backLength` are taken, so both read 36.020 and
      41.000 at every setting, to 1e-6. Three gate checks assert it.

      **The ceiling is the finding, and it was measured before the code was
      written** — the discipline §7h ends on. The side meridian stops being
      monotone between **+1.25 and +1.50 cm** of lift, and `vOfY` inverts y to
      v, so a fold makes that function meaningless. There are **2.14 cm**
      between the shoulder ring and the neck ring for a shrug to live in. The
      lift is clamped to 0.55 of the gap (−5.50 to **+1.18** cm) and an ask
      beyond it goes into `unmet`, which the HUD already shows.
      `scapularRise` is 1.0 and not the ~2 cm a real shoulder rises **because
      the body cannot express 2 cm** — the branch-point limit of tree node 41,
      and an argument for D1 rather than a constant to tune.

      **Downstream (§7e):** the five poses whose armscye moved are the five
      with an arm raised past rest — *Arms overhead* 42.2 → 37.7 cm — and the
      other six are identical to the millimetre. Gate **333 PASS, 0 FAIL** (+9).

- [x] **10b. Check the inside/outside claim with a second method. DONE
      2026-11-29.** Prompted by the user asking whether the results of these
      experiments are trusted. Spec **§7h**. `tools/arms.mjs` gained a level-set
      column, so its inside/outside readings now carry two unrelated methods
      instead of one that `app/js/cloth.js:2588` calls unreliable and that
      `docs/11-cloth.md` records misreading points **beside a shoulder** by
      1–2 cm — the exact geometry item 2's claim was about.

      **The finding held**: the old joint reads +1.23 cm outside by
      nearest-sample and **+1.25 by the level set** in *Slouched*. **Two
      published numbers did not.** *Reach across* was given as 0.03 cm outside,
      below that method's resolution, and is **0.27 cm** by the field; and
      *"poses with the joint outside the body: 2 → 0"* is **false** — the field
      puts the new joint marginally outside in **all eleven**, by 0.02 to
      0.20 cm. The true claim is that it sits on the skin to within 0.06 cm
      where it stood 1.25 cm off. Spec §1.4's table and tree node 39 corrected.

      The sign test itself was wrong: nine poses disagree on which side while
      agreeing the joint is within 0.03 cm of the surface, which is two
      instruments agreeing a quantity is zero. The tool prints both columns and
      no verdict. The sweeps skip the field, which they do not use, so the run
      stays under a minute.

- [x] **9. A tapered, jointed arm. DONE 2026-11-29.** Spec §7g. **Three**
      segments per side, not two: one capsule cannot taper, and two cannot
      express the forearm's own maximum, which sits between the wrist and the
      elbow rather than at either end. Four stations, each from its own
      measurement — `upperArmGirth` 28, `elbowGirth` 25, `forearmGirth` 26,
      `wristGirth` 16 cm, over `shoulderToElbow` 33 and `shoulderToWrist` 57.
      `elbowFlex` defaults to 0, so every predefined pose is the straight arm
      it always was (D4).

      **T3 is delivered**, and the user's three statements are gate checks: the
      girth reaches a maximum before the elbow, dips at the elbow, is smaller
      towards the hand. **T4 is now a number**: bending to 90° lengthens the
      path over the outside of the elbow by **6.33 cm** against the 6.25 that
      `r·θ` predicts, and to 9.45 at 135°. That is **+11 %** where skin does
      **+44 %** (spec §5.4) — the kinematic half of T4, not the material half,
      and the gap is now measured.

      Also closed: **§1.4's second fault**. The arm girths went into the
      `MEASUREMENTS` table (D6), so `upperArmGirth` derives **[14, 50.4]**
      where the arms dialog had a hand-written `15, 60`. The arms dialog keeps
      the angles and the switches, which are not measurements.

      Consumers updated for the taper: `closestArm` interpolates the radius as
      `closestLeg` already did, `armMesh` draws tapered tubes capped only at
      the shoulder and the wrist, `armscye` picks the **upper arm** explicitly
      so the armhole cannot depend on `elbowFlex`, and `sdf.js` passes `rA`/`rB`
      — which it already supported, because the legs needed it.

      **The instrument was wrong first, again.** The T4 table initially
      reported the outer and inner paths as exactly equal with the gain falling
      past 90°: it rebuilt the offset direction per segment from the global +z
      and crossed the joint with a chord. The outward side has to be taken in
      the **bend plane**, and a path over a joint follows the capsule's **arc**.
      `r·θ` is in the table as the independent prediction the measurement has
      to agree with — §7e's lesson applied rather than re-learned.

      **Downstream check (§7e):** `tools/poses.mjs` moved the armscye by at
      most 0.7 cm across the eleven poses. Gate **324 PASS, 0 FAIL** (+13).
      Container rebuilt and the served page driven through the real control
      (rule 9): setting *elbow bend* to 100° pulls the wrist from 57 cm to
      **37.3 cm** from the shoulder, and all six new measurement rows are in
      the measurements dialog.

- [x] **8. Put the arm into the measurement round trip. DONE 2026-11-29.** `measure()` reported the torso and the legs and **not one arm
      dimension**, so every arm number was unverified by construction (spec
      §4.4 item 3). Three rows added: `shoulderLength` (M14, the surface arc at
      the side from the shoulder joint up to the nape's ring), `upperArmGirth`
      (M17 round trip), `armLength` (the `0.19 * height` the capsule actually
      uses, reported so the gap against M15's ~59 cm is visible rather than
      buried). `shoulderJointV()` is now shared between `shoulderJoints()` and
      `measure()`, so the seam is measured to the point the arm really hangs
      from. Five checks in the gate.

      **It corroborates independently.** The default EU 38 body reads
      **13.53 cm** of shoulder seam, and the bilingual sheet behind tree node 30
      gives M14 on a size 36 as *about 13.6 cm* — a figure recorded before this
      row existed. It also responds correctly: `backWidth` 30 → 40 gives
      11.08 → 16.03 cm, and *Very Sloping Shoulders* lengthens it from 13.53 to
      14.46.

      Gate **311 PASS, 0 FAIL** (+6). Served page rebuilt and driven (rule 12):
      it reports the same three numbers.

- [x] **7. Make the shoulder joint follow the torso. DONE 2026-11-29.** Spec
      §1.4, and §7e for the version that was nearly shipped instead. The joint
      is now the surface point at a fixed `(u, v)` — the same one the armscye
      walk starts from — so it carries `rotation`, `lateralShift`, `posture`
      and `shoulderDrop` without reading any of them. `shoulderDrop` is no
      longer subtracted by hand, because it now arrives through `point()` and
      doing both would double-count it; the instrument was extended with a
      `shoulderDrop` sweep first, precisely to catch that.

      **Measured, against the item 2 baseline.** `rotation` 0 → 20°: the joint
      moved 0.00 cm before and **6.32** after, against 6.35 of surface.
      Worst joint-to-surface gap: `lateralShift` 13.94 → **0.93**,
      `shoulderDrop` 4.25 → **1.40**, *Slouched* 5.12 → **0.22**. Poses with
      the joint outside the body: 2 → **0**.

      **The armscye moved, and only where it should have.** Nine poses shifted
      about a centimetre. The two that moved more are the two the measurement
      had called broken: *Reach across* 54.7 → 59.9, because the root now
      follows the torso's 9° of twist, and *Slouched* 41.1 → 47.7, because the
      root used to float 1.23 cm outside the body and made the armhole read
      smaller than it is. `docs/10-body.md` §6 corrected in the same turn
      (rule 10), as was tree node 39.

      **The first fix was wrong and nearly shipped.** It used
      `vOfY(heights.shoulder - 1.5 * hf)`, improved every number in
      `tools/arms.mjs`, and opened the *Slouched* armscye to **73.6 cm**. `yj`
      is 34.50 cm in every pose but its *v* is not, because Round Shoulders
      brings the neck ring down 1.2 cm. **Pin to a ring, not to a height** —
      `SHOULDER_JOINT_V`, 0.172 of the shoulder-to-neck span, which is where
      the old formula put it on the default body. Caught only because
      `tools/poses.mjs` was run as well: a fix verified by the instrument it
      was designed against is not verified.

- [x] **5. A volume constraint in the solver, with no caller. DONE
      2026-11-29.** Spec §7a step 2, and §7d is what it found. Built in
      `src/sewcloth` — **its own git repository**, since `src/` is ignored
      here — at commit `7c119a6`. `sc_set_faces`, `sc_set_volume`, `sc_volume`,
      `sc_volume_residual`, a `volume` capability flag, and
      `test/test_volume.c` in that repo's suite.

      **The solver had no face topology at all** — springs, hinges and stitches
      all work from edges — so faces had to come first. Found in the first ten
      minutes; a caller would have found it late.

      **It works and it does not fight the limiter.** A cube squashed 1000 → 600
      cm³ recovers to 1000.009 with no limit, 991 at 30 %, **665 at the woven
      6.1 %** — and the strain residual is **0.00000 in every case**. The two
      coexist; the volume yields. All eight existing native tests are
      **byte-identical** to their pre-change output, and faces-without-a-target
      leaves positions bit-identical to no faces at all.

      **The finding that changes option (e):** at the woven limit the envelope
      recovers **16 % of the volume it lost**, so a body envelope cannot use the
      fabric's strain ceiling. Skin runs to +44 % at the elbow (spec §5.4)
      against `maxStrain` 0.061 for cotton poplin — wrong by a factor of seven.
      That is what §7a's staging existed to discover before a body was built on
      it.

      **One fault, caught by the test and not by a caller.**
      `sc_volume_residual` first measured inside the projection, before the
      strain limiter ran: −0.057 where the end-of-step shortfall was −0.335.
      Now taken once the substeps are done. The readout was wrong, not the
      constraint, and every later decision would have been made from the
      readout.

      **Not wired, on purpose.** The four functions are absent from
      `build.sh`'s `EXPORTED_FUNCTIONS` lists, with a comment saying so, and the
      wasm was not rebuilt — **the served page is bit-identical to before**.
      Exporting them and handing a caller a closed body mesh is item 6, named
      separately because rule 9's cost is a queue item that specified a
      capability and omitted the step that makes something call it.

- [x] **2. An instrument for the shoulder and the arm root. DONE 2026-11-29**,
      scoped to the one thing the spec had left unmeasured. `tools/arms.mjs`:
      the joint centre per pose, its distance to the shoulder-ring point at its
      own height and side, how far it sits under the nearest surface, and a
      sweep of the two fields it ignores. **Nothing existing was touched** — one
      new file under `tools/`, imported by nothing.

      Deliberately narrower than this item's original description: the armscye
      circumference is already printed by `tools/poses.mjs`, and the capsule
      endpoints answer no open question yet. Spec §1.4 holds the table.

      **The claim held, and was worse than written.** The joint is at
      `(-18.40, 34.50, 0.00)` in all eleven poses; `rotation` 0 → 20° moves the
      shoulder surface 6.32 cm and the joint 0.00 cm, about 1.6 cm per 5°,
      linearly. Two things reading the source had missed: the worst shipped pose
      is **Slouched at 5.12 cm**, not *Reach across* at 2.87, and its cause is
      **`posture`** — a third field §1.4 had not named; and in both of those
      poses the joint ends up **outside the body**, by 1.23 cm and 0.03 cm, so
      the arm is rooted in air rather than merely misplaced.

      **One column was not taken as a result.** The `lateralShift` sweep reports
      the surface moving 1.09 / 4.52 / 10.91 / 14.07 cm for shifts of 2 / 4 / 6 /
      8 cm — larger than the field itself and not linear, where the field's own
      profile is near zero at shoulder height. That looks like the generator
      re-solving rather than a displacement, which is
      `todos/body-measurements-spec.md` §2's fault in another field. Recorded in
      the spec as a question. **Not chased**, because it belongs to that pair,
      not this one.

      **Nothing was fixed.** `shoulderJoints()` is untouched: a fix changes the
      armscye, which changes every pattern drafted over it, and the baseline for
      judging it now exists where before it did not. Gate run because a new file
      under `tools/` is still code: see the commit.

- [x] **4. Record the swept-rings option, the shoulder treatments, the joint
      inference, and the lower body as future scope. DONE 2026-11-29.** Spec
      **§7b** and **§7c**, both as options and forward scope rather than
      decisions. §7a was also **moved**: it had been inserted between questions
      1 and 2 of §7, splitting that list, and now sits after it.

      What §7b settles. The sweep is the torso's own construction generalised
      from the vertical to a bone — `axesFor`, `superUnit`, `superPerimeter` and
      `monotone` are reusable unchanged, `point()` is not, and a sweep needs a
      **rotation-minimising** frame or the rings twist. The elbow dip is a sharp
      reversal of the kind that gave the shoulders Catmull-Rom flanges, so the
      monotone cubic is already the right interpolant. The three girth stations
      carry **incompatible ANSUR protocols** and each has to say which.

      The shoulder gets four treatments, cheapest first, with the structural
      reason it resists a sweep: `ENVELOPE_RINGS` is `['crotch', 'shoulder']`,
      the only two rings not solved to a girth and the only two branch points —
      tree node 41, written this session.

      Joint inference is an **existing capability with invented constants**:
      `shoulderJoints()`'s `1.12`, `−1.2` and `−1.5·hf` have no provenance, the
      same fault as §1.4's hand-written range. And the measurement sheet already
      holds the test, because **M15 is taken with the arm bent** — it measures
      the articulated chain, so M14/M15/M16 plus `longueur du dessous de bras`
      over-determine it. That is what makes an inferred joint checkable, and it
      matters because girths are met by construction: a wrong elbow would pass a
      girth round trip and fail M15.

      §7c records that the crotch, legs and knees get the same process later, in
      **their own pair** (rule 11), and the one consequence for now: build the
      sweep generically, not as an `armSweep()`. It also carries forward the two
      findings that pair would otherwise rediscover — the leg envelope was
      already tried and removed, and `legSpanAt` flags rather than reports past
      70° from vertical.

      No code changed and no tree node was written beyond node 41: the rest is
      proposals under consideration, and the field names come from the web,
      which is not a source for a node (rule 0). Committed on `master`.

- [x] **3. Record the bones-envelope-volume option. DONE 2026-11-29.** At the
      user's instruction — *"Ok, well that seems like an option, so record this
      as an option"* — spec **§7a**, and candidate **(e)** added to §7
      question 1, which now has five. **Recorded as an option, not as a
      decision**: nothing is queued for it.

      What the section settles, so it is not re-derived: the three ingredients
      map to pinning constraints, a strain-limited membrane and a global volume
      constraint; the first two **exist** (`sc_set_pinned`,
      `sc_set_strain_limit` with 6.1 % adopted from a tensile measurement) and
      the third is **absent from the whole project** —
      `grep -rn -i 'volume|pressure|incompress' app/js tools test src/sewcloth`
      returns nothing, 2026-11-29. So the missing piece is one constraint,
      `sc_set_volume` with an `sc_volume()` readout, of the same shape as the
      strain limiter.

      Two findings in it that were not in the question. **A simulated envelope
      does not lose the `(u, v)` annotation** — if it starts as the parametric
      grid, vertex ids carry `(u, v)` through any deformation, so `landmarkV`,
      `band()` and the exact gore unfold survive, which is what separates option
      (e) from (c) and (d) and which the tree's *The body is two
      representations* says is the property at stake. And **the inverse problem
      is the risk**, not the forward one: `build()` bisects rings against a
      virtual tape analytically, and with a solve in the loop what the person
      types is the measurement of the settled result, so the bisection acquires
      a solve per iteration at an unknown cost.

      No code changed and no tree node was written: the option is a proposal
      under consideration, and §7a's field names come from the web, which is not
      a source for a node (rule 0). Committed on `master`.

- [x] **1. Document the current state, the target, the parameters and the
      outside material. DONE 2026-11-29.** The spec, `todos/arms-spec.md`, in
      full: §1 the one-capsule arm and the ring-geometry shoulder as they stand,
      §2 the five targets T1–T5 each with the test that would settle it, §3 the
      nine parameters that exist, §4 the measurements and degrees of freedom
      that do not, §5 the online references, §6 what is installable here, §7 the
      open questions.

      Four things came out of it that were not in the question:

      - **`tools/poses.mjs` disagreed with `docs/10-body.md` §6.** The document
        carried a six-row table from before the measurement work of 2026-11-28,
        under the pose's old name *Rest (arms down)*, and every figure had
        moved: the armscye range is **41.1–54.7 cm**, not 39.0–54.3, and
        *Slouched* now reads **TOO SMALL — straining badly**, not *tight*.
        Corrected in the same turn with the fresh eleven-row run (rule 10).
      - **The arm root ignores the torso's own deformations** — `point()` applies
        `rotation` and `lateralShift`, `shoulderJoints()` reads neither, and the
        pose *Reach across* sets `rotation: 9`. Identified, not changed
        (rule 10); spec §1.4. **Read from the source, not measured** — item 2.
      - **`upperArmGirth` bypasses `measurementRanges()`** and carries a
        hand-written `15, 60` in the arms dialog: the exact fault
        `todos/body-measurements-spec.md` §3 removed from every other girth.
        Identified, not changed; spec §1.4 and §7 question 6.
      - **MakeHuman's core assets are CC0**, base mesh and morph targets
        included, with building a generator of one's own named as permitted.
        That is the one outside body model whose licence does not constrain this
        project, and the MHCLO format is a barycentric garment binding worth
        reading whatever is decided. Spec §5.1, §6.

      **No code changed**, so the gate was not re-run: the files touched are
      `todos/arms-spec.md`, `todos/arms-todo.md` and `docs/10-body.md` §6.
      Committed on `master` (rule 14).

      The tree gained one node: **Triangulated Garment System → Body, cloth and
      solvers → The body is generated from measurements → What a better arm
      would have to keep**, id **39**. No outside material went into it (rule 0:
      the web is not a source for a node) — the references live in the spec.

---

## Next

**The direction is decided** (spec §7, D1–D7, and §7f for the order). The limb
becomes swept rings along a bone chain; the envelope of option (e) is a later
deformation layer over that rest mesh, not the first thing built. Queued in the
order §7f gives, each step shippable on its own:

- ~~9. A two-segment arm~~ — done as **three** segments, below.
- **10. Couple the shoulder ring to `armRaise`** at the ≈2:1 scapulohumeral
  rhythm. **T2 and T5.** Independent of 9 and 11.
- **11. Replace the capsules with generic swept rings** over a bone chain —
  written generically, because §7c's crotch, legs and knees get the same
  construction. **T1.**
- **12. The envelope and volume layer** over that rest mesh. **T4**'s stretch.
  Needs a skin-like strain ceiling, not the fabric's 6.1 % (§7d).

- **6. Export the volume constraint to wasm and give it a closed body mesh.**
  The wiring item 5 deliberately left out: the four functions into both
  `EXPORTED_FUNCTIONS` lists, a rebuild of `build/sewcloth.mjs`, and a caller
  that hands the solver the faces of a body closed at neck and crotch. It
  changes what the page loads, so it needs the gate and rule 12's rebuild of
  the container. **Now ordered after 11**, not blocked: D1 puts the envelope
  after the swept rest mesh, so this is step 12's wiring.

## Next, and why it is next

**Item 2 is a measurement, not a decision**, because every one of the spec's
§7 questions is cheaper to answer with the gap between the arm root and the
shoulder surface on the table. The spec names no instrument that reports it, and
rule 3 says that is a tool in `tools/`, not a script — so item 2 is proposed
here and waits for the user:

- **2. An instrument for the shoulder and the arm root.** `tools/arms.mjs`:
  for each of the eleven poses, the shoulder joint centre, the closest point on
  the torso surface to it and the distance between them; the armscye's
  circumference and its centroid; the capsule's start and end. That is the
  table that says whether §1.4's first finding is 2 mm or 2 cm, and it is the
  baseline anything built afterwards is compared against (rule 6).

Everything past item 2 depends on **§7 question 1**, the representation. Nothing
is queued for it here, because choosing it is the user's (rule 0).
