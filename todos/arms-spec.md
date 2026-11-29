# Shoulders, arms and forearms — SPEC

Paired with [arms-todo.md](arms-todo.md), which is its queue (rule 11). This
document holds the requirements and the resolved questions; the todo holds the
work they imply.

## 0. The premise

**From the user, 2026-11-29:**

> *"The next step is to better support shoulders, arms and forearms. Currently,
> there are some cylinders that simulate arms, but we want to have an actual
> body mesh and better movements. For example, when moving the arms up, the
> shoulders move too. Also the diameter of the forearms it's smaller towards the
> hand, and the total length around the elbow is longer when the arm is bent.
> And shoulders can move up or down. That's a significant change, but generating
> mesh of human bodies exist in any 3D games, so that's common knowledge. We
> will follow the todo process. Start by documentating the current state of the
> application, the target, current parameters, missing parameters, and search
> online for references that can be used for this topic. Also search if any
> ubuntu packages, or blender models or libraries, or unity content exist that
> can be used to help us with that task."*

So this pair is about **the upper limb as a body part rather than as a
collider**. §1 is what exists, §2 what is being asked for, §3 the parameters the
form has today, §4 the ones it does not, §5–§6 the outside material, §7 the
questions only the user can settle.

This supersedes the closing line of `docs/10-body.md` §6, which named *trimming
the gores against the armscye loop* as the next piece of work on arms. That
remains work, and it is now downstream of this pair rather than ahead of it: an
armhole trimmed against a one-capsule arm would have to be re-cut the moment the
arm gains an elbow.

## 1. The current state

### 1.1 The torso is a surface; the limbs are not

`app/js/body.js` builds **one** analytic surface, `point(u, v)`: a stack of
superellipse rings from knee to neck, each bisected to its tape measurement and
lofted with a monotone cubic. Everything downstream depends on that being a
clean `(u, v)` tube — the drafting path, the armscye walk, the collider's
`closestPoint`, the 110×80 `mesh()`.

The arms and the legs are **not part of it**. They are analytic capsules, added
alongside, and the file says why in a comment at `app/js/body.js:993`: *"A full
skinned rig would buy animation this project has no use for; what it needs from
arms is an armhole and the ability to raise them and see what binds."*
`docs/10-body.md` §6 states the same position. **That is the position the user
is now revising**, and it is recorded here so the revision is a decision and not
an accident (rule 10).

### 1.2 What an arm is today, exactly

| | |
|---|---|
| shoulder joint | `shoulderJoints()`, `body.js:1177`. `y = heights.shoulder − 1.5·hf`, `x = ±(backWidth·1.12/2 − 1.2)`, `z = 0`. On the left side (`side < 0`) `shoulderDrop` is subtracted. |
| the arm | `armSegments()`, `body.js:1188`. **One capsule per side.** Radius `upperArmGirth / 2π` — 4.46 cm at the default 28 cm. Length **`0.19 · height`** — 31.9 cm on a 168 cm body. |
| its direction | from two angles only: `armRaise` (abduction, out from the side) and `armForward` (flexion, forward of the coronal plane). `d = [side·sin(raise)·cos(fwd), −cos(raise), sin(fwd)]`. |
| the mesh | `armMesh()`, `body.js:1260`: shaft plus two hemispherical caps, 20 radial × 14 along, **630 vertices for the pair** (measured on the page, tree node 13). |
| collision | `closestArm()` → `closestOnOffset()`, gated by `includeArms`. `app/js/cloth.js:563` picks it up as `hasLimbs`; `app/js/sdf.js:283` folds it into the signed field as a capsule union. |
| the armhole | `armscye(side)`, `body.js:1230`: 220 directions marched out from the joint's `(u, v)` by bisection, keeping the torso points within `margin = 1.0` cm of the capsule. **Found, not drawn.** |

So there is **no elbow, no forearm, no wrist, no hand, no taper, and no rotation
of the arm about its own axis.** The one capsule is an upper arm: at 59 cm the
French `longueur du bras` is nearly twice its 31.9 cm.

### 1.3 What the shoulder is today

The shoulder is **ring geometry, not a joint**. `H.shoulder = H.neck −
shoulderDropCm` (`body.js:537`) where `shoulderDropCm` is the `shoulderSlope`
category — four named drops, 3.0 / 4.4 / 5.8 / 7.2 cm (`SHOULDER_SLOPE`,
`body.js:51`) — and the ring's half-width is `backWidth · 1.12 / 2`, its
half-depth `0.95` of the chest ring's.

**Nothing about the torso surface responds to the arm.** `armRaise` moves the
capsule and leaves the ring stack untouched, by construction: the ring heights
are solved in `build()` from the tape measurements, and the pose angles are read
only in `armSegments()`. The user's *"when moving the arms up, the shoulders move
too"* is therefore **absent, not broken** — there is no code path it could take.

### 1.4 Two things read from the source that do not fit, and are not changed (rule 10)

- **The arm root ignored the torso's own deformations. FIXED 2026-11-29**,
  `todos/arms-todo.md` item 7, after being measured by item 2. `point()` twists
  the surface by `rotation` and shifts it by `lateralShift`, and
  `shoulderJoints()` read neither: the joint sat at `(-18.40, 34.50, 0.00)` in
  **all eleven poses**, `rotation` 0 -> 20° moved the surface 6.32 cm and the
  joint 0.00, and in *Slouched* and *Reach across* the joint ended up **outside
  the body**, by 1.23 cm and 0.03 cm — an arm rooted in air. The cause of the
  worst case was `posture`, a third field this entry had not named.

  The joint is now **taken from the surface**, at the same `(u, v)` the armscye
  walk starts from, so it carries every field `point()` applies and cannot fall
  behind again. Measured after:

  | | before | after |
  |---|---|---|
  | `rotation` 0 → 20°, joint moved | 0.00 cm | **6.32 cm** (surface: 6.35) |
  | `lateralShift` 0 → 8, worst joint-to-surface | 13.94 cm | **0.93 cm** |
  | `shoulderDrop` 0 → 8, worst joint-to-surface | 4.25 cm | **1.40 cm** |
  | *Slouched*, joint-to-surface | 5.12 cm | **0.22 cm** |
  | *Slouched*, how far outside the body | 1.23 cm | **on the skin** |

  §7e records the fix that was nearly shipped instead, and **§7h corrects the
  last row of this table**, which was wrong as first written: it said *poses
  with the joint outside the body, 2 → 0*, and the level set says the joint is
  marginally outside in all eleven.

- **`upperArmGirth` bypassed the derived ranges. FIXED 2026-11-29** by item 9,
  which moved it into the `MEASUREMENTS` table with the other arm girths (D6);
  `measurementRanges()` now derives it as **[14, 50.4]** where the arms dialog
  had a hand-written `15, 60`. The paragraph below is what it was.

  Every other girth gets its
  bounds from `measurementRanges()` (`body.js:287`), derived from `SIZE_CHART`.
  `upperArmGirth` is not in the `MEASUREMENTS` table (`main.js:2508`) and not in
  `SIZE_CHART.keys`; it lives in the arms dialog with a **hand-written `15, 60`**
  (`main.js:2619`) — the exact kind of invented bound that
  `todos/body-measurements-spec.md` §3 removed everywhere else. Every arm
  measurement added by this work would inherit that fault if it is added in the
  same place.

### 1.5 What the arms are measured by today

`node tools/poses.mjs`, re-run 2026-11-29 — eleven poses, and the only
instrument that reports on arms. The run is in `docs/10-body.md` §6, corrected
in the same turn as this document was written (rule 10: it carried a stale
six-row table). Its three readings: the armscye opens **41.1 → 54.7 cm** across
the poses, 10–18 garment vertices sit **up to 4.4 cm** inside the arm, and the
gores survive every pose on the torso alone except *Slouched*.

**No instrument answers any of the questions this pair opens.** There is nothing
that reports elbow girth, forearm taper, the path length over the outside of a
bent elbow, or shoulder travel against arm raise. Rule 3: those are tools in
`tools/`, proposed in the todo, not scripts.

## 2. The target

Five requirements, in the user's order, each with the test that would settle it.

| | requirement | settled by |
|---|---|---|
| **T1** | **An actual body mesh for the upper limb**, not a pair of cylinders. | the arm is one surface with the torso, or at least a skinned mesh whose silhouette is continuous at the shoulder; the armscye walk still returns a closed loop |
| **T2** | **Raising the arm moves the shoulder.** | shoulder landmark height as a function of `armRaise`, reported by an instrument; the clavicle/scapula end of the torso rises with the humerus |
| **T3** | **The forearm tapers** — smaller towards the hand. | a girth read off the mesh at the wrist equals the wrist measurement, and the profile between elbow and wrist is monotone |
| **T4** | **A bent elbow is longer around the outside.** | the surface path over the olecranon, measured at full extension and at flexion, grows; elbow girth grows with flexion |
| **T5** | **Shoulders can be raised and lowered** (shrug) as their own control, independent of the arm. | a `shoulderRaise` angle or length moves the shoulder ring and the joint together, and the armscye responds |

Two constraints the project already imposes on any answer, and which no
borrowed body model satisfies for free:

- **The body must stay measurement-driven.** Tree node *The body is generated
  from measurements* records why: the project's premise is that standard sizes
  do not fit, and the asymmetry fields (`shoulderDrop`, `lateralShift`,
  `bustAsym`, `rotation`) are knobs no scan-driven or learned body offers. A
  limb that cannot be driven from a tape measurement cannot be used here.
- **The body must stay annotated.** The same node makes the distinction that
  decides this work: downstream needs a *surface function* (`point`, `normal`,
  `closestPoint`, `girthAt`, `mesh`) **and** *landmarks* (`landmarkV`, `band`,
  `measure`). Any triangle soup answers the first. **Nothing unannotated can be
  drafted on**, and it fails in the drafting path, not in the solver. An
  imported arm mesh needs a wrist `v`, an elbow `v` and an armscye seam before
  it is worth anything.

## 3. The parameters that exist today

Everything the form offers that touches shoulders or arms. The whole measurement
set is `docs/10-body.md` §1.

| key | default | range, and where it comes from | what it does |
|---|---|---|---|
| `backWidth` | 35 cm | `SIZE_CHART`, derived | sets the shoulder ring's half-width (`×1.12/2`) **and** the joint's `x` |
| `shoulderSlope` | `Normal` | four categories: 3.0 / 4.4 / 5.8 / 7.2 cm | drop from the neck base to the shoulder point; sets the shoulder ring's height |
| `upperArmGirth` | 28 cm | **hand-written 15–60** (§1.4) | capsule radius, so it is the armscye's size |
| `armRaise` | 10° | 0–110 | abduction |
| `armForward` | 5° | −40–80 | flexion |
| `shoulderDrop` | 0 cm | 0–8 | asymmetry: left shoulder lower, applied to the surface *and* to the left joint |
| `rotation` | 0° | −20–20 | asymmetry: shoulder girdle twisted. Applied to the surface only (§1.4) |
| `height` | 168 cm | 120–215 | the arm's length is `0.19 · height`, and `hf` scales the joint |
| `pose` | `Rest (standing)` | 11 named `POSES` | sets the five limb angles and sometimes `posture` and `rotation` |

Display and collision switches, in the arms dialog: `showArms`, `showArmscye`,
`armsCollide` → `includeArms`, plus the three leg equivalents.

**Derived, not asked:** shoulder length (M14) is whatever `backWidth × 1.12 / 2`
and the `shoulderSlope` drop leave between the neck ring and the shoulder point
— it can be read back off the surface but not set. Tree node *Arm and shoulder:
M14–M18* holds that reading.

## 4. The parameters that are missing

### 4.1 Measurements the project already knows it wants

From `mesures.txt` and the tree's M14–M18 node. Four of the five arm
measurements on the user's own sheet have nowhere to go:

| id | French | English | needs |
|---|---|---|---|
| M14 | Longueur d'épaule | shoulder length | a shoulder point that is **set** rather than derived |
| M15 | Longueur du bras | arm length, shoulder to wrist, **arm bent** | a jointed arm; the forearm then falls out by subtraction |
| M16 | Hauteur du bras au coude | shoulder to elbow | the thing that replaces `0.19 · height` |
| M18 | Tour du poignet | wrist girth | a taper, which a constant-radius capsule cannot express |

The sheet also carries two the project has never recorded, and both are needed
here: **`longueur du dessous de bras`** (armpit to wrist, along the underarm —
the underarm seam's length, and the second of the two lengths a sleeve needs)
and **`circonférence du coude`** (elbow girth, taken **bent**). Neither is in
`mesures.txt`.

### 4.2 Measurements the targets imply that are on no sheet

- **`forearmGirth`** — fullest part of the forearm. ANSUR II defines it with the
  elbow flexed 90° and the fist clenched, which is a different number from a
  relaxed forearm; whichever is adopted has to be written into the form's hint.
- **`armholeDepth` / scye depth** — Seamly2D asks for it, and it is the
  drafting-side partner of the armscye the body currently *finds*. Open
  question (§7) whether this body should ask for it or keep deriving it.
- **`handGirth`** — only if the arm is to reach past the wrist. A sleeve does
  not need it; a glove does.

### 4.3 Degrees of freedom, not measurements

| name | what it is | why the target needs it |
|---|---|---|
| `elbowFlex` | 0–145°, the second joint | **T4**, and M15/M16 mean nothing without it |
| `shoulderRaise` | shrug: elevation and depression of the girdle | **T5** |
| `armTwist` | internal/external rotation of the humerus about its own axis | a sleeve twists; `Reach across` is partly this, and today it is faked with torso `rotation` |
| `forearmPronation` | rotation of the forearm about its own axis | palm up or down changes the forearm's cross-section; needed only if the arm is drafted past the elbow |
| `scapularRatio` | how much of a raise the girdle contributes | **T2**. The clinical figure is the scapulohumeral rhythm, ≈2:1 (§5) |
| `elbowSlack` | how much the outside of the elbow lengthens with flexion | **T4**'s material parameter, if it is modelled rather than measured |

### 4.4 What is missing that is not a parameter at all

Worth stating plainly, because it is the bulk of the work and no amount of new
form rows supplies it:

1. **A representation.** `(u, v)` tube + capsules cannot express a branching
   body; §7 question 1 is the choice.
2. **Landmarks on the limb.** `landmarkV` knows torso rings. An arm needs
   armscye, elbow and wrist as named locations, or nothing can be drafted on it
   (§2's second constraint).
3. **A re-measure for the new numbers.** `Body.measure()` re-measures the torso
   with a virtual tape and the gate checks it to 0.047 cm. Every arm measurement
   added must join it, or it is unverified by construction.
4. **A sleeve.** `grep -rn sleeve app/ tools/ test/` finds nothing outside
   `docs/`. The armhole is still not cut out of the gores
   (`docs/09-pattern.md:187`).

## 5. References found online

Searched 2026-11-29. **None of this is in the knowledge tree and none of it
belongs there** — rule 0: the web is not a source for a node. It is recorded
here, where a document may cite outside material, and each entry says what it
would be used for.

### 5.1 Parametric body models

| source | what it is | use here |
|---|---|---|
| [MakeHuman / MPFB2](https://github.com/makehumancommunity/mpfb2) ([Blender extension](https://extensions.blender.org/add-ons/mpfb/)) | open-source human generator; parametric targets over a base mesh | **the strongest candidate.** Code GPLv3, but **all core assets — base mesh, targets, proxies, poses — are [CC0](https://static.makehumancommunity.org/mpfb/faq/is_it_really_free.html)**, explicitly including [building a character generator of your own](https://static.makehumancommunity.org/mpfb/faq/build_other_chargen.html) under any licence. So the *mesh and the morph targets are usable as data* without taking on GPL. |
| [SMPL / SMPL-X / SUPR](https://smpl-x.is.tue.mpg.de/) ([licence](https://smpl-x.is.tue.mpg.de/bodylicense.html)), [smplx](https://github.com/vchoutas/smplx) | the dominant research lineage: a PCA shape space learned over scans, with pose blend shapes | the **method** is the reference (tree node *Sweeping the body generator* already records why: in a learned space, implausible combinations cannot be expressed). The **model files are academic / non-commercial**, which is a real constraint on shipping them. |
| [GarmentCode](https://github.com/maria-korosteleva/GarmentCode) ([paper](https://arxiv.org/html/2306.03642)) | programming parametric sewing patterns; sleeves as components, armhole matched to the bodice by projection, a cubic-Bézier fit that matches tangents while preserving curve length | the closest published work to this project's sleeve problem. Note it builds on the **SMPL** average body, i.e. it took the imported-body route this project rejected. |
| [UMA — Unity Multipurpose Avatar](https://github.com/umasteeringgroup/UMA) | MIT-licensed runtime avatar framework: slots, overlays, DNA driving bone poses and blendshapes | the Unity content the user asked about. MIT, so usable, but it is a *Unity runtime* architecture; what transfers is the DNA-over-base-mesh pattern, not code. |

### 5.2 How games actually deform a limb — T1, T3, T4

- **Linear blend skinning and its failures.** LBS collapses volume at a twist
  (the *candy-wrapper*) and narrows a bend (*macaroni elbow*); **dual quaternion
  skinning** fixes both and introduces a spherical **bulge** at large bends
  instead. [Bulging-free dual quaternion skinning](https://onlinelibrary.wiley.com/doi/abs/10.1002/cav.1604)
  (Kim & Han, 2014) and [Spring Rigs for Skinning](https://www.cs.ucdavis.edu/~neff/papers/mig19-springs.pdf)
  (Toothman & Neff, MIG 2019) are the two to read: the first is the standard
  correction, the second the position-based alternative.
- This is directly **T4**: a bent elbow being longer round the outside is
  exactly the deformation LBS gets wrong and DQS overshoots. Whatever this
  project adopts, the artefact names above are what to look for in the first
  render.

### 5.3 How much the shoulder moves — T2 and T5

- **Scapulohumeral rhythm.** Classically **2:1** — the humerus moves 2° for
  every 1° of scapular upward rotation, so ~180° of elevation is ~120°
  glenohumeral and ~60° scapular. Measured ratios differ by plane: **2.1:1 in
  abduction, 2.4:1 in flexion, 2.2:1 in the scapular plane**, and the rhythm is
  non-linear and load-dependent.
  [orthofixar](https://orthofixar.com/special-test/scapulohumeral-rhythm/),
  [Hand Therapy Academy](https://www.handtherapyacademy.com/treatments/increasing-shoulder-range-of-motion-by-improving-scapulohumeral-rhythm/).
- That gives **T2 a defensible default**: the shoulder contributes about a third
  of a raise. It also says the coupling should be a *parameter with a cited
  default*, not a constant.

### 5.4 How much the skin stretches — T4's magnitude

- [A comparison of human skin strain fields of the elbow joint](https://web.mit.edu/aeroastro/www/people/dnewman/pdf2/comparison_2015.pdf)
  (MIT, mechanical counter-pressure suit work): from 180° extension to 90°
  flexion, principal strains run **−41 % anterior (compression) to +44 %
  posterior (tension)**; **lines of non-extension stay within 6 %** while lines
  along the principal directions change 17 %.
- Skin-strain surveys give **21 % horizontal / 41 % vertical at the elbow**
  during stand-to-sit (men), and **over 60 % at the knee** in flexion.
- So **T4's "longer when bent" is about +40 % over the olecranon**, not a few
  per cent. The *lines of non-extension* idea is the one worth stealing: it is
  where a seam can be put without fighting the body.

### 5.5 Anthropometry, so the new measurements have real bounds

- **[ANSUR II](https://github.com/senihberkay/US-Army-ANSUR-II)** — 6,068 US
  soldiers, 93 dimensions, public; definitions in the
  [ADAS dimension manual](https://mreed.umtri.umich.edu/mreed/downloads/anthro/ansur/ADAS-Dimension_Definitions.pdf).
  It defines exactly the three circumferences §4 needs: **forearm** (elbow
  flexed 90°, fist clenched), **wrist** (over the stylion), **elbow** (over the
  olecranon-centre). 3D scans are not public; the tabular data is.
  **This is the honest source for the bounds and the couplings of every arm
  measurement added**, and it is the arm's equivalent of what `SIZE_CHART` is
  for the torso.
- **[FreeSewing](https://freesewing.dev/reference/measurements/)** — the
  garment-side vocabulary: `biceps`, `wrist`, `shoulderToElbow`,
  `shoulderToWrist`, `shoulderSlope`, `waistToArmpit`. Already the tree's source
  for M16's English name.
- **Sleeve ease in drafting practice**: elbow ease is graded off bicep ease —
  2″ at the bicep → 1¼″ at the elbow, 3″ → 1¾″, 4″ → 2″; a two-piece sleeve
  builds the bend into the seams with extra length outside the elbow and
  suppression inside.
  [Minerva](https://minervapatterns.com/blog/drafting-a-two-piece-tailored-sleeve),
  [Threads](https://www.threadsmagazine.com/2008/08/19/create-a-custom-sleeve-pattern).

## 6. What is installable or usable on this machine

Checked 2026-11-29 with `apt-cache policy`, not guessed (rule 8's habit).
`docs/08-local-toolchain.md` is the standing record of this machine.

| | state |
|---|---|
| `blender` | **installed, 4.0.2+dfsg-1ubuntu8** |
| `makehuman`, `mb-lab`, `manuelbastioni` | **not packaged**, at any version |
| `python3-trimesh`, `python3-open3d`, `python3-smplx` | **not packaged** (`python3-open3d` is known to apt with no candidate) |
| `apt-cache search 'human|avatar|anatomy|skeleton|rig'` | nothing relevant — the hits are icon themes, ham-radio rig control and `gccbrig` |

So there is **no distribution package for a human body model**, which is the
same answer `docs/08-local-toolchain.md` §2 recorded when it searched the
archive for a torso mesh and found the Atlas robot's STLs and the Stanford
bunny. Three consequences:

- **MPFB2 needs Blender ≥ 4.2.0** and this machine's apt Blender is **4.0.2**,
  so the add-on cannot be installed against it. Its **assets are CC0 files**
  and need no add-on to read — which is the route that survives the version gap.
- The **MHCLO format is worth reading whatever is decided**: a MakeHuman garment
  is an `.obj` plus an `.mhclo` that binds each garment vertex to **three base-mesh
  vertices with weights and an offset** — a barycentric binding, i.e. the same
  problem this project solves with `closestOnOffset`, solved by someone else and
  [documented](https://github.com/makehumancommunity/mpfb2/blob/master/docs/entities/clothes/mhclo.md).
  Targets are plain per-vertex XYZ shifts at 100 %, stored in Blender as shape
  keys.
- **Blender itself is already the project's oracle** (`docs/16-solvers.md` §3b).
  It ships no human mesh, but `apt-get source blender` is readable (rule 8), and
  the side-car is already a working path for anything that needs Blender's own
  deformation.

## 7. The decisions, and what they were made from

**Settled by the assistant on the user's instruction, 2026-11-29:** *"You are
supposed to make the decision that will make this project go to a direction
that works."* They had been written as seven open questions. Each is now a
decision with the evidence it rests on, so that overturning one is cheap and
obvious rather than a re-derivation — the user can reverse any of these and the
reason it was taken is written beside it.

### D1. The limb is swept rings along a bone chain — option (b)/(e2)

**Rejected, with the reason each time:**

- **(a) more capsules.** Cannot produce T1's continuous silhouette or T4's
  stretch, by construction. It is the only option that delivers none of the
  five targets.
- **(c) a skinned mesh** and **(d) an imported CC0 base mesh.** Both lose the
  `(u, v)` annotation, and §2's second constraint is that **nothing unannotated
  can be drafted on** — it fails in the drafting path, not in the solver. (d)
  additionally fails the measurement-driven premise and cannot be built here
  anyway: MPFB2 needs Blender ≥ 4.2 and this machine has 4.0.2 (§6).
- **(e) the envelope, as the first layer.** It is *proven* — §7d — but §7d also
  found it needs a skin-like strain ceiling rather than a fabric one, and §7a's
  inverse problem (what a person types is the measurement of a *settled* result)
  has an unknown cost. It is the right **second** layer, not the first.

**Chosen (b)/(e2), because it is the construction this project already owns.**
`axesFor`, `superUnit`, `superPerimeter` and `monotone` are reusable unchanged;
the elbow dip's interpolant trap is already solved by the monotone cubic; the
lower body already has a girth profile waiting for it (§7c); and the chart is
annotated by construction, so the drafting path survives. The envelope of (e)
is then a **deformation layer over this rest mesh**, added when T4 needs it and
not before.

### D2. The torso moves with the arm, but only through the shoulder ring

§7b treatment 1. The shoulder ring and the joint travel together with
`armRaise` at the ≈2:1 scapulohumeral rhythm (§5.3), which delivers **T2 and
T5** and leaves `(u, v)` untouched. Treatment 2 — the blend patch whose boundary
is the armscye — is held in reserve for T1 and is not done speculatively: the
shoulder is where this project has been wrong twice already (§7b), and item 7
showed that even a two-line change there moves the armscye.

### D3. The elbow's extra length is measured first, modelled later

`circonférence du coude`, taken bent, is a tape measurement a person can give,
and that is this project's idiom. The +40 % posterior skin strain of §5.4
becomes the model only when the envelope layer of D1 arrives — at which point
it is a prediction the tape can check, which is better than either alone.

### D4. `elbowFlex` joins the poses, defaulted so no pose changes

Every existing `POSES` row gains nothing: the default is the straight arm the
eleven poses already imply, so `tools/poses.mjs` and the gate read exactly what
they read today. New rows may set it.

### D5. The arm stops at the wrist

M18 is in; `handGirth` is out. A sleeve needs a wrist, not a hand, and §4.2
already says so. Revisit only if something is ever drafted over a hand.

### D6. Arm measurements go in the measurements dialog, with derived bounds

Not the arms dialog. That means teaching `measurementRanges()` about arm
dimensions, with **ANSUR II** (§5.5) as their `SIZE_CHART` equivalent, and
fixing `upperArmGirth`'s hand-written `15, 60` (§1.4) in the same change rather
than adding four more rows beside it. The arms dialog keeps the pose angles and
the display switches, which are not measurements.

### D7. `includeArms` stays on, and the armhole is what changes

Reversed from the proposal to default it off. `docs/10-body.md` §6 is right
that draping with arm collision on is meaningless **while the gores run straight
through the arm** — but the fix for that is the armhole, not hiding the
collision. Switching the default off would make the page quietly stop reporting
a real conflict, which is the opposite of what the rest of this project does
with bad news. It stays on and reads badly until trimming lands.

## 7a. Option (e): bones, a strain-limited envelope, and a volume constraint

**From the user, 2026-11-29**, recorded as an option and not as a decision:

> *"it should be doable with some control points for parts that are closed to
> bones, an enveloppe that is a kind of extensible material, and simulation for
> the content inside that must redistributes within these constraints"*

Three ingredients, each of which is a known construction, and the body is then
not a surface that is *evaluated* but one that is *settled*.

| the ingredient | the field's name for it | state in this project |
|---|---|---|
| control points near the bones | attachment / pinning constraints on a skeleton | `sc_set_pinned` exists; the bones exist as the arm and leg capsules |
| an envelope of extensible material | a membrane with a **strain limit** | **built and measured.** `sc_set_strain_limit(max_strain, passes, tol)`; 6.1 % adopted for woven from a tensile measurement, `app/js/cloth.js:75`–86 |
| content inside, redistributing | a global **volume (overpressure) constraint** | **missing.** `grep -rn -i 'volume\|pressure\|incompress' app/js tools test src/sewcloth` returns nothing, 2026-11-29 |

### Why it is cheaper here than it sounds

The envelope is a cloth simulation of a **closed** surface, and this project
owns a cloth solver that is validated against stock Blender as its oracle and
sixty times faster than it: `src/sewcloth`, with implicit integration, hinge
bending, strain limiting, SDF collision and self-collision
(`src/sewcloth/include/sewcloth.h` is the whole contract). **The body would run
on the same solver as the garment.**

What is missing is one constraint: signed volume by the divergence theorem over
the closed mesh, whose per-vertex gradient is the sum of the adjacent triangle
area-normals. One scalar and one projection pass — the same shape as the strain
limiter already in there. Call it `sc_set_volume(target_cm3, stiffness)` with an
`sc_volume()` readout, because a constraint that will not say what it achieved
cannot be checked.

### It keeps what §2 says must be kept

This is the property that makes option (e) different from (c) and (d), and it
was not obvious: **a simulated envelope does not lose the `(u, v)`
annotation.** If the envelope *starts* as the parametric grid, vertex ids carry
`(u, v)` through any deformation, so `landmarkV`, `band()` and the one-cell-wide
gore unfold all survive — see the tree's *The body is two representations* for
why those are the properties at stake. What is lost is the closed form:
`point(u, v)` becomes barycentric evaluation on the deformed mesh, and `girthAt`
a plane intersection rather than an analytic ring.

### The two risks, which are the reason this is staged

- **The inverse problem.** `build()` bisects each ring's scale until a virtual
  tape reads what was typed — instant, because it is analytic, and gated to
  0.047 cm across eleven sizes. With a simulation in the loop, what the person
  types is the measurement of the **settled** result, not of the rest shape, so
  the bisection acquires a solve per iteration. This is the part most likely to
  need a different method than bisection (solve a rest shape once, then
  warm-start) and the part whose cost is unknown.
- **Regression against a tuned system.** Rule 6. The solver's constants were set
  by measurement against the drop test, and this project has already lost that
  test's settle to an added positional correction. A volume constraint competing
  with the strain limiter is the same risk, and the gate is what would catch it.

### The order it would be done in, if it is chosen

Nothing here is queued: items 3 onward would change a tuned system and add a
solver capability, which is a change to the project and so is proposed, not
performed (rule 3's shape).

1. `tools/arms.mjs` — the baseline (todo item 2), before anything is built.
2. `sc_set_volume` / `sc_volume()`, with the drop test and the gate re-run
   before any caller exists. **DONE 2026-11-29**, `todos/arms-todo.md` item 5,
   and §7d is what it found.
3. The envelope on the **torso alone**, closed at neck and crotch — the SDF
   already caps those ends so its sign flood cannot leak, so the closure is
   half solved. Accepted when the body still re-measures to what was typed and
   the gores still flatten exactly.
4. **One limb**: upper arm and forearm, bones as capsules, envelope continuous
   across the elbow. This is where T3 and T4 become measurements — forearm
   girth monotone to the wrist, and elbow girth and the path over the olecranon
   growing with flexion, against the ≈+40 % posterior skin strain of §5.4.
5. **The shoulder girdle** last: scapulohumeral rhythm (§5.3) is a coupling
   between bones, not a property of the envelope, and it is cleanest to add
   once the envelope is trusted.

### Where it sits against the field

Position-based skinning and implicit skinning (§5.2) exist because linear blend
skinning narrows a bend and dual quaternion skinning bulges it. Option (e)
routes around both by making volume a **constraint** rather than an artefact of
a blend, which is why the two artefact names in §5.2 are what to look for in
its first render.

## 7b. Option (e2): a skeleton, girth profiles swept along it, and inferred joints

**From the user, 2026-11-29**, recorded as an option and not as a decision. Three
proposals in one, which refine option (e) rather than compete with it: the sweep
below builds the **rest mesh** that (e)'s envelope then simulates, and on its own,
with the rings simply carried by the bones, it is the cheaper half of the same idea.

> *"we could also use a body skeleton in a nominal position, and approximate with
> a series of circles or ellipses or appropriate shapes. So for example, starting
> near the hand, going towards the shoulder, we know that the circumferences of
> these shapes must reach a maximum before the elbow, then go down at the elbow,
> then get slighly bigger until the shoulder. [...] Then around the circumference,
> take an number of points and join them, and that makes an approximate mesh
> system. And then use that mesh as a basis to compute the deformations when there
> are movements."*
>
> *"The trickiest part is the shoulder, I don't know how that can be handled."*
>
> *"from outside measurements, we must infer the positions of articulations, and
> given these measurements + inferred positions of articulations, we can compute
> how the shapes change with movements."*

### The sweep is what the torso already is

The torso is a stack of superellipse rings solved to girths and lofted, so this is
that construction generalised from the vertical to a bone. The field's name for it
is a **generalized cylinder** (swept cross-sections along a spine curve). What the
tree's *The two rings that are not girth-driven are the two places the body
branches* records about reuse:

- **reusable unchanged** — `axesFor(girth, ratio, n)` is pure, as are `superUnit`,
  `superPerimeter` and `monotone`;
- **not reusable** — `point(u, v)` is hardwired to a vertical stack and has no
  frame per station. A sweep needs one, and it must be a **rotation-minimising**
  frame (parallel transport, or Wang's double reflection); a naively rebuilt frame
  twists the rings along the bone, which is the classic swept-surface defect.

**The elbow dip is the interpolant's trap.** A Catmull-Rom overshot the
shoulder-to-neck taper and gave the body two pointed flanges, which is why the
loft is a Fritsch–Carlson monotone cubic. A profile that rises to a maximum, dips
at the elbow and rises again has exactly that kind of reversal, so the monotone
cubic is already the right interpolant and the wrong one is known by name.

**The stations have incompatible protocols**, and mixing them silently would be a
measurement fault rather than a geometry one: ANSUR II takes forearm circumference
with the elbow flexed 90° and the fist clenched, elbow circumference over the
olecranon, wrist circumference over the stylion (§5.5). Each station has to carry
the protocol it came from.

### The shoulder, and why it resists this

`ENVELOPE_RINGS = ['crotch', 'shoulder']` are the only two rings whose semi-axes do
not come from a measured girth, and they are exactly the two heights at which a
body stops being one loop — two below the crotch, three at the shoulder. **The tube
already carries one exception per branch point**, and each is an envelope around
something it cannot express. So the user's instinct is right and the code agrees
with it: no single family of cross-sections covers a deltoid wrapping from clavicle
over humerus.

Four treatments, cheapest first, and they are not exclusive:

1. **Leave the shoulder alone and couple it.** Keep the torso's rings, move the
   shoulder ring and the joint together with `armRaise` through the ≈2:1
   scapulohumeral rhythm (§5.3). Gets T2 and T5, does not get T1's continuous
   silhouette, and keeps `(u, v)` untouched.
2. **Make the shoulder a seam rather than a sweep.** The torso's rings stop at
   armpit level, the arm's sweep starts below the deltoid, and the gap is a blend
   patch whose boundary **is** the armscye. The hard geometry is then confined to
   one patch whose boundary is where the garment has a seam anyway: the body
   becomes an atlas of charts meeting at seams, which is what a garment is.
3. **A smooth implicit union, for display and collision only.** `sdf.js` already
   unions capsules into the level set; a smooth-min blend gives a continuous
   silhouette free. Marching a mesh out of it loses `(u, v)`, so this stays on the
   collision side of the split the tree's *The body is two representations*
   describes, never the drafting side.
4. **A yoke of its own**, a patch driven by M14 and the shoulder slope — which is
   what patternmaking does with that region.

**Measure first.** The shoulder is where this project has already been wrong twice
— the Catmull-Rom flanges, and the detached slab from inverted rings — and
`tools/arms.mjs` (todo item 2) is the baseline that would catch a third.

### Inferring the joints is an existing capability with invented constants

`build()` already infers interior quantities from external tape measurements by
bisection: neck height from the back length, apex height from `frontLength −
bustHeight`, bust projection from the bust girth. And it already infers a joint —
`shoulderJoints()` puts it at `x = ±(backWidth·1.12/2 − 1.2)`,
`y = heights.shoulder − 1.5·hf`, `z = 0`.

**Those three constants have no provenance**, which is the same fault as the
hand-written `15, 60` of §1.4 and the invented bounds that
`todos/body-measurements-spec.md` §3 removed. Joint-centre estimation from external
landmarks is a published problem in biomechanics — regressions for the
glenohumeral centre from the acromion, for the hip centre from pelvic landmarks —
and the elbow and wrist axes are defined by the epicondyles and the stylion. That
is where replacements for those constants should come from.

**The measurement sheet already contains the test.** M15, *longueur du bras*, is
taken with the arm **bent**, so it measures the articulated chain rather than a
straight segment. M16 places the elbow, M15 − M16 gives the forearm, M14 places the
shoulder point, and `longueur du dessous de bras` (armpit to wrist) is a second,
independent path to the same wrist. The chain is therefore **over-determined**, and
that is what makes inferred joints checkable in the same shape as `measure()` and
its gate. It matters because the girths are met *by construction*: a wrong elbow
position would still pass a girth round trip, and would not pass M15.

## 7c. The same construction is intended for the crotch, the legs and the knees

**From the user, 2026-11-29:** *"also later will apply the same process to the
crotch, legs and knees"*. Later, and in **its own spec + todo pair** when it comes,
because something new gets a new pair rather than an item on this queue (rule 11).
It is recorded here for the one consequence it has *now*:

**whatever is built for the arm is built generically** — a bone chain, a girth
profile with named stations, a ring builder and a frame — not as an `armSweep()`
that a leg version would later have to be copied out of.

Three things already in the repository say the generalisation is real rather than
aspirational. The lower body **already has a girth profile**, `thighGirth` →
`midThighGirth` → `kneeGirth`, with 0 meaning *taper smoothly*; it is simply not
swept with a frame. The legs are already jointed tapered capsules with `legSpread`,
`legForward` and `stride`, and `legSpanAt()` already answers a harder question than
anything the arms are asked. And **the crotch is the other branch point** — the
second `ENVELOPE_RING` — so the shoulder treatments above are the crotch
treatments too.

Two warnings for that pair, from this repository's own record, so they are not
rediscovered: an **envelope around both legs was already tried and removed**,
because posing the legs left the envelope behind and a seated figure rendered as a
vertical column with legs out of it sideways (`docs/10-body.md` §5); and
**`legSpanAt` flags rather than reports** past about 70° from vertical, because
there a horizontal plane slices the thigh along its length and the hull it returns
is not a girth anything has to pass over. A swept leg surface inherits both
problems.

## 7d. What the volume constraint turned out to cost, measured

Built 2026-11-29 in `src/sewcloth` at commit `7c119a6` — which was then its
own repository and is now part of this one — and **called by nothing**: not exported to
wasm, so the page is bit-identical to before. §7a step 2.

**The solver had no face topology at all.** Springs, hinges and stitches all
work from edges, so a volume needed `sc_set_faces` before it could need
anything else. That was the first thing the step found, and it would have been
found late and expensively by a caller.

### It works, and it does not fight the strain limiter

A cube squashed from 1000 cm³ to 600, four vertices pinned, 2 s of simulation:

| strain limit | volume reached | volume residual | strain residual |
|---|---|---|---|
| none | 1000.01 cm³ | 0.000 | — |
| 30 % | 991.09 | −0.009 | 0.00000 |
| 10 % | 712.29 | −0.288 | 0.00000 |
| **6.1 % (woven)** | **665.02** | **−0.335** | 0.00000 |
| 2 % | 618.61 | −0.381 | 0.00000 |

**The good news is the last column.** The strain residual is 0.00000 in every
row: the two constraints coexist, the fabric's ceiling holds exactly as it did,
and the volume simply yields. No oscillation, no instability, no retuning of
anything that was tuned — all eight of the solver's native tests are
**byte-identical** to their output before the change, and a cloth that sets
faces but no target is bit-identical to one with no faces at all.

### The finding that changes option (e)

**At the woven strain limit the envelope recovers 16 % of the volume it lost**
— 65 cm³ of 400. A body envelope therefore **cannot use the fabric's strain
limit**, and that is not a tuning problem but a material one: §5.4's measurement is
that skin runs to **+44 %** at the elbow, where `maxStrain` for cotton poplin
is 0.061. So an envelope wants a skin-like ceiling (tens of per cent) or none
at all, and the 6.1 % that is right for a garment is the wrong number by a
factor of seven.

That is exactly the kind of thing §7a's staging existed to find before a body
was built on it, and it cost one afternoon and no change to any caller.

### One fault, caught by the test rather than by a caller

`sc_volume_residual` first measured **inside** the projection, before the strain
limiter ran, and reported −0.057 where the end-of-step shortfall was −0.335 —
a number nobody could have acted on, which is the fault `sc_strain_residual`'s
own comment warns about. It is now taken once the substeps are done. Worth
recording because it is the readout, not the constraint, that was wrong, and a
readout is what every later decision would have been made from.

### What is deliberately not done

`sc_set_faces`, `sc_set_volume`, `sc_volume` and `sc_volume_residual` are
**absent from `build.sh`'s `EXPORTED_FUNCTIONS` lists**, with a comment saying
so. Exporting them and giving a caller the faces of a closed body mesh is the
wiring, and the wiring is its own step — rule 9's cost is a queue item that
specified a capability and left out the step that makes something call it.

## 7e. A fix that measured well and was wrong, caught by a second instrument

Worth a section because the first version of item 7 passed the test it was
built against and broke something else, and the only reason it did not ship is
that `tools/poses.mjs` was run as well.

**The fix that looked right.** Take the joint from the surface at
`vOfY(heights.shoulder - 1.5 * hf)` — the same height the old formula used,
converted to a parameter. Every number in `tools/arms.mjs` improved: the joint
tracked `rotation` exactly, the *Slouched* gap fell from 5.12 cm to 0.97, and
nothing sat outside the body.

**What it actually did.** The armscye in *Slouched* went from 41.1 cm to
**73.6 cm**, which is not an armhole. The probe that explained it:

| pose | `yj` | `vOfY(yj)` | neck ring | joint x |
|---|---|---|---|---|
| Rest | 34.50 | 0.7969 | 38.14 | −18.53 |
| **Slouched** | **34.50** | **0.8279** | **36.92** | **−13.48** |

`yj` is identical. The *v* is not, because Round Shoulders brings the neck ring
down 1.2 cm, so the same absolute height is a different fraction of a
compressed stack — and in the sharp shoulder-to-neck taper that is 5 cm of ring
width. The joint went inboard, the capsule buried itself in the torso, and the
armscye walk returned everything within a centimetre of it.

**The lesson, which generalises past this fix.** A height is not a position on
this body: `vOfY` inverts a mapping that every posture changes. Anything that
wants to sit at a fixed place on the anatomy has to be pinned to a **ring**,
not to a centimetre. `SHOULDER_JOINT_V` is that — 0.172 of the way from the
shoulder ring to the neck ring, which is where the height formula put the joint
on the default body, so the rest pose is preserved and the placement now holds
as the stack moves.

**And the method lesson.** `tools/arms.mjs` was built for item 2 and it was the
wrong instrument to judge item 7 by, because it measures the thing the fix was
aimed at. The armscye — the number a pattern is actually cut against — only
moved in `tools/poses.mjs`. A fix verified solely by the instrument it was
designed against is not verified.

## 7f. The order the work goes in, from D1–D7

Each step is shippable on its own, each is measurable, and none is blocked on a
later one. That is the property that makes it a direction rather than a plan.

| | step | delivers | gated by |
|---|---|---|---|
| **8** | arm measurements into `measure()` and the gate | nothing visible; makes everything after it verifiable (§4.4 item 3) | — |
| **9** | a **two-segment arm**: upper arm + tapered forearm, `elbowFlex`, driven by M16 and M15 − M16, with M18 as the wrist | **T3** outright, and makes **T4** measurable | 8 |
| **10** | the shoulder ring coupled to `armRaise` at 2:1 | **T2**, **T5** | — |
| **11** | the capsules replaced by **generic swept rings** over a bone chain | **T1**; and §7c's legs inherit it | 9 |
| **12** | the envelope and volume layer over that rest mesh | **T4**'s stretch | 11, and a skin-like strain ceiling (§7d) |

Step 9 is deliberately before step 11: a two-segment arm is still capsules, so
it costs nothing to throw away, and it is what turns T3 and T4 from arguments
into numbers. Step 11 then changes the *representation* with those numbers
already in the gate — which is the order item 7 showed matters, since the
instrument has to exist before the change it judges.

## 7g. What a three-segment arm delivered, and what it did not

Item 9. **T3 is done and T4 is now a number rather than an argument.**

### The profile, which is the user's own description turned into geometry

One capsule of constant radius cannot taper; two cannot express the forearm's
own maximum, which sits between the wrist and the elbow rather than at either.
So the arm is **three** tapered capsules and four stations, each from its own
measurement:

| station | from the shoulder | girth | measurement |
|---|---|---|---|
| shoulder | 0.0 cm | 28.0 cm | `upperArmGirth`, M17 |
| elbow | 33.0 | **25.0** | `elbowGirth`, taken bent |
| forearm | 39.0 | **26.0** | `forearmGirth` |
| wrist | 57.0 | 16.0 | `wristGirth`, M18 |

All three of the user's statements now hold and are asserted in the gate:
the girth reaches a maximum before the elbow, dips at the elbow, and is
smaller towards the hand.

### T4, for capsules: the outside of the elbow

`node tools/arms.mjs`. The outer path gains very nearly the arc the bend
sweeps, `r·θ`, with a small excess from the taper:

| `elbowFlex` | outer path | inner path | outer gain | `r·θ` |
|---|---|---|---|---|
| 0° | 57.00 cm | 57.00 | 0.00 | 0.00 |
| 30° | 59.16 | 54.99 | 2.16 | 2.08 |
| 90° | 63.33 | 50.83 | **6.33** | 6.25 |
| 135° | 66.45 | 47.70 | **9.45** | 9.37 |

**This is the kinematic half of T4 and not the material half.** +6.33 cm at 90°
is **+11 %**, where §5.4 measures skin at **+44 %**. Capsules give the geometry
of a hinge; the rest is the envelope layer of §7a, and the gap is now a number
rather than a hope.

### The instrument was wrong first, again

The T4 table's first version reported the outer and inner paths as **exactly
equal** and the gain **falling** beyond 90°. It rebuilt the offset direction
per segment from the global +z and joined the segments with a straight chord
across the joint. The correction is that the outward side has to be taken **in
the bend plane** — the plane of the two segment directions — and that a path
over a joint follows the capsule's **arc**, not the chord. `r·θ` in the table
is there as the independent prediction the measurement has to agree with,
which is what §7e said was missing the first time.

### What did not change

The armscye moved at most 0.7 cm in any of the eleven poses, and `Legs apart`
and the two overhead poses not at all. The downstream instrument was run
because §7e says to, not because anything suggested a problem.

## 7h. The inside/outside claim, checked by a second method — and two numbers corrected

Prompted by the user, 2026-11-29: *"you're not trusting the results of your
experiments very much?"* The right answer was per-result, and the audit found
one claim resting on a method this project distrusts.

**`closestPoint` returns the nearest of a grid of samples and that sample's
tangent plane.** `app/js/cloth.js:2588` calls it *"the unreliable nearest-sample
test this module exists to get away from"*, and `docs/11-cloth.md` records it
reporting points beside a **shoulder** as 1–2 cm inside the body — which is the
exact geometry §1.4's claim was about. The level set is the project's own
answer to what is inside (tree: *The body is two representations*), so the
claim was re-run against it, for the old joint as well as the new.

| pose | OLD joint, nearest | OLD, level set | NEW, nearest | NEW, level set |
|---|---|---|---|---|
| *Slouched* | **+1.23** | **+1.25** | −0.03 | +0.06 |
| *Reach across* | +0.03 | **+0.27** | −0.03 | +0.20 |
| the other nine | −0.02 | +0.01 | −0.03 | +0.02 |

Positive is outside. **The finding that mattered holds**: two unrelated methods
agree to 2 mm that the old arm root stood 1.23–1.25 cm clear of the body in
*Slouched*.

**Two published numbers were wrong, and only this check found them.**

- *"Poses with the joint outside the body: 2 → 0"* is **false**. By the level
  set the new joint is marginally outside in **all eleven**, by 0.02 to
  0.20 cm. The true statement is that it sits **on** the surface to within
  0.06 cm where it used to stand 1.25 cm off it — a real improvement, and not
  the one that was claimed.
- *"Reach across, 0.03 cm outside"* was **below the method's resolution**. The
  level set gives **0.27 cm**, which is a number; 0.03 was noise.

**And the sign test was the wrong test.** In nine poses the two methods
disagree about which side of the surface the joint is on while agreeing it is
within 0.03 cm of it. That is not a contradiction, it is two instruments
agreeing that a quantity is zero. `tools/arms.mjs` now prints **both** columns
rather than a verdict, and says in its own header that the signs mean nothing
where both are near zero.

**The general lesson, which is not "distrust everything".** Of the day's
results, M14 (13.53 cm against the sheet's 13.6) and T4's outer gain (6.33
against a predicted 6.25) came with independent corroboration and held. The
T3 girth profile is self-confirming — the radii were set from the measurements
and read back, so it verifies plumbing and not shape. This one had no
corroborator at all and was taken on an instrument with a documented failure
in exactly this region. **That is the property worth checking before publishing
a number: not whether it is surprising, but whether anything else could have
contradicted it.**

## 7i. The shoulder girdle moves — and cannot move far

Item 10, targets **T2 and T5**. Both deliver, and the step's real product is
the ceiling it measured.

### How it is done without disturbing the body

The lift is a displacement in `point()`, shaped so that it **cannot** touch
what the body is solved to:

- **vertically** it is zero at the chest ring and zero at the neck ring,
  peaking at the shoulder — so `neckCircumference`, a girth taken round the
  neck ring, is untouched;
- **around the body** it is zero at the front and back centre lines and largest
  at the sides — which is anatomically right, since a shrug lifts the acromion
  and not the spine, and which leaves `backLength` alone because that arc is
  taken at exactly `u = 0.5`.

Everything the gate asserts sits below the chest or on one of those two lines,
so the round trip survives **to 1e-6** by construction. `frontArc` does move;
it is reported and not asserted, and that is now stated where it is computed.

| | shoulder height | neck girth | back length |
|---|---|---|---|
| shrug −5 cm | 29.78 cm | 36.020 | 41.000 |
| rest | 34.47 | 36.020 | 41.000 |
| shrug +1 cm | 35.41 | 36.020 | 41.000 |
| arm raised to 108° | **35.49** | 36.020 | 41.000 |

**T2 is the one the user asked for first** — *"when moving the arms up, the
shoulders move too"* — and before this the ring stack ignored every pose, so
the column could only have held identical numbers. The coupling is linear in
`armRaise`, which is what a constant 2:1 scapulohumeral ratio implies (§5.3);
`scapularRise` names the magnitude.

### The ceiling, which is the finding

**Measured before the code was written**, by asking what could contradict it:
the side meridian stops being monotone in `y` between **+1.25 and +1.50 cm** of
lift, and between −6 and −8. A non-monotone meridian is not cosmetic — `vOfY`
inverts `y` to `v` and needs monotonicity to mean anything.

The cause is structural: there are **2.14 cm** between the shoulder ring and
the neck ring, and that is the whole room a shrug has. So the lift is clamped
to 0.55 of the available gap either way — `Body.shoulderLiftLimit`, −5.50 to
**+1.18 cm** on the default body — and an ask beyond it is recorded in `unmet`,
which the HUD already shows, in the same voice as a girth the solver could not
reach.

**`scapularRise` defaults to 1.0 cm per 90° and not the ~2 cm a real shoulder
probably rises, because this body cannot express 2 cm.** That is not a tuning
choice. A `(u, v)` tube has one exception per branch point (tree: *The two
rings that are not girth-driven are the two places the body branches*), and the
shoulder is one of them; a girdle that needs several centimetres of travel in a
2.14 cm band is the same limit seen from another side. **It is an argument for
D1's swept rings rather than a number to tune away.**

### What it costs downstream

The armscye now responds to the arm raise through the *body* as well as the
capsule: 45.9 cm at rest to 37.7 cm at 108°, where before the shoulder could
not move at all.

## 8. Done

Nothing yet beyond the documentation this section's own pair opened with. Items
are marked here as the todo closes them.

- **arms-todo item 1 — this document, 2026-11-29.** The current state, the
  target, the parameters, the gaps and the outside material. `docs/10-body.md`
  §6's pose table was corrected in the same turn (rule 10), and the tree gained
  *What a better arm would have to keep* under *The body is generated from
  measurements*.
