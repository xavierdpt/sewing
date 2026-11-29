# 10 — The Body

Step one, and it stands alone: no tiles, no gores, no pattern. `app/js/body.js`.

The parameter set is the one a made-to-measure service actually asks for, because
those are the measurements a person can take with a tape and a mirror.

## 1. What goes in

| Numeric | Categorical |
|---|---|
| units (cm / in) | belly protuberance **A–F** |
| height | buttocks shape **very curvy → very flat** |
| bust | posture **hollow back / military / round shoulders / saddle back / straight back** |
| underbust | shoulder slope **square / normal / slightly / very sloping** |
| waist | |
| low hip | |
| neck circumference | |
| back length (nape → waist, down the back) | |
| bust height from centre back neck point | |
| front length from centre back neck point | |
| back width | |
| apex to apex | |

Plus standard sizes EU 32–52 (with US / UK / FR / IT / RU labels), the asymmetry fields
no size chart offers, and the arms of §5.

Note what is **not** asked for: **bust projection**. It is nearly impossible to measure
on yourself, so the form asks instead for two lengths taken over the shoulder from the
centre back neck point and infers prominence from them. That is the classic
patternmaking trick, and it is why this parametrisation is better than the one it
replaced.

### The bounds, and the relations between them

The minimum and maximum of every field in the measurement form are **derived**, by
`measurementRanges()` in `app/js/body.js`, not written by hand:

| group | rule |
|---|---|
| girths and breadths in `SIZE_CHART` | the chart's span, widened by a quarter of that span at each end |
| lengths in the chart | the chart's extremes carried across the stature range, because lengths grow with height and not with size |
| lengths not in the chart | the default body carried across the same stature range |
| `thighGirth`, `kneeGirth` | half the default to nearly twice it — the weakest rule here |
| breadth and depth | 0 to half the largest girth that field's ring can take, since a closed loop of girth G cannot be wider than G/2 |
| `neckHeight` | 0 to 20 cm: a modelling choice rather than a measurement of a person |

They were invented numbers until 2026-11-28 — bust 45 to 170, low hip 30 to 200 — with no
relation to each other, so the form offered combinations that are not bodies and the
generator built them. The chart also carries the relations that make a set of numbers a
body: the bust is 16 cm over the underbust in every row, the low hip 6 cm over the bust,
the waist 18 to 20 cm under it. Editing the bust now **carries the other girths with it**
by the same difference, preserving whatever deviation from the chart the person has
already typed, and a body more than two grading steps away from a relation says so in the
HUD as an advisory — `unusual for a size chart`, which is not the same voice as a
measurement the solver could not reach. `todos/body-measurements-spec.md` is the account.

**`build()` is a function of its measurements and nothing else.** The girth scales are
reset on every build and the calibration iterates to a tolerance rather than a fixed three
rounds; before 2026-11-28 they were carried between builds, and the same numbers gave a
different body depending on what had been built before.

## 2. What comes out

Every measurement is reproduced to **under a tenth of a millimetre**:

```
bust               asked    92 -> model   92.00   err  0.004 cm
underBust          asked    76 -> model   76.00   err  0.002 cm
waist              asked    72 -> model   72.00   err  0.002 cm
lowHip             asked    98 -> model   98.00   err  0.003 cm
neckCircumference  asked    36 -> model   36.00   err  0.002 cm
backLength         asked    41 -> model   41.00   err -0.000 cm
apexToApex         asked    19 -> model   19.00   err -0.000 cm
apex to waist, front     24.0 -> model   24.00   err  0.000 cm
```

That is the only honest test of a body generator: **measure the model the way a tape
would, and check it against what you typed.** `measure()` does exactly that, and the
**gate** is what runs it: `test/run.mjs` calls it at lines 80, 121, 130, 160, 170 and
223, including the unit round-trip and the belly and shape variants.

The viewer had a *measure the model* button beside it until 2026-11-27, printing this
table with `console.table`. It was removed on the user's call
([measure-button-spec.md](../todos/measure-button-spec.md)): its answer only ever
reached a browser console, where nobody holding a tape measure is looking, and the
question it asked was already the gate's. What the page still shows is `torso.M`, in
the HUD — the measurements that were *asked for*, not the ones the surface came out
at. Putting the `error` column in the HUD is the open proposal for the live body; no
control replaces the button.

Derived, not measured: bust projection **5.38 cm** and the apex at **21.9 cm above the
waist**. Both fall out of the solves.

## 3. How it is built

A stack of horizontal rings — low hip, high hip, waist, underbust, bust, chest,
shoulder, neck — each a superellipse solved to its girth, lofted, then displaced by the
shape fields.

Four things are solved numerically, by bisection, because each is monotone in its own
parameter:

1. **Neck height** from the back length (arc down the centre back to the waist).
2. **Bust apex height** from `front length − bust height`, which cancels the
   over-the-shoulder detour that a lofted torso has no shelf for.
3. **Bust projection** from the bust girth.
4. **Every ring's scale**, so its *measured* girth equals the measurement.

## 4. Four mistakes worth recording

**Double counting the bust.** The first version sized the bust ring to the measured bust
girth *and then added apex bumps on top*. The projection solve promptly railed into its
lower bound at 0.2 cm, because the ring was already as big as the measurement. The ring
at bust level is the **ribcage**; the apices are what take it from there to the measured
bust. Removing the double count also removed a calibration constant.

**Rings do not measure what they are named.** Even with the ribcage fix, the underbust
read **82 cm against 76 asked**, because the bust bumps bleed down onto the ring below.
A ring's nominal girth is not its measured girth once anything is added to the surface,
so each ring is now scaled until the tape agrees — and the arc solves are re-run,
because moving a ring moves the arcs that located it. Three rounds converge.

**Catmull-Rom gives the body wings.** The taper from the shoulder ring to the neck ring
is very sharp, and a Catmull-Rom spline overshoots on sharp turns, so the first render
had two pointed flanges where the shoulders should be. Replaced with a monotone cubic
(Fritsch–Carlson), which cannot overshoot: the surface now stays inside the
measurements that define it, and the test suite checks that nothing is wider than the
widest ring.

**The leg taper was zero at both ends.** The parameter that should run 0 at the crotch
and 1 at the knee read `(crotchDepth + y)` with `y` negative, so it hit 0 at the crotch
and clamped to 0 at the knee as well: every envelope ring from knee to crotch came out
identical, and the lower body was a straight tube. Visible instantly in a table of ring
widths, invisible in a render.

A fifth, from the previous model and found only when the new tests exercised it:
**`shoulderDrop` had never worked** — `point()` declared `y` with `const` and then
assigned to it, so the field threw the instant it was non-zero. Nothing had ever set it.

## 5. The lower body

Hips cannot be fitted from a tube that stops at the low hip, and skirts and dresses need
the legs. The ring stack now runs **knee to neck**:

```
ring         y      half-w  half-d   girth
knee       -58.0     10.9     6.2    57.2
midThigh   -40.0     12.8     8.3    70.1
crotch     -27.0     14.2     9.8    79.6
lowHip     -20.0     17.3    12.2    98.0     <- measured
highHip    -10.0     14.8    10.6    86.3
waist        0.0     12.6     9.1    72.0     <- measured
underBust   13.9     12.9     9.6    76.0     <- measured
bust        21.9     14.0    10.7    92.0     <- measured
chest       27.9     13.4    10.0    84.8
shoulder    33.6     19.6    10.4   103.0
neck        38.0      5.6     5.0    36.0     <- measured
```

**The body is a tube from the crotch up, and stops there.** Above the crotch a torso
really is one closed loop at every height; below it a body is *two* loops, one per leg,
and a tube parametrisation cannot express that. So below the crotch the body is legs:
articulated tapered tubes, not a surface.

Above the nape a short **neck column** continues, so that necklines and collars have
something to be cut against. No garment band reaches into it — `band()` tops out at the
nape — but it is there to cut against.

### What used to be there, and why it went

An earlier version carried the tube down to the knee as an *envelope* around both legs,
on the grounds that a skirt genuinely is that shape. It is. But a body is not, and
conflating the two had a visible cost: pose the legs and the envelope stayed put, so a
seated figure rendered as a vertical column with legs sticking out of it sideways. It
also made `landmarkV('knee')` mean something, which it should not.

The envelope is gone. A skirt is now drafted on the body **down to the crotch** and
extended to length with a chosen flare, which is how skirts are really drafted: below
the hip the body dictates nothing except how much room the legs need to move. That room
is still measured, by `legSpanAt()` off the leg tubes — it never needed the envelope.

`landmarkV('knee')` now refuses, with a message saying why.

New measurements: `thighGirth`, `kneeGirth`, `midThighGirth` (0 = taper smoothly),
`waistToHip`, `crotchDepth` (the rise), `waistToKnee`, `neckHeight`.

### Breadth and depth

A girth alone does not say what **shape** a cross section is: 98 cm of hip can be wide
and flat or narrow and deep, and they need different patterns. So the hip and the waist
take an optional breadth/depth pair.

Naming here follows apparel practice, which disagrees both with anthropometry and with
itself, so to be unambiguous:

| field | what it is | other names |
|---|---|---|
| `hipWidth` | low hip, side to side | *bitrochanteric breadth* (the bony version), *across hip* |
| `hipThickness` | low hip, front to back | *buttock depth*, *abdominal depth* |
| `waistToHip` | the **vertical** drop, waist to low hip | several drafting books call this one *hip depth* — which is exactly why the front-to-back measurement above is called thickness |

**One half of a pair is enough.** A breadth on its own fixes the aspect just as well as a
pair does, because the girth has already fixed the size: `ratioOf` solves for the ratio
whose ring is that wide at that girth. Until 2026-11-28 it took both halves and a single
measurement was inert — measured at 3 changed pixels in three sweeps, and now at 12 000
(`todos/body-measurements-spec.md` §4 question 5).

Giving a girth *and* a breadth *and* a depth over-determines the ellipse, so **girth wins
and sets the size, breadth and depth set the aspect ratio**, and `measure()` reports what
was achieved so the disagreement is visible:

```
hip 98 cm asked as 38 x 24  ->  36.0 x 22.9   girth still 98.0
hip 98 cm asked as 32 x 30  ->  30.6 x 28.9   girth still 98.0
```

### Named landmarks

Adding rings below the waist moved **every numeric `v`**. Anything holding a literal
silently started pointing somewhere else on the body, so landmarks now have names:

```js
body.landmarkV('waist')      // not 2/7, and no longer 2/7
body.band('skirt')           // { vLo, vHi } from crotch to waist
body.bandArea('bodice')      // 0.531 m2, vs 0.822 m2 for the whole body
```

`band()` knows five bands, and the viewer offers them as `covers` in the `pattern`
folder: `bodice` (low hip → neck), `skirt` (crotch → waist), `dress` (crotch →
neck), `torso` (low hip → shoulder) and `full`. **`full` is the same band as
`dress`** — both are `['crotch', 'neck']` — so it is a name with no behaviour of
its own. All five draft cleanly off the same body, and none of them reaches below
the crotch, because that is where the surface stops.

Measured on the page, 2026-11-28, on the default EU 38 body: `bodice` is `vLo`
0.1231 to `vHi` 0.8769, 56.6 cm of height and 0.531 m2; `skirt` 0.0120 to 0.3213,
25.0 cm and 0.230 m2; `dress` and `full` 0.0120 to 0.8769, 63.8 cm and 0.602 m2;
`torso` 0.1231 to 0.7658, 52.3 cm and 0.457 m2.

## 6. Arms, shoulders and poses

A full skinned game rig would buy animation this project has no use for. What it needs
from arms is an **armhole** and the ability to **move** and see what binds. So:

- The torso stays a clean `(u,v)` tube — everything downstream depends on that — and the
  arms are **jointed capsules** attached at shoulder joints **taken from the surface**, so
  they follow every deformation `point()` applies (`todos/arms-todo.md` item 7).
- **The arm is a chain of three tapered capsules, since 2026-11-29**: upper arm, then the
  forearm in two. Reading from the hand towards the shoulder the girth rises to a maximum
  before the elbow, dips *at* the elbow, then rises again to the biceps — which one
  capsule of constant radius cannot say, and nor can two, because the forearm's own
  maximum sits between the wrist and the elbow. Four stations, each from its own
  measurement: `wristGirth` (M18) 16, `forearmGirth` 26, `elbowGirth` 25 and
  `upperArmGirth` (M17) 28 cm on the default body, over `shoulderToElbow` (M16) 33 cm and
  `shoulderToWrist` (M15) 57.
- Three pose angles: **abduction** (raise), **flexion** (forward) and **`elbowFlex`**,
  which defaults to 0 so that every predefined pose is the straight arm it always was.
- The **armscye is found, not drawn**: it is the curve on the torso where the arm
  capsule comes within a margin of it. So it responds to back width, shoulder slope and
  pose instead of being an oval that has to be redrawn whenever the body changes.
- `includeArms` puts the arms into the collision test, so cloth cannot pass through a
  limb.

### The shoulder girdle moves, within about a centimetre

Since 2026-11-29 the torso itself responds to the arm, which it never did before:
`shoulderRaise` is a shrug and `scapularRise` is the share of an arm raise that belongs
to the girdle rather than the humerus, linear in `armRaise` as a constant 2:1
scapulohumeral ratio implies. The lift is zero at the neck ring and on the centre-back
line, which is exactly where `neckCircumference` and `backLength` are taken, so the
measurement round trip is untouched to 1e-6 — it is shaped to be safe rather than checked
afterwards. In the table above, the five poses whose armscye moved are the five with an
arm raised past rest; the other six are identical to the millimetre.

**It cannot move far, and that is the point.** The side of the body stops being monotone
in `y` between +1.25 and +1.50 cm of lift, measured — and `vOfY` inverts `y` to `v`, so a
folded meridian makes that function meaningless. There are only **2.14 cm** between the
shoulder ring and the neck ring for a shrug to happen in. So the lift is clamped to 0.55
of the available gap, −5.50 to +1.18 cm, and an ask beyond it is recorded in `unmet` and
shown in the HUD. `scapularRise` defaults to 1.0 cm per 90 degrees rather than the ~2 cm
a real shoulder probably rises **because this body cannot express 2 cm** — the same
branch-point limit as the armscye above, seen from another side, and an argument for
building the limbs as swept rings (`todos/arms-spec.md` D1) rather than a constant to
tune.

**The legs articulate the same way**: `legSpread` (abduction), `legForward` (hip
flexion, as in sitting) and `stride` (antisymmetric flexion, one leg forward and one
back). The garment surface stays the standing envelope and the limbs move through it.

Eleven predefined poses, which is what "movement" needs to be here — a handful of named
positions a garment has to survive, not an animation system:

```
pose                 armscye  cloth in the arm   fit on the torso alone
                        (cm)   verts   deepest   median gap  tension  verdict
Rest (standing)         45.9      18      3.82         1.00     0.17  good fit
Arms forward            48.5      12      3.53         1.00     0.17  good fit
Reach across            58.7      13      3.53         0.96     0.16  good fit
Arms raised             38.7      10      4.07         0.95     0.24  good fit
Arms overhead           37.7      10      4.33         0.95     0.26  good fit
Slouched                47.0      12      3.67         0.93     0.53  TOO SMALL - straining badly
Walking stride          45.8      18      3.74         1.00     0.17  good fit
Long stride             46.0      16      3.59         1.00     0.17  good fit
Climbing stairs         46.0      16      3.67         1.00     0.17  good fit
Sitting                 48.3      16      3.53         1.00     0.17  good fit
Legs apart              44.9      16      3.92         1.00     0.17  good fit
```

`node tools/arms.mjs` is the arm's own instrument: the girth profile, the shoulder joint
against the surface it hangs from, and the path over the outside of the elbow. That last
is **T4's number, for capsules**: bending to 90 degrees lengthens the outer path by
**6.33 cm** and shortens the inner by the same, against the `r * theta` the geometry
predicts (6.25); at 135 degrees it is 9.45 cm. Real skin does far more — +44 % at the
elbow — and closing that gap is what the envelope layer of `todos/arms-spec.md` section
7a would add. Capsules give the kinematic half of T4 and not the material half, and the
table says which is which.

`node tools/poses.mjs`, re-run 2026-11-29 **after the shoulder joint was taken from the
surface** (`todos/arms-todo.md` item 7). The two poses whose figures moved most are the
two where the joint was demonstrably wrong before: *Reach across* 54.7 -> 59.9 and
*Slouched* 41.1 -> 47.7, the first because the root now follows the torso's 9 degrees of
twist and the second because the root used to float 1.23 cm outside the body, which made
the armhole read smaller than it is. The other nine moved by about a centimetre. Read it
as three findings:

- **The armscye opens from 42 cm to 60 cm across the eleven poses.** That 18 cm is the
  range of motion a sleeve head and an armhole have to absorb, and it is measured here
  rather than taken on faith. It is narrowest with the arms overhead and widest
  *Reach across*; raising the arm narrows it, because the capsule swings up out of the
  torso.
- **The gores survive every posture on the torso alone** (0.15–0.17 % tension) except
  *Slouched*, which now reads **straining badly** rather than merely tight — round
  shoulders stretch the back, and the verdict crossed its threshold when the generator
  stopped carrying state between builds.
- **10–18 garment vertices sit inside the arm, up to 4.4 cm deep.** That is the armhole
  the pattern still does not have — deepest with the arm overhead, so the hole has to be
  cut for the worst pose, not the resting one.

### What a skirt has to survive

For a skirt the question is not whether it fits standing — it is whether you can walk or
sit in it. `legSpanAt(y)` returns the convex hull of both leg cross sections at a height:
**the smallest circumference that can pass over them**. `clearanceProfile()` compares
that against what the garment offers, at every height it covers.

`node tools/skirt_poses.mjs`, on an 8-gore knee-length skirt with 1.2 cm ease:

```
pose                worst spare   at height   needs   offers
Rest (standing)            9.6         -58     61.3     70.9
Walking stride           -19.6         -56     91.7     72.1   <-- BINDS
Long stride              -44.7         -52    119.2     74.5   <-- BINDS
Climbing stairs          -26.7         -48    103.7     77.0   <-- BINDS
Legs apart               -23.9         -56     95.9     72.1   <-- BINDS
Sitting                    n/a    legs near horizontal
```

Negative spare is **what a vent, a pleat or a slit exists to fix**, quantified. And note
where the binding happens: at −56 and −52 cm, *not* at the −58 cm hem. Stride and the
knee rises, so the hem clears while the thigh is jammed — which is why the metric has to
profile the whole band rather than check the hem.

Three corrections were needed to get there, all of which made the number look fine while
being wrong:

- **The cross section was sampled in a vertical window** rather than as a true plane
  intersection, so the taper across the window inflated the radius and the legs came out
  fatter than the envelope containing them. A horizontal plane cuts a tilted cylinder in
  an **ellipse**: semi-minor is the radius, semi-major is radius ÷ cos(tilt).
- **The envelope assumed perfectly vertical legs.** Two degrees of spread moves them a
  centimetre apart by the knee, and the envelope was then narrower than its own contents.
- **Sitting reported −182 cm of deficit.** Past about 70° from vertical a horizontal
  plane slices the thigh along its *length*, and the hull it returns is not a girth
  anything has to pass over: a skirt drapes across a lap, it does not thread over it.
  Now flagged rather than reported as a number that looks like one.

That last line is the honest limit of the current state. Draping with arm collision
switched on is meaningless until the gores are trimmed against the armscye: the cloth
has nowhere to go, gets pinned between torso and limb, and every pose reports a
disaster. So `tools/poses.mjs` drapes against the torso alone and uses the arms only for
what they can honestly answer. **Trimming the gores against the armscye loop** is a 2D
boolean against the panel outlines (`python3-shapely`, or the same offsetting code
already in `panels.js`), and it was named here as the next piece of work until
2026-11-29.

It is now downstream of a larger one. On that day the user asked for shoulders, arms and
forearms as a real body mesh with real movement — the shoulder rising with the arm, the
forearm tapering to the wrist, the elbow longer round the outside when bent, and the
shoulders able to shrug — which revises the position stated at the top of this section:
*what the project needs from arms is an armhole and the ability to move*, with the arms as
jointed capsules, was the answer to a narrower question. The requirements, the parameters
the form has and the ones it lacks, and the outside references are
[arms-spec.md](../todos/arms-spec.md) with its queue
[arms-todo.md](../todos/arms-todo.md). An armhole trimmed against a one-capsule arm would
have to be re-cut the moment the arm gains an elbow, which is why the order changed.
