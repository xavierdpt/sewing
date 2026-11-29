# 04 — The Software

A working prototype is in [`../app/`](../app/). This document explains what is built,
why it is built that way, and what comes next.

## 1. Stack decision

**TypeScript/JavaScript + three.js, no build step.** Reasons, in order of weight:

1. The expensive part of this project is iteration on geometry, not frame rate. A
   browser with a REPL beats a C++ compile cycle every time.
2. Pattern output is 2D vector art, and the browser is natively good at SVG. You get
   printing, PDF and laser-cutter files for free.
3. [FreeSewing](https://freesewing.dev/) is MIT-licensed JavaScript that already does
   parametric drafting, **seam-allowance path offsetting** and pattern layout. Being in
   the same language means you can hand it your panels directly.
4. Sharing a fitting result with a person is a URL.

three.js over Babylon.js: three has the larger ecosystem of geometry-processing
examples and a smaller surface area. Babylon's built-in gizmos and inspector are nicer
but you do not need a scene editor here.

**When to reach for something else:** this held for the geometry and broke for
the physics. Contact resolution written here as a point query per vertex let
the body through the cloth, and no amount of tuning fixed it; drape now goes
over HTTP to a side-car running Blender's C solver (`sim/`, and
[16-solvers.md](16-solvers.md)). The rule that survives is narrower than the
original one: **geometry here, hard contact elsewhere.** Everything up to the
weld — drafting, arranging, sewing, welding, measuring — is still JavaScript
that runs under plain node, and the sewing stayed because it measurably beats
the ready-made alternative.

For geometry specifically, reach for C++ only if you need libigl or
geometry-central directly (for boundary-first flattening, intrinsic
triangulations, or a proper ARAP solver) and the JS ports are not good
enough. Note `libigl-dev` is **not** packaged for this machine —
see [08-local-toolchain.md](08-local-toolchain.md). A Python side-car using
`scipy` plus a hand-rolled LSCM is the cheaper escape hatch, and all the heavy parts
here are sparse linear algebra you can hand to `scipy.sparse.linalg`.

**No npm.** `npm` is not installed and node is 18. The app uses an **import map** with
three.js vendored into `app/vendor/three/`, so it is a static directory: no build, no
`node_modules`, no toolchain rot. Serve it with `python3 -m http.server`.

## 2. Layout

```
app/
  index.html            import map + HUD + key bindings
  package.json          only to declare { "type": "module" } for node
  vendor/three/         three.module.js, OrbitControls, lil-gui  (pinned 0.169.0)
  js/
    geom.js             vectors, Catmull-Rom, triangle trigonometry. No deps.
    body.js             parametric measurement-driven body, and the only one
    assembly.js         vertices, triangles, edges, welding
    lattice.js          the quad grid on a surface, split into triangles
    relax.js            static constraint projection ("let it fall")
    sdf.js              signed distance field of the body
    cloth.js            XPBD: mass, gravity, friction, force-limited seams. BEING RETIRED
                        `bendScale` overrides bending.js's BEND_SCALE,
                        which is 1.8 since 2026-10-18, down from 30
                        (todos/18-validation.md 6.12)
    bending.js          the hinge stencils: a property of the mesh, not of a solver
    panels.js           shell -> flattenable panels
    patternio.js        the pattern file format, sew(), drape(), fitReport()
    patternedit.js      darts and spreads
    patternsvg.js       SVG pattern output, true scale, a view of the JSON
    formio.js           saving and loading the dress form
    fabricio.js         making, saving and loading a cloth. PHYSICAL fields
                        (gsm, Peirce bending length, strain limit, trellis
                        angle) with Blender's set derived, not authored --
                        the header says why, from todos/18-validation.md 6.12
    skirt.js            flared and gathered skirts
    skirtdarts.js       asymmetric darts on purpose: a symmetric garment hides mistakes
    testpieces.js       flat shapes whose drape is known in advance (the hollow disc)
    cantilever.js       the Peirce cantilever: bending length by bisecting
                        the free length to a 41.5 deg TIP, plus PUBLISHED_BEND.
                        Shared by tools/fabric.mjs, test/run.mjs and the
                        viewer's `tests > cantilever (Peirce)` -- the first
                        two used to have one each measuring different
                        quantities (docs/18 6.13)
    cusick.js           the Cusick drape test (BS 5058): DC on a 0-100 scale
                        where 100 is card -- the one number comparable with
                        a value a textile lab publishes. setupCusick /
                        measureCusick are split so the viewer and the tool
                        score with the same code; drapeTrace samples DC
                        against time, which is how the static equilibrium
                        was found
    droptest.js         let go of a piece of cloth in mid-air: the dynamic experiment
    assemble.js         arrange -> stitch -> weld
    arrange.js          STORED RIGID PLACEMENTS: the transform buttons
    clearance.js        how far the cloth is from the skin, everywhere
    drapejob.js         builds a side-car job; shared with node
    remote.js           posts the garment to the side-car; drapeRemote is
                        UNUSED by the page since 2026-10-16 (16-solvers.md s4)
    telemetry.js        what the viewer tells the side-car about itself
    wasmcloth.js        src/sewcloth compiled to wasm, driven from the page
    wasmcloth.test.mjs  its own checks
    drapewasm.js        drape in the page: one solve, same shape as drapeRemote
    sewwasm.js          sew in the page: a frame at a time, deliberately not drapewasm
    table.js            the cutting table
    dockui.js           the menubar, its menus, its floating dialogs and the
                        toolbar under the bar (docs/17)
    main.js             the only file that imports three.js
sim/                    THE DRAPE SIDE-CAR -- see docs/16-solvers.md
  server.py             stdlib HTTP: POST /drape, GET /health
  blender_drape.py      the job, run inside headless Blender
  drape.mjs             the same, driven from node
  cipc/                 C-IPC, built as a reference oracle, not integrated
    Codim-IPC/          submodule, branch ubuntu-24.04 (four build fixes)
    build_cipc.sh       configure and make
    fabrics.md          its MEASURED fabric parameters vs this project's
src/                    UNPACKED UPSTREAM SOURCE, not this project's code (rule 8)
  sewcloth/             the solver this project ships: Blender-derived, wasm
  blender-fork/         Blender's own source, and two builds of it
  seamly2d/             read for its pattern model
  asm-reference/
tools/
  trace.mjs             arrange -> sew -> weld -> drape, as numbers
  check_sidecar.mjs     round-trip a garment over HTTP
  drape_blender.mjs     this solver against Blender's, same metric. Its
                        fixture is sewn by OUR solver, so sewing changes move
                        Blender's column too; BEND_SCALE is pinned at that
                        step, other terms are not (todos/18-validation.md 6.15)
                        --fabric <name> | --all   sweep the presets by stiffness
                        --edges 1.5,3,4.5         sweep the mesh resolution
                        --no-collider             diagnostic: OURS drapes in
                                                  free air, Blender keeps the
                                                  body. Not a fair comparison
                        --settle <s>              settle budget; 6 is too few
                                                  at a fine mesh, and an
                                                  unsettled row is not a
                                                  measurement
  sew_blender.mjs       this project's sewing against Blender's
  to_blender.mjs        put the garment after W into Blender's own window
  make_pattern.mjs      draft a fitted bodice and write a printable SVG
  try_pattern.mjs       draft for one body, sew onto another, report the fit
  assemble.mjs          arrange, stitch, then drop the pieces
  skirt.mjs             flared and gathered panels, draped and printed
  darts.mjs             do a dart's two legs pair up as a sewer would pair them?
  edits.mjs             every cutting-table edit, and what each costs
  drop_disc.mjs         the drop test from the command line
  accordion.mjs         has the cloth thickness? fold a strip, drop it, measure
  fabric.mjs            what the fabrics in cloth.js actually DO, measured
                        (minutes per fabric; streams a line as each resolves)
                        --mesh-law  measured bending length against element
                                    size: the sweep that showed the excess is
                                    a plateau, not a clean function of edge/c
  shearnet.mjs          how much curvature fabric shear absorbs for free
  poses.mjs             range of motion: draft at rest, then make the body move
  skirt_poses.mjs       can you walk in it? can you sit down in it?
  wasmclip.mjs          where the body comes through when the VIEWER drapes it
  sweep.mjs             module size vs seam length vs fit
  ease_sweep.mjs        how much ease the chord sag forces on you
  drape_coefficient.mjs the Cusick drape test, per preset, against published
                        class bands (todos/18-validation.md Step 2)
                        --trace    DC against time, which is how the static
                                   equilibrium was found
                        --bend / --stretch / --sweeps   override one solver
                                   term at a time: the discriminators that
                                   narrowed the defect down to BEND_SCALE
                        --no-drag / --no-damping / --jitter   the three
                                   candidates these ruled out
                        --bend-scale <x>   test a BEND_SCALE other than the
                                   shipped 1.8
  profile.mjs           where the solver spends its time: ask V8, not a guess
  viewshot.py           drive the real page headlessly, as a PNG (docs/17)
test/
  run.mjs               headless checks of the entire pipeline -- THE GATE
  drape_wasm.mjs        the real garment in wasm: what it costs, and does it
                        stay out of the body
```

This tree had drifted by **26 files** before 2026-10-17 — eleven modules and
fifteen tools that existed and were not written down, including the whole wasm
path (`wasmcloth.js`, `drapewasm.js`, `sewwasm.js`) and `src/`. A map that is
missing a third of the territory is worse than no map, because it is read as
complete: rule 5 says to read this project's own documents before proposing a
direction, and that is only safe while they say what is there.

**The one architectural rule:** every geometry module is plain JavaScript with no
three.js import, so the whole pipeline runs under node. That now includes the
modules the side-car needs (`drapejob.js`, `clearance.js`), which is why they
live in `app/js` rather than in `sim/`: the browser has to fetch them, and the
headless checks have to exercise the same code the viewer does. `test/run.mjs` exercises the
body, the grid, relaxation, the pattern path, the cloth and the exporters — with no
browser. That
is what makes the geometry claims in [01-geometry.md](01-geometry.md) checkable rather
than asserted.

```
node test/run.mjs          # the whole pipeline, 259 assertions
node tools/trace.mjs       # arrange -> sew -> weld -> drape, as a table
python3 sim/server.py      # the drape side-car the viewer talks to
node tools/sweep.mjs       # module size trade-off table
node tools/ease_sweep.mjs
```

## 3. The body

No human torso mesh exists in the Debian/Ubuntu archive (`apt-file` turns up only the
**Atlas humanoid robot's** torso STLs), so the body is generated from measurements
rather than imported.

### Parametric (`body.js`) — the body

A stack of horizontal rings — hip, high hip, waist, underbust, bust, chest, shoulder,
neck — each a **superellipse** in the lateral/front-back plane, solved so its perimeter
matches the measured girth, lofted with Catmull-Rom, plus Gaussian bust apices and
asymmetry fields. Measured output: a 72 cm asked-for waist comes out at 72.2 cm.

This is the right body because the project's premise is that standard sizes do not
fit. It also carries the fields that matter for that premise and that no scan-driven
pipeline will give you as knobs:

```js
shoulderDrop  // one shoulder lower, in cm
lateralShift  // lateral spine deviation
bustAsym      // left/right cup difference
rotation      // shoulder-girdle rotation about the vertical
```

## 7. What to build next, in order

1. **Adaptive grid size.** Compute principal curvature over the body and subdivide
   the grid where the chord sag `h²/(8R)` exceeds the ease budget, instead of using one
   cell size over the whole band.
2. **Darts and coarsening** — [01-geometry.md](01-geometry.md) §8, the step that turns
   this from a curiosity into a pattern. Greedily merge near-coplanar tiles into
   polygonal panels, convert residual defect to darts, emit 6–9 panels. This is the
   actual deliverable of the whole system.
3. **2D unfold and nest** — trivial for triangles (they are already flat; see §8 of doc
   01: zero stretch distortion), then pack with seam allowances, notches, tile IDs,
   fastener hole positions and an assembly map. Hand the panels to FreeSewing for
   offsetting and layout, emit SVG and DXF.
4. **Seam take-up parameters** — the empirical bias-stretch corrections from the gored
   skirt tradition (0.5–1 cm per panel depending on count). Pure geometry gets this
   wrong; expose it per seam.
5. **Fabric shear.** Currently every tile is rigid. Real woven shears 15–25° and absorbs
   curvature for free, so the solver over-segments. Add a per-tile shear allowance and
   watch the required tile count drop.
6. **Fastener layout** — place snaps/eyelets along every edge at the spacing from
   [02-joining.md](02-joining.md), count them, cost them, and emit their coordinates
   into the cut file.
7. **Quad regions for the skirt** — [01-geometry.md](01-geometry.md) §4/§5. Below the
   waist, build quads and let them shear.
8. ~~Load a real scan and fit the measurements to it.~~ **Withdrawn 2026-11-27** —
   nobody is making scans, and the OBJ adapter is gone
   ([../todos/body-source-spec.md](../todos/body-source-spec.md)).

## 8. Running it

```bash
cd app && python3 -m http.server 8777
# then open http://127.0.0.1:8777/
```

Or in docker, which needs docker and nothing else — no emscripten, no gcc, no Node,
no Python. Two images, two commands: a build image that compiles `src/sewcloth` and
runs its tests, and a run image with `python3` and the page.

```bash
./docker/app/appdocker.sh build    # the build image, then the run image
./docker/app/appdocker.sh start    # the viewer on http://127.0.0.1:8777
./docker/app/appdocker.sh stop     # or logs, or status
```

The page is baked into the run image rather than mounted, so editing `app/js/` and
reloading wants the host server above. The wasm the image serves is compiled in the
build image. `app/wasm/` is no longer committed (2026-11-29): it is written by
`src/sewcloth/build.sh` on a host and by this image in the container, so the page's
solver is always built from the `sewcloth.c` beside it rather than stored next to it.
The two were measured byte-identical on 2026-11-26, back when there were two.
`docker/knowledge-tree/` is a *different* pair of images, for the knowledge
tree's own browser on `:3001`, and serves none of this.

Keys, read off the handler rather than off the help strip. The strip said
`T try on` and omitted `X` until 2026-11-28, when it was checked key by key
against the handler and corrected with the actions menu
([action-menus-spec.md](../todos/action-menus-spec.md) §4); the two now agree,
and the agreement was driven, not read. **`K` and `T` are entries on the
actions menu as well as keys** — `draft, sew and hang it [K]` and `put the
pieces on the table [T]`, moved there from the panel on 2026-11-29 — which
leaves `space`, `D` and `C` as the keys whose only control is still
a row in the panel — `U` left it on 2026-11-29 for the cutting table's
toolbar, where `undo [U]` is an entry on the `the table ▾` dropdown
([cutting-table-dialog-spec.md](../todos/cutting-table-dialog-spec.md)) — `A` left it on 2026-11-29 with the rest of `select` and
`move the selection`, for the window `J` opens
([arrange-dialog-spec.md](../todos/arrange-dialog-spec.md)). **`W` has a button of its own as well**, in the `sew the
seams` dialog that the actions menu's `2. sew / stop the seams [W]` entry
opens, beside the six numbers the pass reads
([sew-dialog-spec.md](../todos/sew-dialog-spec.md)). **`J` has one too**, in
the `flare and gathers` dialog on the `patterns` menu, where the flared
skirt's draft arguments live since 2026-11-29
([patterns-menu-spec.md](../todos/patterns-menu-spec.md)):

`space` play/pause, or relax 20 where there is no simulation · `E` export OBJ · `P` print the pattern ·
`I` import a pattern · `T` open the **cutting table** · `U` undo a table edit ·
`X` weld what closed and drop it ·
`D` drop test · `A` accordion drop · `K` draft and hang a skirt ·
`J` lay the pieces out · `W` sew / stop the seams ·
`C` cycle colour mode (defect / strain / fit / plain).

`R` rebuild, `Q` requantise, `S` settle and `G` grow were listed here until
2026-11-28; they belonged to the tiled shell and went with the standard-triangle
library ([tile-library-spec.md](../todos/tile-library-spec.md)).
**`space` means one of two things**: the handler reads `if (sim) playing = !playing; else doRelax(20)`,
so it relaxes exactly where there is a mesh and no simulation — the
`try the current pattern on` — on the **actions** menu since 2026-11-28, not in
the panel — and **I**, which sew and drape a pattern
geometrically and build no `Cloth`. Measured 2026-11-28 by driving the served
page: there `space` moved the garment 2.54 cm; with a skirt hanging, which does
have a simulation, it moved it 0.0000 cm and paused the cloth instead; on a page
with nothing in it, it does nothing, since `doRelax` returns at once without an
assembly. The key is hard-coded to 20 sweeps, so it also ignores `iters`, which
the panel's own `relax` button honours.

**While pieces are laid out for arranging, a different map is in force** and takes
the key first (`arrangeKey`) — and since 2026-11-29 the window `J` opens,
`select and move the pieces`, holds the same operations as buttons: `A` select all · `N` select none ·
`M` mirror · `F` flip · `0` reset · `X` finish and weld · arrows nudge ·
`[` `]` spin · `;` `'` tilt, with `shift` ×5 and `alt` ×0.2. So `A` means
one thing on the table and another off it. **`G` was `select adjacent` and is
gone, key and all**, on 2026-11-29: what one press really selected was not the
next piece along ([arrange-dialog-todo.md](../todos/arrange-dialog-todo.md)
items 5 and 6). It is now bound to nothing, in either map.

The controls live in a menubar of floating dialogs and, still, one lil-gui panel —
[17-interface.md](17-interface.md), which also carries how much of that migration is
done. The body left the panel on 2026-11-27: the measurements, the shape and
asymmetry fields, the poses and the limbs are five dialogs under a `body ▾` menu
([body-dialog-spec.md](../todos/body-dialog-spec.md)). `fit (static, no physics)`
followed on 2026-11-28, as a single `fit` entry rather than a menu, since it has no
subfolders ([fit-dialog-spec.md](../todos/fit-dialog-spec.md)); the bar reads
`(unsaved) · body ▾ · fit · patterns ▾ · actions ▾ · import / export ▾ · files · cloth · tests ▾`
and **three sections are left in the panel**, 12 rows, measured on the served
container 2026-11-29. The two pattern producers went that day, onto a
`patterns ▾` menu named for what its dialogs make: the flared skirt
([patterns-menu-spec.md](../todos/patterns-menu-spec.md)) and the band drafter
([pattern-dialog-spec.md](../todos/pattern-dialog-spec.md)), each with the
press that uses its arguments as its last button. Nothing left in the panel is
used to make a garment. Three dialogs are on no bar entry at all: the arranging
window, which `J` opens, and the cutting table's two. The panel still exposes ease and every solver weight. `asm`, `sim`, `garment`, `torso`, `params`,
`relax` and `buildGridShell` are on `globalThis` for console work — `asm`, `sim` and
`garment` through getters, so they are live rather than a snapshot — beside the
`__`-prefixed helpers a script drives the page with: `__pump`, `__dbg`, `__sel`,
`__ranges`, `__flushTelemetry` and, since 2026-11-29, `__placements()`, which
returns where the selected pieces are. `quantize`,
`settle` and `LIBRARY` were there until 2026-11-28 and went with the tile library.

**No control in the page answers into the console any more.** Fourteen did — eleven of
them rows whose whole effect was a `console.table`, plus the body's three — and
thirteen were removed on 2026-11-27 at the user's instruction
([console-readouts-spec.md](../todos/console-readouts-spec.md) and
[measure-button-spec.md](../todos/measure-button-spec.md)). **The eleventh was found on
2026-11-29**, when the user asked what `where are they? (numbers)` did: it was in
`sewing by hand`'s `select` folder, the 2026-11-27 pass had missed it, and this
sentence was wrong for two days. The user: *"Remove the button, but keep the feature
so that you can use it when investigating things"* — so the row is gone and the
measurement is `__placements()` ([console-readouts-todo.md](../todos/console-readouts-todo.md)
item 5). The measurements behind
them all remain and are reached from `tools/` or from the console directly; what went
is the button that looked like it did nothing. A handler that does real work and
logs what it did — `true the darts`, `replay these edits onto this body`, the weld
report — is not one of these and stayed.

Colour-by-defect is the view to live in: orange is positive Gaussian curvature (domes —
bust, shoulder), blue is negative (saddles — waist, underarm), grey is flat. It is a
direct readout of where darts would have to go.
