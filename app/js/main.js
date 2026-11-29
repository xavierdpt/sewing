// Viewer + controls. This is the only file that knows about three.js; all the
// geometry lives in the plain-JS modules so it can be tested under node
// (see test/run.mjs).

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import GUI from 'lil-gui';

import { Body, SIZE_CHART, measurementRanges, coupledEdit, BELLY, BUTTOCKS, POSTURE, POSES, SHOULDER_SLOPE, INCH,
  LENGTH_KEYS } from './body.js';
import { Assembly } from './assembly.js';
import { buildGridShell } from './lattice.js';
import { relax, faceClearanceReport } from './relax.js';
import { makePattern } from './panels.js';
import { patternSVG } from './patternsvg.js';
import { exportPatternJSON, importPatternJSON, sew, drape, fitField, fitReport,
  sewFlat } from './patternio.js';
import { Cloth, BodyCollider, FABRICS, rigidityOf } from './cloth.js';
import { annulusPattern, rectanglePattern } from './testpieces.js';
import { setupCusick, measureCusick, verdictFor, PUBLISHED_DC } from './cusick.js';
import { peirce, PUBLISHED_BEND } from './cantilever.js';
import { neckFrame, floorOf, accordion, besideTheBody, dropOutcome } from './droptest.js';
import { flaredSkirtPattern, placeSkirt, hemProfile, assemblyReport,
  waistRing } from './skirt.js';
import { layOut, weldStitched } from './assemble.js';
import { asymmetricDarts, dartedSkirt } from './skirtdarts.js';
import * as arrange from './arrange.js';
import { DEFAULT_URL } from './remote.js';
import { sewclothModule, buildDrapeCloth, readBack } from './drapewasm.js';
import { WasmSewing } from './sewwasm.js';
import { startTelemetry, tlog, flushTelemetry } from './telemetry.js';
import { clearance } from './clearance.js';
import { PatternTable } from './table.js';
import { IMPLEMENTED, PLANNED, isPlanned, toolLabel, plannedMessage } from './patternedit.js';
import { sub, add, mul, cross, norm, dist, DEG } from './geom.js';
import { MenuBar } from './dockui.js';
import { exportFormJSON, importFormJSON, applyForm, formFileName } from './formio.js';

// ----------------------------------------------------------------- scene

const container = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x14161a);
scene.fog = new THREE.Fog(0x14161a, 160, 420);

const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.5, 2000);
camera.position.set(72, 18, 108);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 6, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;

scene.add(new THREE.HemisphereLight(0x9fb4d0, 0x2a241c, 0.65));
const key = new THREE.DirectionalLight(0xfff3e0, 1.9);
key.position.set(60, 90, 70);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0015;
key.shadow.normalBias = 0.5;
Object.assign(key.shadow.camera, { left: -70, right: 70, top: 90, bottom: -50, near: 10, far: 300 });
scene.add(key);
const rim = new THREE.DirectionalLight(0x6f8fc0, 0.7);
rim.position.set(-70, 30, -60);
scene.add(rim);
// A low front fill, so the undersides of the bust and the seat are not read as
// holes. With only a high key light a convex bulge looks concave.
const fill = new THREE.DirectionalLight(0xffe8d0, 0.55);
fill.position.set(10, -30, 90);
scene.add(fill);
// The arms sit at the far left and right, so their visible faces point along
// -x and +x and catch neither the key nor the front fill -- which made them
// read as flat blue slabs rather than limbs.
for (const x of [-90, 90]) {
  const side = new THREE.DirectionalLight(0xdfe6ef, 0.35);
  side.position.set(x, 25, 20);
  scene.add(side);
}

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(150, 64).rotateX(-Math.PI / 2),
  new THREE.ShadowMaterial({ opacity: 0.35 }),
);
ground.receiveShadow = true;
scene.add(ground);
const grid = new THREE.GridHelper(260, 52, 0x2a2e36, 0x22252c);
scene.add(grid);

/** Stand the body on the floor and frame it, whatever its height. */
function frameScene(reset = false) {
  // the body's own yMin is the crotch now; the legs hang below it
  const legFloor = (torso.heights && torso.heights.knee !== undefined)
    ? torso.heights.knee : Infinity;
  const base = Math.min(torso.yMin !== undefined ? torso.yMin : -24, legFloor);
  const floor = base - 2;
  ground.position.y = floor;
  grid.position.y = floor + 0.1;
  Object.assign(key.shadow.camera, {
    left: -80, right: 80, top: 110, bottom: floor - 10, near: 10, far: 340,
  });
  key.shadow.camera.updateProjectionMatrix();
  if (reset) {
    const top = torso.yMax !== undefined ? torso.yMax : 40;
    const mid = (floor + top) / 2;
    const span = Math.max(40, top - floor);
    controls.target.set(0, mid, 0);
    camera.position.set(span * 0.62, mid + span * 0.26, span * 1.45);
    controls.update();
  }
}

/**
 * Point the camera at a test piece standing away from the body.
 *
 * `frameScene(true)` frames the BODY, which is right for a garment and wrong
 * for a specimen on a stand beside it: the Cusick disc was dropped correctly,
 * measured correctly, and sat off the edge of the screen, which is a test you
 * cannot watch. Anything placed with `besideTheBody` needs this.
 */
function frameOn(centre, radiusCm) {
  const span = Math.max(30, radiusCm * 2.6);
  controls.target.set(centre[0], centre[1], centre[2]);
  camera.position.set(centre[0] + span * 0.55, centre[1] + span * 0.42, centre[2] + span * 1.1);
  controls.update();
}

// ------------------------------------------------------------ app state

const params = {
  formName: 'form',           // what a saved dress form is called
  // Ease must clear the chord sag of a flat tile over a curved region --
  // h^2/(8R), so ~1.25 cm for an 8 cm tile over a 10 cm radius bust. Less than
  // that and the body pokes through the facets, which is correct behaviour but
  // looks like a rendering bug.
  ease: 2.2,                  // cm
  vLo: 0.31, vHi: 0.99,          // replaced at startup by torso.band('bodice')
  wrap: true,
  front: false,               // build only the front half
  colour: 'defect',           // 'defect' | 'strain' | 'tile' | 'gore' | 'fit' | 'plain'
  showTiles: true,
  showSeams: true,
  showArms: true, showArmscye: true, armsCollide: true,
  showLegs: true, legsCollide: true,
  garment: 'bodice',
  pose: 'Rest (standing)',
  sizePreset: 'EU 38',
  // relaxation
  iters: 20, attract: 0.40, push: 1.0, gravity: 0.0, tangentDrift: 1,
  edgeStiffness: 1.0, edgePasses: 4, faceClearance: 0.5,
  // growth
  // pattern
  gores: 8, patternRows: 36, seamAllowanceCm: 1.0, fabricWidthCm: 140,
  gravity: 0.005, drapeIters: 140,
  // the drop test
  holeR: 7.5, discR: 28, discEdge: 2.2, dropCm: 4,
  fabric: 'cotton poplin', friction: 0.4, substeps: 10,
  // 0 means "use the fabric's own value"
  internalDamping: 0, terminalCmPerSec: 150,
  // the flared / gathered skirt
  skirtPanels: 4, skirtHemCm: 160, skirtLengthCm: 55, skirtGather: 1.0,
  skirtEaseCm: 1.0, skirtEdge: 3.0,
  // assembling from separate pieces
  // the accordion drop: a pleated strip, dropped to see whether the heap it
  // lands in has any thickness
  accWidthCm: 20, accLengthCm: 60, accPleatCm: 10, accGapCm: 1.2, accAngleDeg: 45,
  accEdge: 2.0, accDropCm: 10,
  standoffCm: 6, stitchSeconds: 2.5, pinWaist: true,
  // How far from the body's waist LEVEL the top ring may be and still have a
  // waistband pinned to it. Beyond this there is nothing to pin to and the
  // garment falls instead -- see waistPinReach().
  waistPinReachCm: 10,
  // Sewing by hand (docs/15-manual-sewing.md). `stepCm` and `stepDeg` are how
  // far one press of a transform button moves the selection.
  stepCm: 1, stepDeg: 5, weldTolCm: 0.25,
  // How much bigger than drafted the TEST darts are cut. The fixture's own
  // intakes are 4.6-13.2 deg, which on this skirt is a notch 3.96 cm across
  // at its widest -- geometrically there, and nearly invisible on a 106 cm
  // panel with the next panel standing behind it. Doubling them gives 7.2 cm,
  // which is what someone pressing J actually sees. It is a fixture: being
  // visible is the point, and the knob says so rather than the fixture
  // pretending to be a drafted dart. See app/js/skirtdarts.js.
  // W SEWS IN WASM. There is no second backend behind a switch any more:
  // src/sewcloth is the solver, cloth.js's sewing is on its way out
  // (todos/19-todo.md item 1 step 6), and a switch between two implementations
  // of the same algorithm is a thing that silently decides which one a bug
  // report is about.
  //
  // What that costs today, stated rather than hidden: on the DARTED fixture
  // the wasm pass leaves a worst gap of about 1.8 cm where cloth.js reached
  // 0.324 cm -- a dart pulls against its own panel rather than dragging a
  // neighbour, and sewcloth's stretch is implicit springs where cloth.js
  // sweeps a distance constraint. The plain skirt closes to 0.172 cm. Step 5b
  // is that fix, and the HUD reports the gap either way, so a seam that did
  // not close is visible rather than inferred.
  dartScale: 2,
  // On by default: the asymmetric darts exist to be tested with, and a
  // symmetric garment hides the mistakes they are there to expose
  // (app/js/skirtdarts.js). Off gives the plain four-panel skirt.
  skirtDarts: true,
  // WHERE THE DRAPE RUNS: in this page, in wasm, and nowhere else.
  //
  // It used to go to the side-car over HTTP, because this project's own
  // solver resolves contact as a point query per vertex -- it holds the cloth
  // off the body at its VERTICES and nowhere else, and the figure comes
  // through the triangles between them. That is still true of cloth.js and is
  // why the drape left it (docs/16-solvers.md section 3). It is no longer a
  // reason to leave the page: sewcloth reaches the same clearance as stock
  // Blender -- 0 % of the cloth's area inside the body, measured over the
  // surface rather than at its corners -- in 1.5 s against the side-car's
  // 90.7 s (section 3b). The round trip bought nothing anyone watching a
  // garment fall could see.
  //
  // Blender remains the ORACLE and is reachable from the instruments
  // (`node tools/trace.mjs --sidecar`, `node tools/drape_blender.mjs`), which
  // is where a reference run belongs. It is not in the interactive path.
  drapeSeconds: 6,
  // sim/server.py also serves telemetry, which is all this url is still for.
  serverUrl: DEFAULT_URL,
  // Draw the body inset by half the cloth's thickness, which is the half of
  // the cloth the renderer otherwise leaves out. Capped at that; it is not a
  // knob for hiding penetration.
  bodyInsetCm: 0.2, clothThicknessCm: 0.4,
  // Send what the viewer measures to the side-car, so it can be read without
  // someone copying a browser console by hand.
  telemetry: true,
  // How fast a seam is drawn closed, cm/s. Constant: the seam is fed at this
  // rate rather than pulled towards zero, so it never accelerates.
  sewSpeedCmPerSec: 4,
  stitchColour: 'tension',        // 'tension' | 'seam'
  maxTensionGf: 250, stitchSoftness: 60,
  // Whether a seam that cannot be closed is welded anyway. Off is the honest
  // setting and the default; on is the old behaviour, kept because it is the
  // control case the new one is measured against.
  forceSeamsShut: false,
  // the cutting table
  tool: 'select', intakeDeg: 15, spreadDeg: 20,
  mirrorMode: 'copy', joinToleranceCm: 0.5, grainDeg: 90,
  hemAllowanceCm: 2.0,
  selfCollision: true, clothColour: 'stretch', slowMo: 1,
  // Collide edge midpoints as well as vertices while ARRANGING, so the body
  // does not bulge through the middle of a triangle while the cloth is still
  // bridging between a handful of contacts. Off for free drape, where it costs
  // the drop test its settle. See docs/15-manual-sewing.md.
  edgeCollision: true,

  // The Cusick drape test. Standard geometry is a 30 cm specimen on an 18 cm
  // support, which is what the published class bands are for, so these are the
  // defaults and the readout says when they have been moved off them.
  cusickSpecimenR: 15,
  cusickSupportR: 9,
  cusickEdge: 1.2,
  // read-only readouts, filled by measureCusickNow()
  cusickDC: 0,
  cusickFolds: 0,
  cusickVerdict: 'not measured yet',

  // The Peirce cantilever. The element is 0.6 cm because that is where the
  // measurement is both converged and cheap: 1.793 cm against an asked 1.7
  // at 20 substeps, 1.815 at 160, and ten seconds rather than two hundred
  // (todos/18-validation.md 6.12). The auto mesh is too fine to converge at
  // the substep count the page runs.
  bendEdge: 0.6,
  bendMeasuredCm: 0,
  bendVerdict: 'not measured yet',
};

// when a pattern has been sewn onto the body, this holds the fit result
let garment = null;
let fit = null;
// the pattern currently in hand: imported from disk, or last drafted. Exports
// come from THIS, so a pattern loaded from a file can be re-exported to SVG
// without being silently regenerated from the body on screen.
let loadedPattern = null;
let loadedName = null;

let asm = null;
let sim = null;              // the running cloth simulation, if any
// When a garment is being assembled from separate pieces, this holds what is
// needed to weld it once the seams are closed.
let assembling = null;
// what the drape side-car is doing, for the HUD
let drapeRun = null;   // the in-page drape: running / done / failed
// The sewing, when it runs in wasm: a garment being sewn, alive across frames
// for the length of one pass. Null between passes, and null throughout if the
// backend is cloth.js.
let wasmSew = null;
// The drape, while it is falling: a cloth that lives across frames, stepped
// from the render loop. It used to run to completion inside one call, which
// froze the page for thirteen seconds and then showed the settled garment
// without anyone seeing it fall.
let wasmDrape = null;
// Frames arriving from the side-car, waiting to be shown. The render loop
// drains this instead of stepping the local solver: ONE set of computations,
// by the solver that gets contact right, and you watch that one fall.
let clothMesh = null;
let playing = false;
let bodyMesh = null;
let armMesh = null;
let legMesh = null;
let armscyeLines = null;
let tileMesh = null;
let seamLines = null;

const busy = document.getElementById('busy');
/**
 * Run something slow with the busy overlay up.
 *
 * The work is deferred so the overlay gets painted first -- rAF, then a
 * timeout, is what reliably puts a paint between the two in a real browser.
 * But headless Chrome never fires rAF (see `__pump`), so under
 * `tools/viewshot.py` the rAF path meant the work NEVER RAN: a scripted
 * `startDrop()` returned cleanly, built nothing, and left `sim` null, so
 * every headless check of a drop was measuring an empty scene. Hence the
 * race: whichever of the two fires first does the work, once.
 */
const withBusy = (label, fn) => {
  busy.textContent = label; busy.style.display = 'grid';
  let ran = false;
  const go = () => {
    if (ran) return;
    ran = true;
    try { fn(); } finally { busy.style.display = 'none'; }
  };
  requestAnimationFrame(() => { setTimeout(go, 0); });
  // the fallback, for any context where rAF does not tick
  setTimeout(go, 50);
};

// --------------------------------------------------------------- surfaces

const torso = new Body();
// The measurements as they stood before the edit in progress, for the
// coupling in the measurement form: lil-gui has already written the new value
// into `torso.m` by the time the handler runs, so the delta has to come from
// somewhere else. Kept in step by refreshBody(). It is the whole set and not
// one field, because the first version kept only the bust and then used it as
// the previous value of whatever had been edited -- a back length moved to
// 35.5 was read as a change of -56.5 cm and dragged its partners to their
// floors.
let lastM = { ...torso.m };

/**
 * The body, drawn inset by half the cloth's thickness.
 *
 * Not a cheat, and the distinction matters. The solver models cloth with a
 * real thickness (`clothThickness`, 0.4 cm) and holds its MID-SURFACE that
 * far off the skin -- but the renderer draws the cloth as a zero-thickness
 * sheet sitting exactly on its mid-surface, and draws the skin at the skin.
 * So the near half of the cloth's own body is simply missing from the
 * picture, and the figure reads as poking through wherever the sheet is
 * within half a thickness of it. Garment software renders the offset for
 * precisely this reason.
 *
 * What this does NOT do is hide solver error. It is clamped to half the
 * modelled thickness, which is the amount that is physically there; the HUD
 * goes on reporting the true clearance from `penetration()`, measured against
 * the real surface, so anything deeper than the cloth is thick still shows up
 * as a number and still shows up on screen.
 */
function buildBodyMesh() {
  if (bodyMesh) { scene.remove(bodyMesh); bodyMesh.geometry.dispose(); }
  const d = torso.mesh({ nu: 110, nv: 80 });
  const inset = Math.max(0, Math.min(params.bodyInsetCm, params.clothThicknessCm / 2));
  const pos = inset > 0
    ? d.positions.map((v, i) => v - d.normals[i] * inset)
    : d.positions;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(d.normals, 3));
  g.setIndex(d.indices);
  bodyMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    color: 0x6b6256, roughness: 0.92, metalness: 0.0,
    side: THREE.DoubleSide,
  }));
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  scene.add(bodyMesh);
  frameScene();
  buildArms();
}

/** Arms, shoulder joints and the armscye they carve. */
function buildArms() {
  for (const m of [armMesh, armscyeLines]) {
    if (m) { scene.remove(m); m.geometry.dispose(); }
  }
  if (legMesh) { scene.remove(legMesh); legMesh.geometry.dispose(); legMesh = null; }
  armMesh = null; armscyeLines = null;
  torso.includeArms = params.armsCollide;
  torso.includeLegs = params.legsCollide;

  const ld = torso.legMesh();
  const lg2 = new THREE.BufferGeometry();
  lg2.setAttribute('position', new THREE.Float32BufferAttribute(ld.positions, 3));
  lg2.setAttribute('normal', new THREE.Float32BufferAttribute(ld.normals, 3));
  lg2.setIndex(ld.indices);
  legMesh = new THREE.Mesh(lg2, new THREE.MeshStandardMaterial({
    color: 0x5d564c, roughness: 0.92, side: THREE.DoubleSide,
  }));
  legMesh.castShadow = true;
  legMesh.visible = params.showLegs;
  scene.add(legMesh);

  const d = torso.armMesh();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(d.positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(d.normals, 3));
  g.setIndex(d.indices);
  armMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    color: 0x5d564c, roughness: 0.92, side: THREE.DoubleSide,
  }));
  armMesh.castShadow = true;
  armMesh.visible = params.showArms;
  scene.add(armMesh);

  const pts = [];
  for (const side of [-1, 1]) {
    const loop = torso.armscye(side);
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i].p, b = loop[(i + 1) % loop.length].p;
      const push = (q) => pts.push(q[0] * 1.01, q[1], q[2] * 1.01);
      push(a); push(b);
    }
  }
  if (pts.length) {
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    armscyeLines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xd98b4a }));
    armscyeLines.visible = params.showArmscye;
    scene.add(armscyeLines);
  }
}

// ----------------------------------------------------------------- shell

const RAMP = (t) => {               // blue (negative K) -> grey -> orange (positive K)
  t = Math.max(-1, Math.min(1, t));
  return t < 0
    ? new THREE.Color(0.30, 0.45, 0.78).lerp(new THREE.Color(0.72, 0.70, 0.66), 1 + t)
    : new THREE.Color(0.72, 0.70, 0.66).lerp(new THREE.Color(0.90, 0.48, 0.22), t);
};
function buildTileMesh() {
  if (tileMesh) { scene.remove(tileMesh); tileMesh.geometry.dispose(); }
  if (seamLines) { scene.remove(seamLines); seamLines.geometry.dispose(); }
  if (!asm || !asm.tiles.length) return;

  const defects = asm.angleDefects();
  const strainByVert = new Array(asm.verts.length).fill(0);
  for (const s of asm.edgeStrains()) {
    const a = Math.abs(s.strain);
    strainByVert[s.e.a] = Math.max(strainByVert[s.e.a], a);
    strainByVert[s.e.b] = Math.max(strainByVert[s.e.b], a);
  }

  const pos = [], col = [], nor = [];
  // Every tile gets its own three vertices: tiles are rigid flat panels and must
  // read as facets, never as a smooth-shaded surface.
  const inset = 0.02;                                   // shrink slightly to read the seams
  for (const tl of asm.tiles) {
    const P = tl.v.map((i) => asm.verts[i]);
    const c = mul(add(add(P[0], P[1]), P[2]), 1 / 3);
    const n = norm(cross(sub(P[1], P[0]), sub(P[2], P[0])));
    // Orient against the body's own normal under the tile. The cheap
    // "point away from the y axis" test flips on the bust and the shoulders,
    // where the surface normal is nowhere near radial.
    const bn = torso.closestPoint(c).normal;
    const outward = (n[0] * bn[0] + n[1] * bn[1] + n[2] * bn[2]) < 0 ? mul(n, -1) : n;
    for (let k = 0; k < 3; k++) {
      const p = add(P[k], mul(sub(c, P[k]), inset));
      pos.push(p[0], p[1], p[2]);
      nor.push(outward[0], outward[1], outward[2]);
      let colour;
      if (params.colour === 'fit' && fit) {
        // red = the cloth is being stretched (too small here)
        // blue = it stands off the body (too big here); green = as drafted
        const ten = fit.tension[tl.v[k]] || 0;
        const gap = fit.gap[tl.v[k]] || 0;
        colour = ten > 0.01
          ? new THREE.Color(0.55, 0.62, 0.50).lerp(new THREE.Color(0.88, 0.22, 0.18),
              Math.min(1, ten / 0.08))
          : new THREE.Color(0.55, 0.62, 0.50).lerp(new THREE.Color(0.30, 0.50, 0.82),
              Math.min(1, Math.max(0, gap - 1.0) / 2.5));
      } else if (params.colour === 'strain') colour = RAMP(strainByVert[tl.v[k]] / 0.15);
      else if (params.colour === 'defect') {
        const d = defects[tl.v[k]];
        colour = d === null ? new THREE.Color(0.38, 0.38, 0.40) : RAMP(d / 60);
      } else colour = new THREE.Color(0.74, 0.70, 0.64);
      col.push(colour.r, colour.g, colour.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  tileMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.72, metalness: 0.02,
    side: THREE.DoubleSide, flatShading: true,
  }));
  tileMesh.castShadow = true;
  tileMesh.visible = params.showTiles;
  scene.add(tileMesh);

  // seam wireframe, pushed slightly outward so it is never z-fighting
  const lp = [];
  for (const e of asm.edges.values()) {
    for (const vi of [e.a, e.b]) {
      const p = asm.verts[vi];
      lp.push(p[0] * 1.004, p[1], p[2] * 1.004);
    }
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  seamLines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x11131a }));
  seamLines.visible = params.showSeams;
  scene.add(seamLines);
}

// ------------------------------------------------- the drop test (physics)

/**
 * Drop a hollow disc of cloth on the body and watch where it goes.
 *
 * Nothing is placed and nothing is pinned. The disc starts flat and
 * horizontal, centred on the neck axis, and from then on gravity, contact and
 * friction decide everything -- including whether it stays on the body at all.
 * A hole a little larger than the neck catches on the shoulders and becomes a
 * yoke; a hole much larger slides down the bodice and ends on the floor. The
 * simulation is not told which; see docs/11-cloth.md.
 */
function startDrop() {
  withBusy('building the level set…', () => {
    const neck = neckFrame(torso);
    const pattern = annulusPattern({
      innerR: params.holeR, outerR: params.discR, edge: params.discEdge,
    });
    const garmentAsm = sewFlat(pattern, {
      y: neck.yTop + params.dropCm, center: neck.center,
    });
    sim = new Cloth(garmentAsm, torso, {
      fabric: params.fabric,
      friction: params.friction,
      substeps: params.substeps,
      selfCollision: params.selfCollision,
      terminalCmPerSec: params.terminalCmPerSec,
      // 0 on the slider means "leave the fabric's own viscosity alone"
      internalDamping: params.internalDamping > 0 ? params.internalDamping : null,
      floorY: floorOf(torso),
    });
    sim.pattern = pattern;
    // What was dropped, kept on the sim so the settle can say what it was
    // measuring. `holeIds`/`hemIds` are what dropOutcome needs to read the
    // verdict off the mesh later, and `neck` is the ring the slip is measured
    // against -- all three are known here and nowhere else.
    sim.drop = {
      kind: 'disc',
      neck,
      holeIds: pattern.panels[0].hole.slice(),
      hemIds: pattern.panels[0].loop.slice(),
      pattern,
    };
    // clearShell() first: it nulls `asm`, so assigning the disc before calling
    // it would throw the disc away and leave an empty scene.
    clearShell();
    asm = garmentAsm;
    buildClothMesh();
    playing = true;
    console.log(`disc: hole r ${params.holeR} cm (circumference `
      + `${pattern.meta.holeCircumferenceCm} cm) against a ${neck.girthCm.toFixed(1)} cm neck; `
      + `${pattern.panels[0].tris.length} triangles, ${garmentAsm.verts.length} vertices, `
      + `${sim.weightG.toFixed(0)} g of ${params.fabric}`);
    tlog('drop-start', phaseMetrics({
      test: 'disc',
      holeRcm: params.holeR,
      discRcm: params.discR,
      edgeCm: params.discEdge,
      dropCm: params.dropCm,
      holeCircumferenceCm: pattern.meta.holeCircumferenceCm ?? null,
      neckGirthCm: +neck.girthCm.toFixed(2),
      weightG: +sim.weightG.toFixed(1),
      selfCollision: params.selfCollision,
      substeps: params.substeps,
    }));
    updateHUD();
  });
}

/**
 * Drop a pleated strip and watch the heap it lands in.
 *
 * The question is thickness. Six layers of cloth on the floor are six layers
 * thick -- the cloth's own thickness plus the air each fold traps -- and a
 * solver without self-collision puts them all in the same plane. Measured
 * headlessly (`node tools/accordion.mjs`): 1.8 cm of stack with
 * self-collision on and 0.1 cm with it off, against 6 x 0.4 cm of contact
 * distance the solver was given.
 */
function startAccordion() {
  withBusy('folding the strip…', () => {
    const floorY = floorOf(torso);
    const pattern = rectanglePattern({
      width: params.accWidthCm, height: params.accLengthCm, edge: params.accEdge,
    });
    const garmentAsm = accordion(pattern, {
      pleatCm: params.accPleatCm,
      gapCm: params.accGapCm,
      pleatAngleDeg: params.accAngleDeg,
      y0: floorY + params.accDropCm,
      // on the floor beside the figure: this test is cloth against cloth
      center: besideTheBody(torso, params.accWidthCm),
    });
    sim = new Cloth(garmentAsm, torso, {
      fabric: params.fabric,
      friction: params.friction,
      substeps: params.substeps,
      // the whole point of this test
      selfCollision: true,
      terminalCmPerSec: params.terminalCmPerSec,
      internalDamping: params.internalDamping > 0 ? params.internalDamping : null,
      floorY,
    });
    sim.pattern = pattern;
    sim.drop = { kind: 'accordion' };
    clearShell();
    asm = garmentAsm;
    loadedPattern = pattern;
    loadedName = `accordion-${params.accWidthCm}x${params.accLengthCm}`;
    buildClothMesh();
    playing = true;
    const layers = Math.max(1, Math.round(params.accLengthCm / params.accPleatCm));
    console.log(`accordion: ${layers} layers of ${params.accPleatCm} cm, `
      + `${garmentAsm.verts.length} vertices, ${sim.weightG.toFixed(0)} g of `
      + `${params.fabric}. A settled heap should be about `
      + `${(layers * sim.opts.clothThickness).toFixed(1)} cm tall.`);
    tlog('accordion-start', phaseMetrics({
      test: 'accordion',
      widthCm: params.accWidthCm,
      lengthCm: params.accLengthCm,
      pleatCm: params.accPleatCm,
      gapCm: params.accGapCm,
      pleatAngleDeg: params.accAngleDeg,
      ...(garmentAsm.fold || {}),
      edgeCm: params.accEdge,
      dropCm: params.accDropCm,
      layers,
      oneLayerCm: sim.opts.clothThickness,
      expectedCm: +(layers * sim.opts.clothThickness).toFixed(2),
      weightG: +sim.weightG.toFixed(1),
      selfCollision: true,
      substeps: params.substeps,
    }));
    updateHUD();
  });
}

/**
 * The two test pieces, as patterns.
 *
 * They are drafted by the same generators the drop tests use, so what goes on
 * the cutting table is exactly the piece that gets dropped -- a disc with a
 * hole is a circular yoke, and a pleated strip is a pleated strip. Either can
 * then be darted, printed, sewn to something else, or saved.
 */
function discPattern() {
  return annulusPattern({
    innerR: params.holeR, outerR: params.discR, edge: params.discEdge,
  });
}

function accordionPattern() {
  return rectanglePattern({
    width: params.accWidthCm, height: params.accLengthCm, edge: params.accEdge,
  });
}

/**
 * The Cusick drape test, in the page.
 *
 * The specimen is laid flat BESIDE the body and draped in free air with no
 * collider, because the standard apparatus is a disc on a stand and nothing
 * else: a body in the way would be measuring the body. `besideTheBody` is the
 * same placement the accordion test uses.
 *
 * It runs live rather than settling headlessly, because the point of having it
 * here rather than only in `tools/drape_coefficient.mjs` is watching the cloth
 * fall. The scoring is `measureCusick` from the shared module -- the same code
 * the tool runs, not a second implementation of it.
 */
function startCusick() {
  withBusy('cutting the specimen…', () => {
    const centre = besideTheBody(torso, params.cusickSpecimenR * 2);
    const rig = setupCusick({
      specimenR: params.cusickSpecimenR,
      supportR: params.cusickSupportR,
      edge: params.cusickEdge,
      y: 20, center: centre,
    });
    sim = new Cloth(rig.asm, null, {
      fabric: params.fabric,
      substeps: params.substeps,
      internalDamping: params.internalDamping > 0 ? params.internalDamping : null,
      terminalCmPerSec: params.terminalCmPerSec,
      floorY: -1e5,
    });
    sim.pattern = rig.pattern;
    sim.cusick = rig;
    clearShell();
    asm = rig.asm;
    loadedPattern = null;
    loadedName = `cusick-${params.cusickSpecimenR * 2}cm`;
    buildClothMesh();
    // Look at it. The specimen stands beside the body by construction, so the
    // default framing shows the body and not the test.
    frameOn([centre[0], 20 - params.cusickSpecimenR * 0.4, centre[1]], params.cusickSpecimenR);
    playing = true;
    params.cusickVerdict = 'draping -- measure when it stops moving';
    refreshGUI();
    console.log(`Cusick specimen: ${params.cusickSpecimenR * 2} cm disc on a `
      + `${params.cusickSupportR * 2} cm support, ${rig.asm.verts.length} vertices, `
      + `${rig.pinned} pinned. ${rig.specimenR === 15 && rig.supportR === 9
        ? 'Standard geometry.' : 'NOT the standard geometry -- published bands do not apply.'}`);
    updateHUD();
  });
}

/**
 * Score the specimen as it stands.
 *
 * Reports whether the cloth is still moving rather than refusing to measure:
 * a number taken mid-fall is not a drape coefficient, and the one thing worse
 * than no reading is a reading that does not say it is premature.
 */
function measureCusickNow() {
  if (!sim || !sim.cusick) {
    console.warn('no Cusick specimen on screen -- drop one first');
    return;
  }
  const r = measureCusick(sim.cusick);
  const moving = sim.rmsSpeed();
  const still = moving < 0.6;
  params.cusickDC = r.DC;
  params.cusickFolds = r.folds;
  params.cusickVerdict = !still
    ? `STILL MOVING (${moving.toFixed(1)} cm/s) -- not a measurement yet`
    : !r.starShaped
      ? 'outline self-crosses -- the shadow is understated'
      : verdictFor(params.fabric, r.DC);
  refreshGUI();
  const band = PUBLISHED_DC[params.fabric];
  console.log(`Cusick DC ${r.DC}%  (${params.fabric}, published class `
    + `${band ? `${band[0]}-${band[1]}` : 'n/a'})  folds ${r.folds}/${r.foldCeiling}`
    + `  ${still ? 'settled' : `STILL MOVING at ${moving.toFixed(1)} cm/s`}`);
  console.table([r]);
}

/**
 * The Peirce cantilever, in the page.
 *
 * THE INSTRUMENT EXISTED AND NOTHING PRESSED IT. `tools/fabric.mjs` and the
 * gate have measured bending length for weeks; the viewer, which is where
 * someone looks at a fabric and forms an opinion about it, could not. That
 * is the gap this project calls the house error, and it is why a fabric
 * reading 2.8x its asked stiffness went unnoticed until a person said the
 * cloth looked wrong.
 *
 * It draws nothing. A clamped strip drooping is not interesting to look at
 * and the number is the whole point, so this reports and leaves the garment
 * on screen alone.
 */
function measureBendingNow() {
  withBusy('bending the strip…', () => {
    const r = peirce(params.fabric, { edge: params.bendEdge });
    const ask = FABRICS[params.fabric].bendLengthCm;
    const band = PUBLISHED_BEND[params.fabric];
    params.bendMeasuredCm = r.bendLengthCm ?? 0;
    params.bendVerdict = !r.bracketed
      ? 'no 41.5 deg crossing -- element too coarse for this cloth?'
      : !r.converged ? `did not converge (bracket ${r.bracketCm} cm)`
        : `${(r.bendLengthCm / ask).toFixed(2)}x the asked ${ask} cm`
          + (band ? `, published ${band[0]}-${band[1]}` : '');
    refreshGUI();
    console.log(`Peirce cantilever, ${params.fabric}: ${r.bendLengthCm} cm`
      + ` against an asked ${ask} (published ${band ? `${band[0]}-${band[1]}` : 'n/a'})`
      + `; overhang ${r.overhangCm} cm, element ${r.rowCm} cm,`
      + ` ${r.rowsSpanningL} rows, ${r.evals} settles`);
    // rowsSpanningL is the guard: below about three rows the specimen is
    // shorter than the mesh can resolve and the reading is meaningless.
    if (r.rowsSpanningL !== undefined && r.rowsSpanningL < 4) {
      console.warn(`only ${r.rowsSpanningL} rows across the specimen --`
        + ' too coarse to trust. Lower the element size.');
    }
  });
}

/** Put a pattern in hand and lay it on the cutting table. */
function putOnTable(pattern, name) {
  loadedPattern = pattern;
  loadedName = name;
  openTable();
}

/** How tall the heap on the floor is, which is what the accordion test asks. */
function stackReport() {
  if (!sim || !asm) return null;
  const floorY = floorOf(torso);
  const ys = asm.verts.map((p) => p[1]);
  const layers = Math.max(1, Math.round(params.accLengthCm / params.accPleatCm));
  return {
    layers,
    stackCm: +(Math.max(...ys) - floorY).toFixed(2),
    oneLayerCm: sim.opts.clothThickness,
    expectedCm: +(layers * sim.opts.clothThickness).toFixed(2),
    rmsCmPerSec: +sim.rmsSpeed().toFixed(2),
  };
}

/**
 * Draft a flared or gathered skirt, sew it, hang it from the waist and let it
 * fall into folds.
 *
 * The whole point is that the folds are not authored. The pattern contains
 * more cloth at the hem than the waist can account for -- that is what flare
 * is -- and the only place the excess can go is into standing waves. Turn the
 * gather up instead and the excess appears at the waist seam itself, which is
 * a different garment entirely from the same generator.
 */
function startSkirt() {
  withBusy('drafting, sewing and hanging…', () => {
    // Measure the waist seam on the body, then draft to what was measured.
    // The ring at a given ease is not the tape measurement plus anything
    // obvious -- 72 cm of waist is a 78 cm ring at 1 cm of ease -- and
    // drafting to the tape measure starts the skirt 8 % stretched.
    const waistV = torso.landmarkV('waist');
    const ring = waistRing(torso, { waistV, ease: params.skirtEaseCm });
    const pattern = flaredSkirtPattern({
      panels: params.skirtPanels,
      waistCm: ring.circumferenceCm,
      hemCm: Math.max(ring.circumferenceCm * params.skirtGather + 1, params.skirtHemCm),
      lengthCm: params.skirtLengthCm,
      gather: params.skirtGather,
      edge: params.skirtEdge,
      waistV,
    });
    const placed = placeSkirt(pattern, torso, { ease: params.skirtEaseCm, waistV });
    sim = new Cloth(placed.asm, torso, {
      fabric: params.fabric,
      friction: params.friction,
      substeps: params.substeps,
      selfCollision: params.selfCollision,
      terminalCmPerSec: params.terminalCmPerSec,
      internalDamping: params.internalDamping > 0 ? params.internalDamping : null,
      floorY: floorOf(torso),
    });
    // Pin the waistband on over a third of a second. Without this the waist
    // vertices stay where the cone put them and the skirt hangs from a circle
    // in mid-air instead of from the body.
    sim.pinRamp(placed.pinRamp);
    sim.pattern = pattern;
    clearShell();
    asm = placed.asm;
    loadedPattern = pattern;
    loadedName = `skirt-${params.skirtPanels}panel`;
    buildClothMesh();
    playing = true;
    console.log(`${pattern.meta.panels} panels, waist ring `
      + `${ring.circumferenceCm.toFixed(1)} cm, hem ${pattern.meta.hemCm} cm `
      + `(flare ${pattern.meta.flareRatio}x, gather ${pattern.meta.gather}x); `
      + `each panel is a ${pattern.meta.sectorAngleDeg} deg sector`);
    console.table(assemblyReport(pattern));
    updateHUD();
  });
}

/**
 * Arrange the pattern pieces in 3D, stitch them together, then let it fall.
 *
 * Three phases, watched rather than reported: the pieces stand around the body
 * unjoined, the seams draw closed with gravity off while the cloth wraps onto
 * the figure, and then the seams are welded and gravity comes on. See
 * docs/13-assembly.md.
 *
 * Gravity is off during stitching for a measured reason, not a cosmetic one: a
 * garment sewn while it is also falling fills with strain a nearly
 * inextensible mesh can never work back out.
 */
function startAssembly() {
  endWasmPass();
  withBusy('arranging the pieces…', () => {
    // Whatever pattern is in hand, edits and all -- a skirt off the cutting
    // table, an imported file, or a bodice drafted for this body. This used to
    // call currentSkirtPattern() unconditionally, which DISCARDED any pattern
    // that was not a flared skirt and drafted a skirt instead, so arranging a
    // bodice by hand was not reachable at all.
    const pattern = currentArrangePattern();
    if (table) table.hide();
    const laid = layOut(pattern, torso, { standoffCm: params.standoffCm });
    sim = new Cloth(laid.asm, torso, {
      fabric: params.fabric,
      friction: params.friction,
      substeps: params.substeps,
      // Cut pieces are allowed to pass through each other while they are
      // still cut pieces -- the same reason assemble.js gives for the headless
      // path, which the viewer was not honouring. A wide panel cannot be
      // arranged near the body without overlapping its neighbours, and
      // treating that overlap as a collision stops the seams closing:
      // measured, the viewer's seams stalled at 0.4 cm and nothing welded,
      // against 0.032 cm and a full weld with it off.
      selfCollision: false,
      edgeCollision: params.edgeCollision,
      gravityScale: 0,
      stitches: laid.stitches,
      maxTensionGf: params.maxTensionGf,
      stitchSoftness: params.stitchSoftness,
      sewSpeedCmPerSec: params.sewSpeedCmPerSec,
      floorY: floorOf(torso),
    });
    sim.pattern = pattern;
    // Nothing is being sewn yet. Sewing is a choice of pieces, made below.
    sim.stitchStrength = 0;
    assembling = {
      pattern, laid, phase: 'arranging',
      selected: new Set(pattern.panels.map((_, i) => i)),   // all, to begin with
      sewn: new Set(),                                      // seams already drawn closed
    };
    clearShell();
    asm = laid.asm;
    loadedPattern = pattern;
    loadedName = pattern.meta && pattern.meta.test === 'flared-skirt'
      ? `skirt-${params.skirtPanels}panel` : (loadedName || 'pattern');
    params.clothColour = 'selection';      // so the selection is visible
    refreshGUI();
    buildClothMesh();
    buildStitchLines();
    // Nothing moves until you say so. The pieces are laid out where the
    // placement hints put them; move them wherever you want them first.
    playing = false;
    // The window that moves them. The action opens it: this is the one path
    // the menu entry and J share, and nothing on the bar lists it
    // (todos/arrange-dialog-spec.md section 1).
    arrangeDialog.open();
    const names = pattern.panels.map((p, i) => `${i}:${p.name}`).join('  ');
    const widest = Math.max(...laid.stitches.map((st) => {
      const a = laid.asm.verts[st.a], c = laid.asm.verts[st.b];
      return Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    }));
    tlog('arranged', phaseMetrics({
      pieces: pattern.panels.length,
      seams: pattern.seams.length,
      stitches: laid.stitches.length,
      standoffCm: params.standoffCm,
      widestGapCm: +widest.toFixed(2),
      arrangementStrainPct:
        +(100 * Math.max(...laid.asm.edgeStrains().map((x) => Math.abs(x.strain)))).toFixed(4),
    }));
    const nDarts = pattern.panels.reduce((n, p) => n + ((p.darts || []).length), 0);
    const dartStitches = laid.stitches.filter((st) => st.pa === st.pb).length;
    console.log(
      `${pattern.panels.length} pieces laid out around the body, all selected. `
      + `${laid.stitches.length} stitches waiting on `
      + `${pattern.seams.length} seams`
      + (nDarts ? ` and ${nDarts} darts (${dartStitches} of the stitches)` : ' and no darts')
      + `; the widest is ${widest.toFixed(1)} cm open.\n`
      + `pieces:  ${names}\n`
      + '\nNEXT, to sew it two pieces at a time:\n'
      + '  1. press N  -- deselect everything (W on all four sews the lot at once)\n'
      + '  2. click a piece, then SHIFT-CLICK the one next to it\n'
      + `  3. press W  -- their seam starts closing at ${params.sewSpeedCmPerSec} cm/s.`
      + ' Press W again at any point to stop it where it is.\n'
      + '  4. read the seam table that prints, then SHIFT-CLICK the next piece'
      + ' along, and W again\n'
      + '  5. press X when you are done -- welds whatever closed, and drops it\n'
      + '\nMoving things: arrow keys (shift = radius), [ ] spin, ; \' tilt,'
      + ' M mirror, F flip, 0 reset. Or just drag.');
    updateHUD();
  });
}

// ------------------------------------------------- selection and sewing

/**
 * Every stitch whose two pieces are both selected: what W will actually sew.
 *
 * Read off `sim.stitches`, never `laid.stitches`. Cloth takes its own copy of
 * the array, so the two hold DIFFERENT objects and all the live state --
 * armed, feeding, tension -- is on the solver's. Filtering the layout's copy
 * and handing the result to the solver matches nothing at all, which is a
 * silent no-op: W appeared to do nothing because not one stitch was ever
 * armed.
 */
function stitchesInSelection() {
  if (!assembling || !sim) return [];
  const sel = assembling.selected;
  return sim.stitches.filter((st) => sel.has(st.pa) && sel.has(st.pb));
}

/**
 * Select pieces, and keep the picture and the solver in step.
 *
 * The selection is what decides which seams are being sewn -- a stitch is
 * active iff BOTH its pieces are selected -- so changing it has to re-arm the
 * solver, not just recolour the mesh.
 */
function setSelection(ids) {
  if (!assembling) return;
  assembling.selected = new Set(ids);
  armStitches();
  updateClothMesh();
  updateStitchLines();
  updateHUD();
}

/** A stitch's seam, named even when the pattern did not name it. */
const seamKeyOf = (st) => st.seam || `P${st.pa}-P${st.pb}`;

/**
 * Tell the solver which seams are being sewn.
 *
 * Three states, and the middle one is what makes assembly progressive:
 *
 *   NOT YET SEWN       a thread that has not been put in. Inactive: the two
 *                      pieces are free to be moved apart.
 *   ALREADY SEWN       sewn on an earlier pass. Stays active for ever, because
 *                      a seam does not come undone when you select the next
 *                      pair of pieces. These are the basting threads.
 *   BEING SEWN NOW     inside the selection, while the phase is 'stitching'.
 */
/**
 * Keep every seam that has ever been threaded active, at full strength.
 *
 * There is no ramp any more and nothing needs one: the gentleness comes from
 * the feed rate, which draws the seam together at a constant `sewSpeedCmPerSec`
 * instead of pulling it towards zero with a constant force. A thread once in
 * stays in and keeps holding at whatever it has closed, which is what makes
 * stopping half way mean something.
 */
function armStitches() {
  if (!assembling || !sim) return 0;
  let n = 0;
  for (const st of sim.stitches) {
    st.active = st.rest !== null;
    st.strength = 1;
    if (st.active) n++;
  }
  if (n > 0 && sim.stitchStrength <= 0) sim.stitchStrength = 1;
  return n;
}

/**
 * W: start sewing the selected seams, or stop where they have got to.
 *
 * A toggle, because sewing is now something that takes time at a known rate
 * rather than an event. Press it and the seams begin closing at
 * `sewSpeedCmPerSec`; press it again and they stop exactly where they are,
 * threads still in and holding, and you are back to arranging. Select other
 * pieces and press it again to carry on -- including on a seam that was left
 * half closed, which resumes from where it stopped rather than starting over.
 */
function toggleSewing() {
  if (!assembling || assembling.phase === 'falling') return;
  if (assembling.phase === 'stitching') { pauseSewing('stopped'); return; }

  const todo = stitchesInSelection();
  if (!todo.length) {
    console.warn('no seams inside the selection -- select at least two pieces '
      + 'that share a seam (shift-click, or "grow the selection").');
    return;
  }
  // Predicated on the selection rather than on object identity, so it cannot
  // matter which copy of the stitch array the caller happened to look at.
  const sel = assembling.selected;
  const n = sim.startSewing((st) => sel.has(st.pa) && sel.has(st.pb));
  armStitches();
  // a fresh pass, so the stall detector starts over (stepFrame)
  assembling.stall = null;
  assembling.phase = 'stitching';
  playing = true;
  // THE PASS RUNS IN WASM unless asked otherwise. The stitch records stay
  // `sim`'s -- they are what the HUD, the seam report and the weld read --
  // and `WasmSewing.mirrorOnto` keeps them true while sewcloth does the work.
  // Built per pass rather than per garment because a pass sews a SELECTION,
  // and the selection is what decides which stitches exist for sewcloth.
  // The module takes about a second to arrive the first time (it is asked
  // for at startup, so usually it is already here). Until it does, NOTHING
  // steps this garment: letting the old solver sew in the meantime is two
  // solvers taking turns on one seam, and it showed -- 4.2 cm of the 17.3
  // were already taken up by the time the wasm pass began.
  assembling.awaitingWasm = true;
  startWasmPass(todo);
  const seams = [...new Set(todo.map(seamKeyOf))];
  const togo = sim.remainingFeedCm();
  tlog('sew-start', phaseMetrics({
    stitches: n, seams: seams.length, toTakeUpCm: +togo.toFixed(2),
    sewSpeedCmPerSec: params.sewSpeedCmPerSec,
    maxTensionGf: params.maxTensionGf,
  }));
  console.log(`sewing ${n} stitches on ${seams.length} seam(s) `
    + `(${seams.join(', ')}): ${togo.toFixed(1)} cm to take up at `
    + `${params.sewSpeedCmPerSec} cm/s, about `
    + `${(togo / params.sewSpeedCmPerSec).toFixed(1)} s. `
    + 'Press W again to stop it where it is.');
}

/** Stop feeding, leaving every seam exactly where it has got to. */
/**
 * Hand this pass to sewcloth.
 *
 * Asynchronous only because the module is loaded once; after the first pass
 * (or any drape) it resolves immediately. If it cannot be loaded at all the
 * pass simply stays in cloth.js and says so -- a missing wasm module is a
 * reason to sew more slowly, not a reason to stop sewing.
 */
async function startWasmPass(todo) {
  const pass = assembling;
  try {
    console.log(`asking for the wasm solver for ${todo.length} stitches…`);
    const mod = await sewclothModule();
    console.log('wasm solver in hand; building the pass…');
    // the garment may have been rebuilt while the module was loading
    if (assembling !== pass || assembling.phase !== 'stitching') return;
    wasmSew = new WasmSewing(mod, {
      asm,
      stitches: todo,
      surface: torso,
      fabric: params.fabric,
      sewSpeedCmPerSec: params.sewSpeedCmPerSec,
      maxTensionGf: params.maxTensionGf,
      stitchSoftness: params.stitchSoftness,
      // NOT params.substeps: that is the drop test's budget, and the sewing
      // phase is quasi-static. sewwasm.js has the sweep that chose its own.
      selfCollision: false,
    });
    assembling.awaitingWasm = false;
    wasmSew.start();
    // Say which solver is sewing, in the console the person is already
    // reading: a backend you cannot see is a backend nobody can report a bug
    // against (CLAUDE.md rule 9).
    console.log(`sewing in wasm (src/sewcloth): ${todo.length} stitches, `
      + `${sim.remainingFeedCm().toFixed(1)} cm to take up. `
      + 'It stops when the seams stop getting closer, and leaves them open '
      + 'where they are.');
    tlog('sew-backend', phaseMetrics({ backend: 'sewcloth-wasm', stitches: todo.length }));
  } catch (e) {
    wasmSew = null;
    if (assembling === pass) {
      assembling.awaitingWasm = false;
      assembling.phase = 'arranging';
      playing = false;
    }
    // No quiet fall back to the other solver: W sews in wasm, and a pass that
    // cannot start is a thing to say out loud rather than to hide behind a
    // slower one that nobody asked for.
    console.error(`the wasm solver would not load (${e.message || e}), so `
      + 'nothing was sewn. Check that app/wasm/sewcloth.mjs is being served.');
    updateHUD();
  }
}

/** End the wasm pass, leaving the stitch records holding what it achieved. */
function endWasmPass() {
  if (!wasmSew) return;
  wasmSew.mirrorOnto(null);
  // The velocities live in the module and die with it. A sewing pass is
  // quasi-static by design -- the cloth creeps along at the feed rate -- so
  // what it leaves behind is a pose, not a motion, and carrying a velocity
  // across the weld would be carrying a number nobody measured.
  for (const v of sim.vel) { v[0] = 0; v[1] = 0; v[2] = 0; }
  wasmSew.dispose();
  wasmSew = null;
}

function pauseSewing(why = 'stopped') {
  if (!assembling || assembling.phase !== 'stitching') return;
  endWasmPass();
  sim.stopSewing();
  assembling.phase = 'arranging';
  playing = false;
  for (const st of sim.stitches) {
    if (st.rest !== null) assembling.sewn.add(seamKeyOf(st));
  }
  const rows = sim.stitchReport({ closedCm: params.weldTolCm })
    .filter((r) => r.sewing !== 'no');
  const left = sim.remainingFeedCm();
  tlog('sew-stop', phaseMetrics({
    why,
    leftToTakeUpCm: +left.toFixed(2),
    seamsOpen: rows.filter((r) => r.maxGapCm > params.weldTolCm).length,
    seamsClosed: rows.filter((r) => r.maxGapCm <= params.weldTolCm).length,
    peakTensionGf: +Math.max(0, ...sim.stitches.map((x) => x.peakGf)).toFixed(0),
    seams: rows.map((r) => ({
      seam: r.seam, closedPct: r.closedPct, maxGapCm: r.maxGapCm,
      meanTensionGf: r.meanTensionGf, verdict: r.verdict,
    })),
  }));
  console.log(`${why}: ${left > params.weldTolCm
    ? `${left.toFixed(1)} cm still to take up -- press W to carry on`
    : 'every armed seam is fully taken up'}.`);
  console.table(rows);
  const bad = rows.filter((r) => r.sewing === 'done' && r.maxGapCm > params.weldTolCm);
  if (bad.length) {
    console.warn(`${bad.length} seam(s) would not close: `
      + bad.map((r) => `${r.seam} ${r.verdict}`).join('; ')
      + '. They are NOT welded shut -- fix the pattern on the table (T), or '
      + 'accept it and drop anyway.');
  }
  console.log('select other pieces and press W again, or X to weld and drop.');
  updateStitchLines();
  updateClothMesh();
  updateHUD({ measure: true });
}

/** Phase 2 -> 3: weld the closed seams and switch gravity on. */
/**
 * How far the ring that would be pinned is from the body's own waist.
 *
 * Vertical distance, not distance to the skin: a waistband sits at the waist
 * LEVEL and may be a good handspan out from it on a gathered skirt, so the
 * radial gap says nothing. Being 20 cm up in the air does.
 */
function waistPinReach(target, ids) {
  if (!ids || !ids.length) return { onBody: false, offCm: Infinity };
  const yRing = ids.reduce((a, i) => a + target.verts[i][1], 0) / ids.length;
  const yWaist = torso.point(0, torso.landmarkV('waist'))[1];
  const offCm = Math.abs(yRing - yWaist);
  return { onBody: offCm <= params.waistPinReachCm, offCm };
}

function finishAssembly() {
  // A pass still in flight owns the vertices; weld what it achieved, not what
  // it is in the middle of achieving.
  endWasmPass();
  if (!assembling || assembling.phase === 'falling') return;
  const { pattern, laid } = assembling;
  // Only seams that were actually SEWN are candidates for welding. Passing
  // every stitch would weld a seam nobody ever sewed, purely because its two
  // pieces happened to be parked within the tolerance of each other -- which
  // would make the arrangement, rather than the sewing, decide what is joined.
  // Press X having sewn half the seams and you get a half-assembled garment,
  // which is the honest answer.
  const sewnStitches = sim.stitches.filter((st) => assembling.sewn.has(seamKeyOf(st)));
  if (!sewnStitches.length) {
    console.warn('nothing has been sewn yet -- press W on a selection first.');
    return;
  }
  const welded = weldStitched(laid.asm, sewnStitches, {
    velocities: sim.vel,
    closedCm: params.forceSeamsShut ? Infinity : params.weldTolCm,
  });
  const idsOfKind = (kind) => {
    const out = new Set();
    for (const p of pattern.panels) {
      for (const r of p.runs || []) {
        if (r.kind !== kind) continue;
        for (const i of r.pts) {
          const v3 = p.pts[i].v3;
          if (laid.v3Of.has(v3)) out.add(welded.map[laid.v3Of.get(v3)]);
        }
      }
    }
    return [...out];
  };
  welded.asm.meta.hemIds = idsOfKind('bottom');
  welded.asm.meta.waistIds = idsOfKind('top');
  // Only a skirt has a waist ring to measure against, and the hem profile and
  // the HUD both key off this. A bodice arranged by hand must not claim to be
  // one, or `count the folds` reports nonsense about it.
  const isSkirt = !!(pattern.meta && pattern.meta.test === 'flared-skirt');
  welded.asm.meta.skirt = isSkirt;
  if (isSkirt) welded.asm.meta.waistRingCm = pattern.meta.waistCm;
  const gap = sim.maxStitchGap();
  const report = sim.stitchReport({ closedCm: params.weldTolCm });
  const next = new Cloth(welded.asm, torso, {
    fabric: params.fabric,
    friction: params.friction,
    substeps: params.substeps,
    selfCollision: params.selfCollision,
    edgeCollision: params.edgeCollision,
    // The seams that would not close keep their basting threads through the
    // fall. They are still held as well as the thread can hold them, they
    // still report their tension, and they are visibly still open -- which is
    // the point: a garment with a seam that does not meet should LOOK like
    // one, not like a garment with a puckered seam.
    stitches: welded.openStitches,
    maxTensionGf: params.maxTensionGf,
    stitchSoftness: params.stitchSoftness,
    floorY: floorOf(torso),
  });
  if (welded.openStitches.length) next.stitchStrength = 1;
  welded.velocities.forEach((v, i) => { next.vel[i] = v; });
  // A waistband holds the garment ON THE BODY. Pinning the top ring wherever
  // the pieces happened to be arranged is not a waistband, it is a hook in
  // mid-air: arrange a piece 25 cm above the figure, sew it and press X, and
  // the garment stays up there and crumples into itself under its own
  // weight, which is exactly what it should do when hung from its waist --
  // and not at all what pressing "drop" is asking for.
  //
  // Measured with `node tools/trace.mjs --above 25`: welded at a top edge of
  // 19.8 cm, the pinned version ends the drape at 19.9 cm, having gone
  // nowhere; with the pin skipped it falls to -5.0 cm and lands on the body.
  const waistIds = welded.asm.meta.waistIds;
  const reach = waistPinReach(welded.asm, waistIds);
  if (params.pinWaist && waistIds.length && reach.onBody) {
    for (const i of waistIds) {
      welded.asm.pinned[i] = true;
      next.invMass[i] = 0;
    }
  } else if (params.pinWaist && waistIds.length) {
    console.warn(`the waist ring is ${reach.offCm.toFixed(1)} cm from the body's waist`
      + ' -- there is nothing there to pin a waistband to, so it falls instead.'
      + ' Move the pieces onto the body before X, or turn the waistband off.');
  }
  next.pattern = pattern;
  sim = next;
  asm = welded.asm;
  assembling.phase = 'falling';
  // Gravity is on in the new Cloth, but something has to STEP it. This used
  // to be inherited: finishAssembly was reached from inside the render loop
  // while a sewing pass was running, so `playing` was already true. Since W
  // became a toggle the pass ends paused, and X was welding a garment with
  // gravity enabled and then leaving it hanging in mid-air, untouched.
  //
  // And when the side-car is going to drape it, the local solver must not
  // step it at all. Running both was two simulations of one event -- the
  // local one being the one whose contact lets the body through -- and the
  // view snapped backwards when the side-car's answer landed on top of a fall
  // it had never seen. `sendToSidecar` turns this back on if the side-car
  // turns out to be unreachable.
  playing = false;   // the wasm drape owns the fall from here
  assembling.seamReport = report;
  panelOfVert = [];
  if (!welded.openStitches.length) {
    for (const o of [stitchLines, seamCorners]) {
      if (o) { scene.remove(o); o.geometry.dispose(); }
    }
    stitchLines = null; seamCorners = null;
  } else {
    buildStitchLines();
  }
  buildClothMesh();
  tlog('welded', phaseMetrics({
    weldedPct: welded.weldedPct,
    leftBasted: welded.openStitches.length,
    weldTolCm: params.weldTolCm,
  }));
  console.log(`welded ${welded.weldedPct} % of the stitches `
    + `(within ${params.weldTolCm} cm); ${welded.asm.verts.length} vertices. `
    + `Widest seam still open: ${gap.toFixed(2)} cm. Gravity on.`);
  sendToWasm();
  if (welded.openStitches.length) {
    console.warn(`${welded.openStitches.length} stitches were NOT welded because `
      + 'their seams would not close. They stay basted and visible.');
    console.table(report.filter((r) => r.maxGapCm > params.weldTolCm));
  }
  updateHUD();
}

/**
 * Hand the welded garment to the drape side-car, and put the answer back.
 *
 * Measured on a four-panel skirt, the same garment draped both ways:
 *
 *   this project   4.2 s   0.47 cm through the body at 130 sample points
 *   side-car      42   s   0    cm at none
 *
 * The difference is not tuning. Contact here is a point query per vertex, so
 * the cloth is held off the body at its vertices and the triangle between
 * them is free to dip below the surface; the side-car's solver does
 * triangle-against-triangle with the response spread over the three corners
 * by barycentric weight. No amount of adjusting the former turns it into the
 * latter -- which is what an afternoon of trying it established.
 *
 * It is asynchronous and the local fall keeps running underneath, so the
 * viewer never blocks: you watch the preview drop, and a minute later it is
 * replaced by the real thing.
 */
/* X: drape in this page, in wasm.
 *
 * LOST AND RESTORED 2026-10-17. Taking the side-car out of the viewer deleted
 * this function with it -- the cut ran from the comment above sendToSidecar
 * to the next top-level definition, and this sat between them. The viewer
 * still CALLED it, so X threw `sendToWasm is not defined` and the garment
 * simply never fell. Nothing caught it: the gate does not load main.js, and
 * the headless checks I ran drove J and W. Rule 9, again, and with a sharper
 * edge than before -- it is not enough to follow the path the person presses
 * when you have just changed it, you have to press the OTHER paths too.
 *
 * It keeps the shape it had when there were two backends: same source of
 * pinned vertices, same write-back, same three refreshes, same abandonment
 * check if the garment is rebuilt mid-solve. */
async function sendToWasm() {
  if (!sim || !asm) return;
  const target = asm;
  const pinned = asm.pinned.map((p, i) => (p ? i : -1)).filter((i) => i >= 0);

  drapeRun = { state: 'running', since: Date.now(), shown: 0, backend: 'sewcloth-wasm' };
  playing = false; // the wasm solver owns the fall; the local one must not also step it
  updateHUD();
  tlog('wasm-start', phaseMetrics({ vertices: target.verts.length }));

  try {
    const mod = await sewclothModule();
    if (asm !== target) { drapeRun = null; return; }
    // The mesh's own contact margin, the same floor drapeWasm applies: it is
    // what keeps the body out from between the sampled points.
    let total = 0, count = 0;
    for (const e of target.edges.values()) {
      const a = target.verts[e.a], b = target.verts[e.b];
      total += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      count++;
    }
    const meanEdge = count ? total / count : 2;
    const built = buildDrapeCloth(mod, target, torso, {
      cell: 1.0,
      pinned,
      fabric: {
        thickness: Math.max(params.clothThicknessCm || 0.4,
                            meanEdge * 0.25, 0.8),
        friction: params.friction,
        selfCollision: !!params.selfCollision,
        selfDistance: params.selfCollision ? meanEdge * 0.6 : 0,
      },
    });
    wasmDrape = {
      cloth: built.cloth, target, frame: 0,
      frames: Math.max(1, Math.round(params.drapeSeconds * 30)),
      t0: performance.now(),
    };
    console.log(`draping in wasm: ${wasmDrape.frames} frames, `
      + 'stepped from the render loop so it can be watched.');
  } catch (e) {
    wasmDrape = null;
    drapeRun = { state: 'failed', backend: 'sewcloth-wasm', error: String(e.message || e) };
    tlog('wasm-failed', { error: String(e.message || e) });
    console.error(`wasm drape failed: ${e.message || e}`);
    updateHUD({ measure: true });
  }
}

/**
 * One rendered frame of the fall.
 *
 * A frame of simulation per frame of render, which is what makes it a drape
 * someone can watch rather than a thirteen-second freeze ending in a result.
 * The HUD is not re-measured here -- only when it lands.
 */
function stepWasmDrape() {
  const d = wasmDrape;
  if (asm !== d.target) { d.cloth.dispose(); wasmDrape = null; drapeRun = null; return; }
  d.cloth.step(1 / 30, 8);
  d.frame++;
  const p = d.cloth.positions();
  const V = d.target.verts;
  for (let i = 0; i < V.length; i++) {
    V[i][0] = p[i * 3]; V[i][1] = p[i * 3 + 1]; V[i][2] = p[i * 3 + 2];
  }
  hudStatsStale = true;
  updateClothMesh();
  if (d.frame < d.frames) return;

  const ms = performance.now() - d.t0;
  const out = readBack(d.cloth, d.target, { frames: d.frame, ms });
  d.cloth.dispose();
  wasmDrape = null;
  for (const v of sim.vel) { v[0] = 0; v[1] = 0; v[2] = 0; }
  const pen = sim.penetration();
  drapeRun = {
    state: 'done', backend: 'sewcloth-wasm',
    seconds: +(ms / 1000).toFixed(2), pen,
  };
  updateStitchLines();
  updateHUD({ measure: true });
  tlog('wasm-done', phaseMetrics({
    msPerFrame: +out.msPerFrame.toFixed(2),
    contacts: out.report.contacts,
    deepestCm: +out.report.deepestCm.toFixed(3),
  }));
  flushTelemetry();
  console.log(`wasm drape: ${out.frames} frames in ${ms.toFixed(0)} ms `
    + `(${out.msPerFrame.toFixed(1)} ms/frame). `
    + `Deepest correction ${out.report.deepestCm.toFixed(3)} cm. `
    + `Inside the body: ${pen.worstCm} cm at ${pen.insideSamples} sample points.`);
}

const STRETCH_RAMP = (t) => (t >= 0
  ? new THREE.Color(0.58, 0.60, 0.55).lerp(new THREE.Color(0.90, 0.20, 0.16), Math.min(1, t))
  : new THREE.Color(0.58, 0.60, 0.55).lerp(new THREE.Color(0.28, 0.48, 0.80), Math.min(1, -t)));

/**
 * Cloth gets its own mesh rather than going through buildTileMesh.
 *
 * Two reasons. It is an indexed, smooth-shaded sheet, where a tiled shell is a
 * set of rigid facets that must read as facets. And it is redrawn sixty times
 * a second, so the geometry is allocated once and only the positions and
 * colours are rewritten -- buildTileMesh rebuilds every buffer and asks the
 * body for a closest point per tile, which is several milliseconds a frame.
 */
function buildClothMesh() {
  if (clothMesh) { scene.remove(clothMesh); clothMesh.geometry.dispose(); }
  clothMesh = null;
  if (!sim) return;
  const n = asm.verts.length;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setIndex(asm.tiles.flatMap((t) => t.v));
  clothMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.78, metalness: 0.0, side: THREE.DoubleSide,
  }));
  clothMesh.castShadow = true;
  clothMesh.visible = params.showTiles;
  scene.add(clothMesh);
  updateClothMesh();
}

const PANEL_COLOURS = Array.from({ length: 12 }, (_, i) =>
  new THREE.Color().setHSL((i * 0.37) % 1, 0.42, 0.60));
let panelOfVert = [];

/** Which panel each vertex belongs to, for colouring the assembly. */
function indexPanels() {
  panelOfVert = new Array(asm.verts.length).fill(0);
  const names = [...new Set(asm.tiles.map((t) => t.label))];
  for (const t of asm.tiles) {
    const k = names.indexOf(t.label);
    for (const v of t.v) panelOfVert[v] = k;
  }
}

function updateClothMesh() {
  if (!clothMesh || !sim) return;
  if (panelOfVert.length !== asm.verts.length) indexPanels();
  const g = clothMesh.geometry;
  const pos = g.attributes.position.array;
  const col = g.attributes.color.array;
  const V = asm.verts;
  for (let i = 0; i < V.length; i++) {
    pos[i * 3] = V[i][0]; pos[i * 3 + 1] = V[i][1]; pos[i * 3 + 2] = V[i][2];
  }
  // Colour is recomputed from the seam strains, which is the whole point of
  // the exercise: red where the cloth is being pulled past what was cut, blue
  // where it has gone slack and will fold.
  const f = sim.field();
  for (let i = 0; i < V.length; i++) {
    let c;
    if (params.clothColour === 'panel') c = PANEL_COLOURS[(panelOfVert[i] || 0) % PANEL_COLOURS.length];
    else if (params.clothColour === 'selection') {
      // selected pieces in their own colour, the rest dimmed: the only way to
      // see what a button press is about to move
      const pi = assembling ? assembling.laid.panelOf[i] : null;
      const on = !assembling || assembling.selected.has(pi);
      c = PANEL_COLOURS[(panelOfVert[i] || 0) % PANEL_COLOURS.length].clone();
      if (!on) c.lerp(new THREE.Color(0.20, 0.21, 0.23), 0.78);
    } else if (params.clothColour === 'stretch') c = STRETCH_RAMP((f.tension[i] - f.slack[i]) / 0.05);
    else if (params.clothColour === 'contact') {
      c = f.contact[i] ? new THREE.Color(0.92, 0.55, 0.15) : new THREE.Color(0.56, 0.60, 0.66);
    } else if (params.clothColour === 'gap') {
      c = STRETCH_RAMP(-Math.min(1, Math.max(0, f.gap[i]) / 4));
    } else c = new THREE.Color(0.74, 0.70, 0.64);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.attributes.position.needsUpdate = true;
  g.attributes.color.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
}

let stitchLines = null;

/**
 * Draw every stitch as a line between the two points it will join, coloured by
 * the seam it belongs to, with the ends of each seam marked.
 *
 * Arranging pieces without seeing which edge marries which is guesswork, and
 * the pattern already knows: a stitch is a pair of points that share a vertex
 * id. Three things the picture has to show, and the colour is what makes the
 * last two possible:
 *
 *   WHAT JOINS WHAT  one coloured ribbon per seam, rather than sixty
 *                    anonymous lines between two heaps of cloth.
 *   WHICH WAY ROUND  a piece laid in back to front still sews -- the points
 *                    all find their partners -- but its stitches cross each
 *                    other in an X instead of running parallel, and the
 *                    garment comes out wrung. (Measured: half a radian of spin
 *                    on one panel of four took a 235 cm hem to 79 cm.) The
 *                    crossing is the warning, and you can only see it if the
 *                    lines of one seam are distinguishable from the next.
 *   HOW FAR TO GO    the lines shorten to nothing as the seams close.
 *
 * The ends of each seam are marked, because those are the corners that have to
 * meet and the places a mismatch shows first.
 */
let seamCorners = null;
let stitchSeamColour = null;

/**
 * How hard a stitch is pulling, as a colour: slack grey through to the full
 * force limit in red.
 *
 * This is the visible half of the force limit. A seam closing easily stays
 * grey; one that is being dragged shut goes red and STAYS red and open, which
 * is the thing the old hard projection could not show because it always won.
 */
const TENSION_RAMP = (t) => new THREE.Color(0.45, 0.47, 0.50)
  .lerp(new THREE.Color(0.95, 0.80, 0.20), Math.min(1, t * 2))
  .lerp(new THREE.Color(0.95, 0.15, 0.12), Math.max(0, Math.min(1, (t - 0.5) * 2)));

function buildStitchLines() {
  for (const o of [stitchLines, seamCorners]) {
    if (o) { scene.remove(o); o.geometry.dispose(); }
  }
  stitchLines = null; seamCorners = null;
  if (!assembling || !sim || !sim.stitches.length) return;

  // which seam does each stitch belong to? the pattern's runs say so
  const seamOfV3 = new Map();
  const seamIds = [];
  for (const p of assembling.pattern.panels) {
    for (const r of p.runs || []) {
      if (r.kind !== 'seam' || !r.v3) continue;
      if (!seamIds.includes(r.seam)) seamIds.push(r.seam);
      for (const v of r.v3) seamOfV3.set(v, r.seam);
    }
  }
  const colourOf = (v3) => {
    const k = seamIds.indexOf(seamOfV3.get(v3));
    // a stitch on no named seam is a dart: a seam inside a single piece
    return k < 0 ? new THREE.Color(0.85, 0.45, 0.15) : PANEL_COLOURS[(k * 5 + 2) % PANEL_COLOURS.length];
  };

  const n = sim.stitches.length;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
  // The colour is rewritten every frame now (updateStitchLines), because it
  // carries the tension. `stitchColourOf` is kept on the object so the update
  // does not have to rebuild the seam index sixty times a second.
  stitchSeamColour = colourOf;
  stitchLines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.8,
  }));
  scene.add(stitchLines);

  // the corners: the first and last stitch of each seam
  const ends = new Map();
  for (const st of sim.stitches) {
    const id = seamOfV3.get(st.v3) ?? 'dart';
    if (!ends.has(id)) ends.set(id, []);
    ends.get(id).push(st);
  }
  const cpts = [], ccol = [];
  for (const [, list] of ends) {
    for (const st of [list[0], list[list.length - 1]]) {
      const c = colourOf(st.v3);
      for (const i of [st.a, st.b]) {
        cpts.push(asm.verts[i][0], asm.verts[i][1], asm.verts[i][2]);
        ccol.push(c.r, c.g, c.b);
      }
    }
  }
  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.Float32BufferAttribute(cpts, 3));
  cg.setAttribute('color', new THREE.Float32BufferAttribute(ccol, 3));
  seamCorners = new THREE.Points(cg, new THREE.PointsMaterial({
    size: 1.4, vertexColors: true, sizeAttenuation: true,
  }));
  seamCorners.userData.pairs = [...ends.values()].flatMap((l) => [l[0], l[l.length - 1]]);
  scene.add(seamCorners);
  updateStitchLines();
}

function updateStitchLines() {
  if (!stitchLines || !sim) return;
  const a = stitchLines.geometry.attributes.position.array;
  const col = stitchLines.geometry.attributes.color.array;
  const byTension = params.stitchColour === 'tension';
  const lim = Math.max(1e-6, sim.maxTensionGf);
  sim.stitches.forEach((st, k) => {
    const p = asm.verts[st.a], q = asm.verts[st.b];
    a[k * 6] = p[0]; a[k * 6 + 1] = p[1]; a[k * 6 + 2] = p[2];
    a[k * 6 + 3] = q[0]; a[k * 6 + 4] = q[1]; a[k * 6 + 5] = q[2];
    let c;
    if (!st.active) {
      // a thread not yet put in: nearly invisible, so the seams being worked
      // on are the ones you see
      c = new THREE.Color(0.22, 0.23, 0.26);
    } else if (byTension) {
      c = TENSION_RAMP(st.tensionGf / lim);
    } else {
      c = stitchSeamColour ? stitchSeamColour(st.v3) : new THREE.Color(0.8, 0.8, 0.8);
    }
    for (const o of [0, 3]) { col[k * 6 + o] = c.r; col[k * 6 + o + 1] = c.g; col[k * 6 + o + 2] = c.b; }
  });
  stitchLines.geometry.attributes.color.needsUpdate = true;
  stitchLines.geometry.attributes.position.needsUpdate = true;
  stitchLines.geometry.computeBoundingSphere();
  if (seamCorners) {
    const c = seamCorners.geometry.attributes.position.array;
    seamCorners.userData.pairs.forEach((st, k) => {
      const p = asm.verts[st.a], q = asm.verts[st.b];
      c[k * 6] = p[0]; c[k * 6 + 1] = p[1]; c[k * 6 + 2] = p[2];
      c[k * 6 + 3] = q[0]; c[k * 6 + 4] = q[1]; c[k * 6 + 5] = q[2];
    });
    seamCorners.geometry.attributes.position.needsUpdate = true;
    seamCorners.geometry.computeBoundingSphere();
  }
}

function clearDrop() {
  if (wasmSew) { wasmSew.dispose(); wasmSew = null; }
  if (wasmDrape) { wasmDrape.cloth.dispose(); wasmDrape = null; }
  for (const o of [stitchLines, seamCorners]) {
    if (o) { scene.remove(o); o.geometry.dispose(); }
  }
  stitchLines = null; seamCorners = null;
  playing = false;
  sim = null;
  assembling = null;
  if (clothMesh) { scene.remove(clothMesh); clothMesh.geometry.dispose(); clothMesh = null; }
}

/** Rebuild the body and whatever is shown on it. */
function refreshBody() {
  lastM = { ...torso.m };
  torso.build();
  // the level set is built from the body's geometry, so it is stale now, and
  // so is any cloth that was resting on the old one
  BodyCollider.invalidate(torso);
  clearDrop();
  buildBodyMesh();
  loadedPattern = null;
  clearShell();
  updateHUD();
}

function clearShell() {
  asm = null; garment = null; fit = null;
  if (tileMesh) { scene.remove(tileMesh); tileMesh.geometry.dispose(); tileMesh = null; }
  if (seamLines) { scene.remove(seamLines); seamLines.geometry.dispose(); seamLines = null; }
  updateHUD();
}

function relaxOpts() {
  return {
    iters: params.iters, ease: params.ease, attract: params.attract,
    push: params.push, gravity: params.gravity, tangentDrift: params.tangentDrift,
    edgeStiffness: params.edgeStiffness, edgePasses: params.edgePasses,
    faceClearance: params.faceClearance,
  };
}

function doRelax(n = params.iters) {
  if (!asm) return;
  relax(asm, torso, { ...relaxOpts(), iters: n });
  buildTileMesh(); updateHUD();
}

/**
 * Build a pattern and download it as a true-scale SVG.
 *
 * Note this builds its OWN shell rather than using the tiled one on screen.
 * The tile shell is the measuring instrument; a pattern wants a fine, smooth
 * triangulation of the body cut into one-cell-wide strips, because only a
 * strip with no interior vertices flattens without self-overlap. See
 * docs/01-geometry.md section 8 and docs/09-pattern.md.
 */
function exportPattern() {
  withBusy('building pattern…', () => {
    const pattern = currentPattern();
    console.table(pattern.panels.map((p) => ({
      panel: p.name, 'area cm2': p.areaCm2, darts: p.darts.length,
      edges: (p.runs || []).map((r) => r.seam || r.kind.toUpperCase()).join(' '),
    })));
    console.table(pattern.seams);
    const { svg, layout } = patternSVG(pattern, {
      fabricWidthCm: params.fabricWidthCm,
      seamAllowanceCm: params.seamAllowanceCm,
      showTiles: false,
      title: `${loadedName} (${pattern.meta.ease} cm ease)`,
    });
    console.log(`fabric ${layout.widthCm} x ${layout.heightCm.toFixed(0)} cm`);
    download(svg, 'image/svg+xml', `${loadedName}.svg`);
  });
}

function download(text, type, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function patternJSON() {
  const shell = buildGridShell(torso, {
    u: 1, cols: params.gores, rows: params.patternRows,
    vLo: params.vLo, vHi: params.vHi, ease: params.ease,
  });
  const { panels } = makePattern(shell, { mode: 'strips', stripWidth: 1, surface: torso });
  return exportPatternJSON(panels, {
    gores: params.gores, rows: params.patternRows, ease: params.ease,
    vLo: params.vLo, vHi: params.vHi, waistV: torso.landmarkV('waist'),
    body: 'parametric',
    drafted: new Date().toISOString().slice(0, 10),
  }, shell);
}

// where the waist sits in the body's v parameter, for the balance marks
const WAIST_V = () => torso.landmarkV('waist');

/** The pattern to act on: whatever is loaded, else draft one for this body. */
function currentPattern() {
  if (!loadedPattern) {
    loadedPattern = patternJSON();
    loadedName = `bodice-${params.gores}gore`;
  }
  return loadedPattern;
}

function exportPatternJSONFile() {
  withBusy('building pattern…', () => {
    const pattern = currentPattern();
    download(JSON.stringify(pattern), 'application/json', `${loadedName}.json`);
  });
}

/** Forget the loaded pattern, so the next export drafts for the body on screen. */
function redraftForThisBody() {
  loadedPattern = null;
  currentPattern();
  console.log(`drafted ${loadedPattern.panels.length} panels for the current body`);
  updateHUD();
}

/**
 * Sew an imported pattern and let it settle onto whichever body is loaded.
 *
 * Draping a pattern back onto the body it was drafted for only proves the round
 * trip. Draping it onto a DIFFERENT body is the useful operation, and it is the
 * thing a bought pattern can never tell you: not what size you are, but where
 * exactly this piece of paper stops matching you.
 */
function drapePattern(pattern) {
  withBusy('sewing and draping…', () => {
    try {
      garment = sew(pattern, torso, { ease: pattern.meta?.ease ?? params.ease });
      const report = drape(garment, torso, {
        iters: params.drapeIters, gravity: params.gravity,
      });
      fit = fitField(garment, torso);
      asm = garment;
      params.colour = 'fit';
      refreshGUI();
      console.table(report);
      console.log(`VERDICT: ${report.verdict}`);
      buildTileMesh();
      updateHUD();
    } catch (err) {
      alert(`could not drape that pattern: ${err.message}`);
      console.error(err);
    }
  });
}

function importPatternFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = () => {
    const f = input.files && input.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        loadedPattern = importPatternJSON(String(r.result));
        loadedName = f.name.replace(/\.json$/i, '');
        drapePattern(loadedPattern);
      } catch (err) {
        alert(err.message);
      }
    };
    r.readAsText(f);
  };
  input.click();
}

// ------------------------------------------------- saving and loading

/**
 * Ask for a .json file and hand its text to `use`.
 *
 * A file picker rather than a list of browser-local slots: a saved form or a
 * saved pattern is a thing you want to mail to a friend, put in a repo, or
 * still have after clearing the browser's data, and localStorage is none of
 * those.
 */
function pickJSONFile(use) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = () => {
    const f = input.files && input.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try { use(String(r.result), f.name.replace(/\.json$/i, '')); }
      catch (err) { alert(err.message); console.error(err); }
    };
    r.readAsText(f);
  };
  input.click();
}

function saveForm() {
  const doc = exportFormJSON(torso, { name: params.formName });
  download(JSON.stringify(doc, null, 2), 'application/json',
    formFileName(torso, params.formName));
  console.log(`saved the dress form: bust ${torso.cm().bust} waist ${torso.cm().waist}`);
}

function loadForm() {
  pickJSONFile((text, name) => {
    const loaded = importFormJSON(text);
    applyForm(torso, loaded);
    params.formName = loaded.meta.name || name;
    if (loaded.pose && POSES[loaded.pose]) params.pose = loaded.pose;
    refreshBody();
    rebuildMeasurementGUI();
    refreshGUI();
    console.log(`loaded the dress form "${params.formName}"`);
  });
}

/**
 * Save the pattern as it stands -- darts and all.
 *
 * The cutting table edits `loadedPattern` in place (see `openTable`), so what
 * is written here is the edited pattern, not the draft it started as. That is
 * the whole point: a dart taken out of a skirt panel is the work worth
 * keeping.
 */
function savePattern() {
  withBusy('saving pattern…', () => {
    const pattern = table && table.pattern ? table.pattern : currentPattern();
    loadedPattern = pattern;
    const darts = pattern.panels.reduce((n, p) => n + ((p.darts || []).length), 0);
    download(JSON.stringify(pattern), 'application/json', `${loadedName || 'pattern'}.json`);
    console.log(`saved ${pattern.panels.length} pieces, ${darts} dart(s)`);
  });
}

/** Load a pattern back onto the cutting table, where editing left off. */
function loadPatternToTable() {
  pickJSONFile((text, name) => {
    loadedPattern = importPatternJSON(text);
    loadedName = name;
    openTable();
    console.log(`${loadedName} is on the table: `
      + `${loadedPattern.panels.length} pieces, `
      + `${loadedPattern.panels.reduce((n, p) => n + ((p.darts || []).length), 0)} dart(s)`);
  });
}

/** Draft a pattern for the current body and immediately try it on. */
function tryOnCurrent() {
  withBusy('drafting…', () => drapePattern(currentPattern()));
}

/**
 * Whatever is on the body, as an OBJ.
 *
 * It used to be named `bodice-shell-u<module>.obj` after the tile library's
 * module size, which was wrong twice over once the shell went
 * (todos/tile-library-spec.md, hold H2): what **E** exports is usually a sewn
 * garment, not a bodice shell, and no module sizes it. Named after what is
 * actually in hand instead.
 */
function exportOBJ() {
  const name = loadedName || (garment ? 'garment' : 'mesh');
  const blob = new Blob([asm.toOBJ(name)], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.obj`;
  a.click();
  URL.revokeObjectURL(a.href);
}

// -------------------------------------------------------------------- HUD

/**
 * The numbers worth recording at a phase boundary -- the same ones
 * tools/trace.mjs prints, so a session in the viewer and a headless run can
 * be compared line for line. That parity is the whole point: when the two
 * disagree about the same garment, the difference is the bug. It is how the
 * viewer's seams were found stalling at 0.4 cm where the headless path
 * reached 0.032 cm.
 *
 * Clearance costs a few milliseconds over ~19k samples, so this is called at
 * phase boundaries and never per frame.
 */
function phaseMetrics(extra = {}) {
  if (!sim || !asm) return extra;
  try {
    const c = clearance(asm, torso, {
      collider: sim.collider,
      insetCm: Math.min(params.bodyInsetCm, params.clothThicknessCm / 2),
    });
    const r = sim.report();
    return {
      vertices: asm.verts.length,
      triangles: asm.tiles.length,
      insideAreaPct: c.insideAreaPct,
      deepestCm: c.deepestCm,
      visiblePct: c.visiblePct,
      trianglesTouched: c.trianglesTouched,
      medianGapCm: c.medianCm,
      maxStretchPct: r.maxStretchPct,
      rmsSpeedCmPerSec: r.rmsSpeedCmPerSec,
      simSeconds: +sim.time.toFixed(2),
      playing,
      widestSeamGapCm: +sim.maxStitchGap().toFixed(3),
      feedLeftCm: +sim.remainingFeedCm().toFixed(2),
      // The fabric the CLOTH was built from, not the one the dropdown is
      // showing now. Those are the same thing only until someone changes the
      // dropdown while a drop is still falling, and then this event gets
      // stamped with a fabric that never touched the simulation: a settle in
      // the log read `interfaced twill` over a 13.7 g silk disc, and another
      // read `denim` over a cotton jersey. Every number here comes from the
      // sim, so the label has to as well.
      fabric: sim.opts.fabric ?? params.fabric,
      // Whether the solver in this tab is the grain-aware one, and how hard
      // the bias is. Without this a run that shows no change is ambiguous
      // between "the shear mode does nothing" and "the page is running
      // yesterday's modules out of the browser cache", and three drops were
      // logged before anyone could tell which. A config that changes the
      // physics belongs in every event, not in a release note.
      grainAware: !!sim.grainAware,
      biasCompliance: sim.opts.biasCompliance,
      biasStrainFactor: sim.opts.biasStrainFactor,
      // Which thickness model this tab is running. 'slab' holds the cloth's
      // SURFACES apart (vertex-triangle and edge-edge); 'vertex' only pushes
      // vertex pairs apart and lets folds cross between them. Without this in
      // the event, a run that looks unchanged is ambiguous between the model
      // doing nothing and the browser serving cached modules.
      selfCollisionMode: sim.opts.selfCollisionMode,
      clothThicknessCm: sim.opts.clothThickness,
      selfCellCm: sim.selfCellUsed ? +sim.selfCellUsed.toFixed(2) : null,
      ...extra,
    };
  } catch (e) {
    return { metricsError: String(e && e.message || e), ...extra };
  }
}

/**
 * The drop tests' own phase boundary: the moment the cloth stops moving.
 *
 * The drop test had no telemetry at all until now -- its numbers went to
 * `console.table` and died with the tab, which is why two runs (silk habotai
 * and interfaced twill) left nothing but a `session-start` in the log. The
 * interesting measurement is not the release, it is where the cloth ENDED UP,
 * so this is called from the settle test in the render loop.
 *
 * The verdict comes from `dropOutcome`, the same function `dropDisc` uses
 * headlessly, so `restingAt` and `slipCm` here are comparable with
 * `tools/trace.mjs` rather than merely similar to it.
 */
function logDropSettled(outcome) {
  if (!sim || !sim.drop || sim.drop.logged) return;
  sim.drop.logged = true;
  try {
    const extra = sim.drop.kind === 'accordion'
      ? { test: 'accordion', ...(stackReport() || {}), ...sim.selfOverlaps() }
      : { test: 'disc', ...dropOutcome(sim, torso, sim.drop) };
    tlog(`${sim.drop.kind === 'accordion' ? 'accordion' : 'drop'}-${outcome}`,
      phaseMetrics({ ...extra, healthy: sim.healthy() }));
  } catch (e) {
    tlog(`${sim.drop.kind}-${outcome}`, { outcomeError: String(e && e.message || e) });
  }
}

/**
 * What the side-car is doing, as one line.
 *
 * A function and not an object literal indexed by state, which is how this
 * was first written and was a crash: `{running: a, done: b}[state]` builds the
 * whole object first, so the `done` branch dereferenced the result before
 * there was one and threw while the job was still running -- taking the
 * side-car call down with it.
 */
function drapeLine(sc) {
  switch (sc.state) {
    case 'running':
      return `draping… (${((Date.now() - sc.since) / 1000).toFixed(0)} s)`;
    case 'done':
      return `${sc.backend}, ${sc.seconds} s -- ${sc.pen.worstCm} cm inside`
        + ` at ${sc.pen.insideSamples} of ${sc.pen.samples} sample points`;
    case 'failed':
      return `the drape failed: ${sc.error}`;
    default:
      return String(sc.state);
  }
}

/**
 * What the hand assembly is doing, in the HUD rather than in the console.
 *
 * Three things have to be on screen at all times while arranging, because all
 * three change with every button press: what is selected, what is being sewn,
 * and -- the whole point of the force-limited seam -- which seams will not
 * close and by how much.
 */
function assemblyRows(row0, cls0) {
  const a = assembling;
  const nSel = a.selected.size;
  const names = [...a.selected].slice(0, 6)
    .map((i) => a.pattern.panels[i].name).join(', ');
  const rows = sim.stitches.length
    ? sim.stitchReport({ closedCm: params.weldTolCm }) : [];
  const live = rows.filter((r) => r.sewing !== 'no');
  const open = live.filter((r) => r.maxGapCm > params.weldTolCm);
  const peak = Math.max(0, ...sim.stitches.filter((x) => x.active).map((x) => x.tensionGf));

  const togo = sim.remainingFeedCm ? sim.remainingFeedCm() : 0;
  const phaseLine = () => {
    if (a.phase === 'stitching') {
      return `sewing at ${params.sewSpeedCmPerSec} cm/s -- ${togo.toFixed(1)} cm to go,`
        + ` about ${(togo / Math.max(0.01, params.sewSpeedCmPerSec)).toFixed(0)} s.`
        + ' W stops it here.';
    }
    if (a.phase === 'falling') {
      // Say what is actually happening, not what phase we are nominally in.
      // Reporting 'falling' while paused is the same class of mistake as the
      // HUD reporting 0.00 cm inside the body while the figure was visibly
      // through the cloth: a label that cannot be falsified by the state.
      if (drapeRun && drapeRun.state === 'running') return 'sewn, and falling';
      if (!playing) return 'sewn — paused. Space to run gravity.';
      return 'sewn, and falling';
    }
    if (!nSel) return 'arranging -- nothing selected. Click a piece, or A for all.';
    return togo > params.weldTolCm
      ? `arranging -- ${togo.toFixed(1)} cm of seam left to take up.`
        + ' W carries on, X welds and drops.'
      : `arranging ${nSel} piece(s) -- W sews the seams between them, X welds and drops`;
  };
  let out = row0('phase', phaseLine());
  if (a.phase !== 'falling') {
    out += row0('selected', nSel
      ? `${nSel} of ${a.pattern.panels.length}: ${names}${nSel > 6 ? ' …' : ''}`
      : 'none', cls0(nSel > 0));
  }
  out += row0('seams sewn', `${a.sewn.size} of ${new Set(a.laid.stitches.map(seamKeyOf)).size}`);
  if (live.length) {
    out += row0('thread tension', `${peak.toFixed(0)} of ${params.maxTensionGf} gf peak`,
      cls0(peak < params.maxTensionGf * 0.9));
    out += row0('widest seam gap', `${sim.maxStitchGap().toFixed(2)} cm`,
      cls0(sim.maxStitchGap() <= params.weldTolCm));
    // How far the cloth has fallen behind the feed. Small is the seam keeping
    // up; large means it is jammed and the thread is doing all it can.
    const lag = sim.maxStitchGap() - togo;
    out += row0('cloth behind the feed', `${Math.max(0, lag).toFixed(2)} cm`,
      cls0(lag < 0.5));
  }
  for (const r of open) {
    out += row0(`&nbsp;&nbsp;${r.seam}`, r.verdict, 'warn');
  }
  return out;
}

const fitReportOf = () => fitReport(garment, torso);

/**
 * The expensive half of the HUD, measured at checkpoints rather than at 60 Hz.
 *
 * `sim.report()` walks every edge for strain and asks the body collider about
 * every vertex AND every edge midpoint; `hemProfile` walks the hem. On the
 * darted skirt that is most of a frame: the wasm sewing steps in 17 ms and
 * the viewer was taking **210 ms** a frame, because this ran inside the
 * stepping loop. Measuring the cloth is not free and does not need to happen
 * between one creep of the feed and the next.
 *
 * So it is computed when something has actually HAPPENED -- the pieces are
 * laid out, a sewing pass ends, the weld, the drape returns, the cloth
 * settles -- and the panel says so when what it is showing is older than the
 * garment on screen. A stale number labelled stale is useful; a stale number
 * labelled nothing is how a HUD comes to report 0.00 cm through a visibly
 * broken drape.
 */
let hudStats = null;
let hudStatsStale = false;

function hudSnapshot(measure) {
  if (!sim) { hudStats = null; return null; }
  if (measure || !hudStats || hudStats.sim !== sim) {
    hudStats = {
      sim,
      r: sim.report(),
      hem: (asm && asm.meta && asm.meta.skirt) ? hemProfile(asm) : null,
    };
    hudStatsStale = false;
  }
  return hudStats;
}

/** The tool as the HUD says it: with its setting, or with its absence. */
function toolDescription() {
  if (params.tool === 'dart') return `dart, ${params.intakeDeg} deg intake`;
  if (params.tool === 'spread') return `spread, ${params.spreadDeg} deg`;
  if (params.tool === 'mirror') return `mirror, ${params.mirrorMode}`;
  if (params.tool === 'join') return `join, refuse past ${params.joinToleranceCm} cm`;
  if (isPlanned(params.tool)) return `${toolLabel(params.tool)} -- not built yet`;
  // Not a default of 'select'. That is what this said, and it meant the HUD
  // reported "select" while the turn tool was selected and turning things --
  // the panel saying one thing and the pointer doing another.
  return params.tool;
}

/** @param opts.measure  re-measure the cloth; a checkpoint, not a frame. */
function updateHUD(opts = {}) {
  const el = document.getElementById('stats');
  // The menubar's leftmost cell names the open document. It is set here, and
  // only here, because `loadedName` is assigned at eight scattered places and
  // a `setBrand` beside each of them is one more place to forget -- which is
  // exactly how a label goes stale. Everything that changes what is in hand
  // calls `updateHUD`, so the bar and the HUD's `pattern` row below cannot
  // disagree: they are read from the same variable in the same paint.
  bar.setBrand(loadedName || '(unsaved)');
  syncSewButton();
  syncArrangeDialog();
  syncTableUI();
  if (table && table.visible) {
    const r = table.report();
    const row = (k, v, c = '') => `<tr><td>${k}</td><td class="${c}">${v}</td></tr>`;
    el.innerHTML = '<table>'
      + row('on the table', `${r.pieces} pieces, ${r.seams} seams, ${r.darts} darts`)
      + row('cloth', `${(r.clothCm2 / 10000).toFixed(3)} m2`)
      + row('tool', toolDescription(), isPlanned(params.tool) ? 'warn' : '')
      + row('will it sew?', r.ok ? 'yes' : r.problems.join('; '), r.ok ? 'ok' : 'warn')
      + row('worst seam mismatch', `${r.worstSeamMismatchCm} cm`,
        r.worstSeamMismatchCm < 0.1 ? 'ok' : 'warn')
      + '</table>'
      + '<div style="margin-top:6px;color:#9aa0aa;font-size:11px">'
      + 'drag from an apex outwards to place a dart or a spread &middot; '
      + 'U undoes &middot; J lifts the pieces onto the body</div>';
    return;
  }
  if (!asm || !asm.tiles.length) {
    const M = torso.M, u = torso.m.units;
    const k = u === 'in' ? 1 / INCH : 1;
    const f2 = (v) => (v * k).toFixed(1);
    // What the finished body MEASURES, beside what was asked for. A generator
    // that silently misses the number it was given is the worst failure it
    // has, because everything downstream still runs and the figures merely
    // stop being true (`todos/body-measurements-spec.md` section 3 item 3).
    // `MET_TOL` is the solver's own tolerance, so a value shown plainly is
    // one the solve reached.
    const A = torso.measure();
    const MET_TOL = 0.15;
    const got = (asked, achieved) => (achieved === undefined
      || Math.abs(achieved - asked) <= MET_TOL
      ? `${f2(asked)} ${u}`
      : `<span class="warn">${f2(asked)} → ${f2(achieved)} ${u}</span>`);
    el.innerHTML = '<table>'
      + `<tr><td>height</td><td>${f2(M.height)} ${u}</td></tr>`
      + `<tr><td>bust / underbust</td><td>${got(M.bust, A.bust)} / `
        + `${got(M.underBust, A.underBust)}</td></tr>`
      + `<tr><td>waist / low hip</td><td>${got(M.waist, A.waist)} / `
        + `${got(M.lowHip, A.lowHip)}</td></tr>`
      + `<tr><td>back length</td><td>${got(M.backLength, A.backLength)}</td></tr>`
      + `<tr><td>apex to apex</td><td>${got(M.apexToApex, A.apexToApex)}</td></tr>`
      + `<tr><td>posture</td><td>${M.posture}</td></tr>`
      + `<tr><td>belly / seat</td><td>${M.bellyProtuberance} / ${M.buttocksShape}</td></tr>`
      + `<tr><td>shoulder slope</td><td>${M.shoulderSlope}</td></tr>`
      + `<tr><td>bust apex height</td><td>${f2(torso.heights.bust)} ${u} above waist</td></tr>`
      + `<tr><td>bust projection</td><td>${f2(torso.bustProjection)} ${u} (derived)</td></tr>`
      + `<tr><td>surface area</td><td>${(torso.surfaceArea() / 10000).toFixed(3)} m2</td></tr>`
      + '</table>'
      // The generator composes this sentence and, until now, nobody read it.
      + (torso.warning
        ? `<div class="warn" style="margin-top:6px;font-size:11px">${torso.warning}</div>`
        : '')
      + (torso.advisory
        ? `<div style="margin-top:6px;color:#c9a227;font-size:11px">${torso.advisory}</div>`
        : '')
      // This said "step one: the body. turn on shell or press T" -- the old
      // pipeline's numbering, body -> tiled shell -> unfold, which the project
      // left and tile-library-todo.md item 5 removed. It then named K and T as
      // "draft a skirt" and "try a pattern on", and T DOES NEITHER: it opens
      // the cutting table. Try-on has no key at all; it is the first entry on
      // the actions menu (todos/action-menus-spec.md section 4, the same
      // correction as the help strip's).
      + '<div style="margin-top:6px;color:#9aa0aa;font-size:11px">'
      + 'the body. press <b>K</b> to draft a skirt for it, or pick '
      + '<b>try the current pattern on</b> from the actions menu.</div>';
    return;
  }
  const cls0 = (ok) => (ok ? 'ok' : 'warn');
  const row0 = (k, v, c = '') => `<tr><td>${k}</td><td class="${c}">${v}</td></tr>`;
  if (sim) {
    const snap = hudSnapshot(opts.measure);
    const r = snap.r;
    const p0 = sim.pattern && sim.pattern.meta;
    el.innerHTML = '<table>'
      + row0('cloth', `${params.fabric}, ${r.weightG} g over ${(r.areaCm2 / 10000).toFixed(2)} m2`)
      + row0('hole / hem', p0 ? `${p0.holeCircumferenceCm} / ${p0.hemCircumferenceCm} cm` : '-')
      + row0('mesh', `${asm.tiles.length} triangles, ${r.vertices} vertices`)
      + (assembling ? assemblyRows(row0, cls0) : '')
      + row0('simulated', `${r.seconds.toFixed(2)} s`)
      + row0('still?', `${r.rmsSpeedCmPerSec} cm/s rms`, cls0(r.rmsSpeedCmPerSec < 0.3))
      + row0('touching the body', `${r.contactVerts} vertices (${r.contactPct} %)`)
      // Vertices AND edge midpoints. Reporting vertices alone said "0.00 cm"
      // while the dress form was plainly visible through a half-sewn skirt:
      // every vertex was outside and the triangles between them were not.
      //
      // The body is drawn inset by half the cloth's thickness, so penetration
      // shallower than that is not visible on screen. Both numbers are shown:
      // hiding the real one behind the rendered one is how the HUD came to
      // report 0.00 cm through a visibly broken drape in the first place.
      + row0('inside the body', (() => {
        const d = r.deepestPenetrationCm;
        const hidden = Math.min(params.bodyInsetCm, params.clothThicknessCm / 2);
        if (d <= hidden) {
          return `${d.toFixed(2)} cm -- within the cloth's own thickness,`
            + ' so nothing shows';
        }
        return `${d.toFixed(2)} cm, of which ${(d - hidden).toFixed(2)} cm shows`
          + (r.deepestEdgeCm > r.deepestVertexCm ? ' (between the vertices)' : '');
      })(), cls0(r.deepestPenetrationCm
        <= Math.min(params.bodyInsetCm, params.clothThicknessCm / 2)))
      + (drapeRun ? row0('drape', drapeLine(drapeRun),
        cls0(drapeRun.state !== 'failed')) : '')
      + row0('stretch mean / max', `${r.meanStrainPct} / ${r.maxStretchPct} %`,
        cls0(r.maxStretchPct < 10))
      + row0('seams stretched', `${r.stretchedSeamsPct} %`)
      + row0('hem height', `${r.bottomYcm.toFixed(1)} cm`)
      + (asm.meta && asm.meta.skirt && snap.hem ? (() => {
        const hp = snap.hem;
        return row0('panels / seams', `${asm.meta.panels} / ${(sim.pattern.seams || []).length}`)
          + row0('waist ring', `${asm.meta.waistRingCm} cm`)
          + row0('folds in the hem', `${hp.folds}, ${hp.foldDepthCm} cm deep`)
          + row0('hem, cut vs hung', `${sim.pattern.meta.hemCm} vs ${hp.hemLengthCm} cm`)
          + row0('hem unevenness', `${hp.hemUnevennessCm} cm`,
            cls0(hp.hemUnevennessCm < 2));
      })() : '')
      + (hudStatsStale
        ? row0('these numbers', 'as of the last stop -- the cloth has moved since', 'warn')
        : '')
      + '</table>'
      + '<div style="margin-top:6px;color:#9aa0aa;font-size:11px">'
      + 'red = stretched &middot; blue = slack, it will fold here</div>';
    return;
  }
  const s = asm.stats(torso, params.ease);
  const fc = faceClearanceReport(asm, torso, 0);   // against the real body
  const cls = (ok) => (ok ? 'ok' : 'warn');
  const row = (k, v, c = '') => `<tr><td>${k}</td><td class="${c}">${v}</td></tr>`;
  if (garment && asm === garment) {
    const r = fitReportOf();
    el.innerHTML = '<table>'
      + row('pattern', loadedName || '(drafted here)')
      + row('garment', `${garment.meta.panels} panels sewn`)
      + row('seams', (loadedPattern && loadedPattern.seams) ? loadedPattern.seams.length : '-')
      + row('gap min / median', `${r.minGapCm.toFixed(2)} / ${r.medianGapCm.toFixed(2)} cm`)
      + row('gap p10 / p90', `${r.p10GapCm.toFixed(2)} / ${r.p90GapCm.toFixed(2)} cm`)
      + row('tension mean', `${r.meanTensionPct.toFixed(2)} %`, cls(r.meanTensionPct < 1))
      + row('tension max', `${r.maxTensionPct.toFixed(1)} %`, cls(r.maxTensionPct < 10))
      + row('tight spots', r.tightSpots, cls(r.tightSpots === 0))
      + row('verdict', r.verdict, cls(r.verdict === 'good fit'))
      + '</table>'
      + '<div style="margin-top:6px;color:#9aa0aa;font-size:11px">'
      + 'red = stretched (too small) &middot; blue = stands off (too big)</div>';
    return;
  }
  el.innerHTML = '<table>'
    + row('triangles', s.tiles)
    + row('vertices / edges', `${s.vertices} / ${s.edges}`)
    + row('DOF (3V-E-6)', s.dof, cls(s.dof < s.vertices * 0.3))
    + row('shell area', `${(s.areaCm2 / 10000).toFixed(3)} m2`)
    + row('seam length', `${(s.seamLengthCm / 100).toFixed(1)} m`)
    + row('fit rms / max', `${s.rmsFitCm.toFixed(2)} / ${s.maxFitCm.toFixed(2)} cm`,
      cls(s.rmsFitCm < 0.8))
    + row('corners inside body', `${s.deepestPenetrationCm.toFixed(2)} cm`, cls(s.deepestPenetrationCm < 0.2))
    + row('faces cutting in', `${fc.tilesCuttingIn} tiles, ${fc.deepestFaceCm.toFixed(2)} cm`,
      cls(fc.tilesCuttingIn === 0))
    + row('seam strain rms', `${(s.rmsStrain * 100).toFixed(1)} %`, cls(s.rmsStrain < 0.08))
    + row('seam strain max', `${(s.maxStrain * 100).toFixed(0)} %`, cls(s.maxStrain < 0.3))
    + row('edge conflicts', s.conflictEdges, cls(s.conflictEdges < 10))
    + row('mean |defect|', `${s.meanAbsDefectDeg.toFixed(1)} deg`)
    + row('total defect', `${s.totalDefectDeg.toFixed(0)} deg`)
    + row('interior verts', s.interiorVertices)
    + '</table>';
}

// -------------------------------------------------------------------- GUI

// The menubar owns the floating dialogs: one per entry, each draggable,
// collapsible, closable, and remembering where it was left (dockui.js).
// Sections move out of the single panel and into their own dialog one at a
// time; what is still in `gui` has not been moved yet.
const bar = new MenuBar({ reserveRight: 450 });

/** A dialog with a lil-gui inside it, so a section reads the same as a folder. */
function dialogGUI(opts) {
  const dlg = bar.dialog(opts);
  fillDialogGUI(dlg, opts.width ?? 430);
  return dlg;
}

/**
 * Put a fresh lil-gui root in a dialog, replacing whatever was there.
 *
 * Most sections are built once. The measurement form is not: it is destroyed
 * and rebuilt whenever the unit or the standard size changes, which as a
 * folder was `fMeas.destroy()` and `addFolder` again. A dialog's contents are
 * a lil-gui ROOT rather than a folder, so the same gesture is this -- and it
 * reassigns `dlg.gui`, which is what `refreshGUI` iterates.
 */
function fillDialogGUI(dlg, width = 430) {
  if (dlg.gui) dlg.gui.destroy();
  const g = new GUI({ container: dlg.body, width });
  g.domElement.style.setProperty('--width', '100%');
  dlg.gui = g;
  return g;
}

/**
 * Push every controller's display, wherever it lives. The sections are
 * spread over several lil-gui roots now (the main panel and one per dialog),
 * so a programmatic change to `params` has to reach all of them -- a
 * `gui.controllersRecursive()` alone would silently leave the dialogs stale.
 */
function refreshGUI() {
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
  for (const d of bar.dialogs.values()) {
    if (d.gui) d.gui.controllersRecursive().forEach((c) => c.updateDisplay());
  }
}

const gui = new GUI({ title: 'bodice', width: 430 });
// clear of the menubar
// ...and below the toolbar when one is up. These are INLINE, so they beat
// `.lil-gui.autoPlace` in index.html, which says the same thing: the first
// version of the toolbar changed only the stylesheet and the panel did not
// move an inch while the HUD did (measured on the served page, 2026-11-29).
// Two places saying one thing is one of them being read.
gui.domElement.style.top = 'calc(var(--bar-h) + var(--toolbar-h))';
gui.domElement.style.maxHeight = 'calc(100vh - var(--bar-h) - var(--toolbar-h))';
// ------------------------------------------------------------ the body
//
// The body was one folder with five subfolders in it, which is the panel's
// own fault one level down: the subfolder you want is scrolled off inside the
// window. It is a MENU now (17-interface.md), one dialog per subsection, so
// the measurement form and the pose can be open beside each other and each
// remembers where it was put. The menu holds no state of its own.
//
// Five entries, not four: what was loose in the folder -- the size chart, the
// unit, the two readouts -- cannot sit on a menu, which lists dialogs, so it
// has a dialog of its own. todos/body-dialog-spec.md §2.
const bodyMenu = bar.menu({ id: 'body', label: 'body' });

const formDialog = dialogGUI({
  id: 'body-form', label: 'size and units', title: 'size and units',
  menu: bodyMenu,
  hint: 'start from a standard size, choose the unit, and read the model back',
});
const fBody = formDialog.gui;

const measDialog = dialogGUI({
  id: 'body-measurements', label: 'measurements',
  title: `measurements (${torso.m.units})`,
  menu: bodyMenu,
  hint: 'what a made-to-measure service asks for, plus the breadth and depth '
      + 'pairs: a girth alone does not say what shape a cross section is',
});

const shapeDialog = dialogGUI({
  id: 'body-shape', label: 'shape', title: 'shape', menu: bodyMenu,
  hint: 'belly, buttocks, posture and shoulder slope: the named shapes a '
      + 'size chart implies and does not let you choose',
});

const asymDialog = dialogGUI({
  id: 'body-asymmetry', label: 'asymmetry', title: 'asymmetry', menu: bodyMenu,
  hint: 'what no size chart offers: one shoulder lower, a shifted or rotated torso',
});

const armsDialog = dialogGUI({
  id: 'body-arms', label: 'arms, legs and poses', title: 'arms, legs and poses',
  menu: bodyMenu,
  hint: 'the limbs: their size, where they are put, whether they are drawn, '
      + 'and whether the cloth collides with them',
});

const sizeNames = SIZE_CHART.labels.eu.map((eu, i) =>
  `EU ${eu} / US ${SIZE_CHART.labels.us[i]} / UK ${SIZE_CHART.labels.uk[i]}`);
fBody.add(params, 'sizePreset', sizeNames).name('standard size').onChange((v) => {
  torso.applyStandardSize(sizeNames.indexOf(v));
  refreshBody();
  rebuildMeasurementGUI();
});

/**
 * The measurement form, mirroring what a made-to-measure service asks for.
 * Rebuilt on a unit change because the ranges and the stored values both move.
 *
 * The bounds are NOT written here. They are derived from `SIZE_CHART` and the
 * default body by `measurementRanges()` in `app/js/body.js`, because the
 * hand-written ones this table used to carry came from nowhere and let the
 * form ask for combinations that are not bodies
 * (`todos/body-measurements-spec.md` section 3 item 2).
 */
const RANGES = measurementRanges();
const MEASUREMENTS = [
  ['height', 'total stature'],
  ['bust', 'fullest part'],
  ['underBust', 'directly under the bust'],
  ['waist', 'natural waist'],
  ['lowHip', 'fullest part of the seat'],
  ['neckCircumference', 'base of the neck'],
  ['neckHeight', 'how much neck to carry above the nape'],
  ['backLength', 'nape to waist, down the back'],
  ['bustHeightFromCBNP', 'nape over the shoulder to the apex'],
  ['frontLengthFromCBNP', 'nape over the shoulder and apex to the waist'],
  ['backWidth', 'across the back between the armholes'],
  ['apexToApex', 'bust point to bust point'],
  ['waistToHip', 'waist down to the low hip'],
  ['crotchDepth', 'waist down to the crotch (the rise)'],
  ['waistToKnee', 'waist down to the knee'],
  ['thighGirth', 'fullest part of the upper thigh'],
  ['kneeGirth', 'around the knee'],
  // The arm. These live here and not in the arms dialog so that they get the
  // DERIVED bounds of `measurementRanges()` and the unit conversion, like
  // every other measurement -- `upperArmGirth` used to sit beside the pose
  // angles with a hand-written 15 to 60 (todos/arms-spec.md D6).
  ['upperArmGirth', 'fullest part of the upper arm'],
  ['elbowGirth', 'around the elbow, measured bent'],
  ['forearmGirth', 'fullest part of the forearm'],
  ['wristGirth', 'around the wrist'],
  ['shoulderToElbow', 'shoulder point down to the elbow'],
  ['shoulderToWrist', 'shoulder point to the wrist, arm bent'],
];

/**
 * Breadth and depth. A girth alone does not say what SHAPE a cross section is:
 * 98 cm of hip can be wide and flat or narrow and deep, and those need
 * different patterns. Zero means "use the default proportion"; one half of a
 * pair on its own is enough, and sets the aspect against the girth.
 */
const SHAPE_PAIRS = [
  ['hipWidth', 'low hip, side to side (bitrochanteric breadth)'],
  ['hipThickness', 'low hip, front to back (buttock depth)'],
  ['waistWidth', 'waist, side to side'],
  ['waistThickness', 'waist, front to back'],
];
/**
 * The measurement form is rebuilt rather than updated, because a unit change
 * moves the ranges and the stored values both. It is its own dialog now, so
 * the rebuild replaces that dialog's lil-gui root and renames the dialog --
 * the unit is in the title, where it was in the folder's name.
 */
function rebuildMeasurementGUI() {
  const fMeas = fillDialogGUI(measDialog);
  measDialog.setTitle(`measurements (${torso.m.units})`);
  const k = torso.m.units === 'in' ? 1 / INCH : 1;
  // The hints in the table are not shown anywhere; see the spec's section 3.
  for (const [key] of MEASUREMENTS) {
    const [lo, hi] = RANGES[key];
    fMeas.add(torso.m, key, +(lo * k).toFixed(1), +(hi * k).toFixed(1), k < 1 ? 0.1 : 0.5)
      .name(key.replace(/([A-Z])/g, ' $1').toLowerCase())
      .onFinishChange((v) => {
        // Soft coupling: the girths a graded chart moves together move
        // together here too, carrying the person's own deviation with them,
        // and anything carried can simply be edited afterwards
        // (`todos/body-measurements-spec.md` section 4 question 2).
        const also = coupledEdit(torso.m, key, v, lastM[key]);
        for (const [key2, v2] of Object.entries(also)) {
          const [lo2, hi2] = RANGES[key2];
          torso.m[key2] = Math.min(Math.max(v2, lo2), hi2);
        }
        if (Object.keys(also).length) fMeas.controllers.forEach((c) => c.updateDisplay());
        refreshBody();
      });
  }
  const fPairs = fMeas.addFolder('breadth and depth (0 = default shape)').close();
  for (const [key] of SHAPE_PAIRS) {
    const [lo, hi] = RANGES[key];
    fPairs.add(torso.m, key, +(lo * k).toFixed(1), +(hi * k).toFixed(1), k < 1 ? 0.1 : 0.5)
      .name(key.replace(/([A-Z])/g, ' $1').toLowerCase())
      .onFinishChange(refreshBody);
  }
}

fBody.add(torso.m, 'units', ['cm', 'in']).name('units').onChange((u) => {
  // convert what is stored, so the body does not change shape when the
  // units do -- which is the whole point of a unit toggle
  const f = u === 'in' ? 1 / INCH : INCH;
  for (const key of LENGTH_KEYS) {
    if (typeof torso.m[key] === 'number') torso.m[key] = +(torso.m[key] * f).toFixed(2);
  }
  refreshBody();
  rebuildMeasurementGUI();
});

const fShape = shapeDialog.gui;
fShape.add(torso.m, 'bellyProtuberance', Object.keys(BELLY)).name('belly protuberance')
  .onChange(refreshBody);
fShape.add(torso.m, 'buttocksShape', Object.keys(BUTTOCKS)).name('buttocks shape')
  .onChange(refreshBody);
fShape.add(torso.m, 'posture', Object.keys(POSTURE)).name('posture').onChange(refreshBody);
fShape.add(torso.m, 'shoulderSlope', Object.keys(SHOULDER_SLOPE)).name('shoulder slope')
  .onChange(refreshBody);

const fa = asymDialog.gui;
for (const [k2, lo, hi] of [['shoulderDrop', 0, 8], ['lateralShift', -8, 8],
  ['bustAsym', -5, 5], ['rotation', -20, 20]]) {
  fa.add(torso.m, k2, lo, hi, 0.1).onFinishChange(refreshBody);
}

const fArms = armsDialog.gui;
fArms.add(params, 'pose', Object.keys(POSES)).name('pose').onChange((v) => {
  torso.applyPose(v);
  refreshBody();
  refreshGUI();
  if (loadedPattern) drapePattern(loadedPattern);
});
// The arm girths moved to the measurements dialog, where the bounds are
// derived rather than written by hand (todos/arms-spec.md D6). What stays here
// is what this dialog is for: the angles, and the display switches.
fArms.add(torso.m, 'armRaise', 0, 110, 1).name('arm raise (abduction)').onChange(refreshBody);
fArms.add(torso.m, 'armForward', -40, 80, 1).name('arm forward (flexion)').onChange(refreshBody);
fArms.add(torso.m, 'elbowFlex', 0, 145, 1).name('elbow bend').onChange(refreshBody);
// T5 and T2. The body clamps both to what the surface can take and says so in
// the HUD's warning when it has to, so the slider may legitimately ask for
// more than it gets -- `Body.shoulderLiftLimit`.
fArms.add(torso.m, 'shoulderRaise', -6, 3, 0.1).name('shrug (shoulders up/down)')
  .onChange(refreshBody);
fArms.add(torso.m, 'scapularRise', 0, 3, 0.1)
  .name('how far the shoulder follows the arm, cm per 90 deg').onChange(refreshBody);
fArms.add(torso.m, 'legSpread', 0, 35, 1).name('legs apart (abduction)').onChange(refreshBody);
fArms.add(torso.m, 'legForward', -20, 95, 1).name('legs forward (sitting)').onChange(refreshBody);
fArms.add(torso.m, 'stride', 0, 45, 1).name('stride (one fore, one back)').onChange(refreshBody);
fArms.add(params, 'showArms').onChange((v) => { if (armMesh) armMesh.visible = v; });
fArms.add(params, 'showArmscye').name('show armscye').onChange((v) => {
  if (armscyeLines) armscyeLines.visible = v;
});
fArms.add(params, 'armsCollide').name('arms block the cloth').onChange(() => {
  torso.includeArms = params.armsCollide;
});
fArms.add(params, 'showLegs').name('show legs (the body below the crotch)')
  .onChange((v) => { if (legMesh) legMesh.visible = v; });
fArms.add(params, 'legsCollide').name('legs block the cloth').onChange(() => {
  torso.includeLegs = params.legsCollide;
});

fBody.add({ f: () => frameScene(true) }, 'f').name('reframe the view');

// ------------------------------------------------- the static fit
//
// A dialog of its own on the bar, 2026-11-28, at the user's request:
// "similar to files or cloth" -- one entry, not a menu, because this section
// has no subfolders to become entries the way `body` did.
// todos/fit-dialog-spec.md.
//
// The title keeps the parenthesis the folder carried. It is not decoration:
// it is the one thing that separates this from the drape, and `fit` alone
// would read as physics. The label on the bar is the short word (17-interface.md:
// the label names the section, the title is its name in full).
const fitDialog = dialogGUI({
  id: 'fit', label: 'fit', title: 'fit (static, no physics)', width: 430,
  hint: 'settle the mesh in hand onto the body with no mass, no velocity and '
      + 'no clock: deterministic, and finished in one press',
});
const fFit = fitDialog.gui;
fFit.add(params, 'iters', 1, 120, 1);
fFit.add(params, 'attract', 0, 1, 0.01).name('pull to body');
fFit.add(params, 'push', 0, 1, 0.01).name('push out of body');
fFit.add(params, 'gravity', 0, 0.2, 0.005).name('fall (cm/iter)');
fFit.add(params, 'tangentDrift', 0, 1, 1).name('allow sliding');
fFit.add(params, 'edgeStiffness', 0.1, 1, 0.05);
fFit.add(params, 'edgePasses', 1, 8, 1);
fFit.add(params, 'faceClearance', 0, 1, 0.05).name('lift tiles off body');
fFit.add({ relax: () => doRelax() }, 'relax').name('relax [space]');

// ------------------------------------------------- the pattern producers
//
// A menu named for what its entries MAKE, not for what they do to the screen.
// Declared here, between `fit` and `actions`, because the bar is in creation
// order and that order is the order of the work: a body, a fit, a pattern
// drafted over it, then the actions that assemble it.
//
// The user, 2026-11-29, having asked what `flare and gathers` was and been
// told it is one producer's argument list: *"In that case we want to create a
// new "patterns" menu, add a submenu for that, put the settings in a dialog,
// with a button to validate which will do the same thing as what "lay the
// pieces out" does today."* The dialog it holds is built down at the flared
// skirt's own site, where its sliders are; the entry's place on the bar is
// fixed here. ONE entry today and the menu is shaped for two: the `pattern`
// folder is the other producer, and a menu designed for one producer when
// there are two is how the panel got the way it is.
// todos/patterns-menu-spec.md.
const patternsMenu = bar.menu({ id: 'patterns', label: 'patterns' });

// ------------------------------------------------- the actions, and files
//
// Two menus of COMMANDS, which is a different kind of entry from the rest of
// the bar: `body` and `tests` group windows full of numbers, and these group
// things that happen once when they are picked (dockui.js `Menu.command`).
//
// The user's criterion, 2026-11-28: *"'try the current pattern on', then J,
// then W and X are actions that change what's on screen so they should go in
// an action menu. Export/import actions should go in their own menu."* Every
// one of these eight was written out three to five times across seven
// sections of the panel -- four copies of J alone -- and those copies are
// gone, so the menu is the one place each is pressed.
// todos/action-menus-spec.md.
const actionsMenu = bar.menu({ id: 'actions', label: 'actions' });
actionsMenu.command({
  label: 'try the current pattern on', run: tryOnCurrent,
  hint: 'sew the pattern in hand and lay it on the body geometrically: no physics, no clock',
});
// The other whole-garment route: one key that drafts, sews and hangs the
// flared skirt without stopping. Moved off the `flare and gathers` folder on
// the user's instruction, 2026-11-29: it changes what is on screen, so it is
// an action (todos/action-menus-spec.md section 1).
actionsMenu.command({
  label: 'draft, sew and hang it [K]', run: startSkirt,
  hint: 'draft the flared skirt from the sliders, sew it flat, pin the waistband and hang it: the whole run, one press',
});
actionsMenu.command({
  label: 'put the pieces on the table [T]', run: () => openTable(),
  hint: 'lay whatever pattern is in hand flat on the cutting table beside the body, camera straight down, ready to edit',
});
// 1-2-3 because J -> W -> X is a real sequence, and this menu is now the only
// place it is written down: it used to be numbered inside two folders.
actionsMenu.command({
  label: '1. lay the pieces out [J]', run: startAssembly,
  hint: 'lift the pieces onto the body as cloth, gravity off, nothing moving yet',
});
// Step 2 is the one entry on this menu that is NOT a command: the sewing has
// six numbers, and they used to stand in the panel's `sew` subfolder all day,
// whether anything was being sewn or not. The user, 2026-11-29: *"the sewing
// parameters are always visible on the right. The goal is to move them to the
// sew action. When the menu is clicked, the modal box must appear with the
// sewing parameters, and a button to start/stop the sewing."* So the entry
// opens a dialog that holds both -- the numbers the pass reads, and the one
// button that starts it and stops it. todos/sew-dialog-spec.md.
const sewDialog = dialogGUI({
  id: 'sew', label: '2. sew / stop the seams [W]', title: 'sew the seams',
  menu: actionsMenu, width: 430,
  hint: 'draw the selected seams closed at a constant feed, and the six numbers '
      + 'the pass reads; the button stops it where it is',
});
const fSew = sewDialog.gui;
// The button first, because it is what the entry was before this dialog
// existed: open the window and the action is under the pointer, not under six
// sliders. **`Start` and `Stop`**, in the user's words, 2026-11-29: *"I ask
// for the button to be named Start / Stop"* -- it was first written with the
// entry's own wording, `sew the seams` / `stop where it is`, which is the
// menu's sentence repeated inside the window it opens. The label is still the
// phase and not the press: `pauseSewing` and the stall detector can both end a
// pass with nobody pressing anything, so a button left reading `Stop` over a
// still garment would be a lie about what the next press does
// (`syncSewButton`, called from `updateHUD`).
const sewRunCtl = fSew.add({ w: toggleSewing }, 'w').name('Start');
fSew.add(params, 'sewSpeedCmPerSec', 0.25, 20, 0.25).name('sewing speed, cm/s')
  .onChange((v) => { if (sim) sim.opts.sewSpeedCmPerSec = v; });
fSew.add(params, 'maxTensionGf', 5, 1000, 5).name('thread strength, gram-force')
  .onChange((v) => { if (sim) sim.maxTensionGf = v; });
fSew.add(params, 'stitchSoftness', 1, 400, 1)
  .name('stitch slacker than cloth, x')
  .onChange((v) => { if (sim) sim.alphaStitch = sim.alphaStretch * v; });
fSew.add(params, 'weldTolCm', 0.05, 2, 0.05).name('count a seam closed within, cm');
fSew.add(params, 'forceSeamsShut').name('force open seams shut (the old way)');
fSew.add(params, 'stitchColour', ['tension', 'seam']).name('colour the stitches by');

/** Say what the next press does: start a pass, or stop the one that is running. */
let sewRunLabel = '';
function syncSewButton() {
  const label = assembling && assembling.phase === 'stitching' ? 'Stop' : 'Start';
  if (label === sewRunLabel) return;        // called once per HUD paint
  sewRunLabel = label;
  sewRunCtl.name(label);
}
actionsMenu.command({
  label: '3. weld what closed, and drop [X]', run: finishAssembly,
  hint: 'weld only the seams that actually closed, then let the garment fall',
});

const ioMenu = bar.menu({ id: 'io', label: 'import / export' });
ioMenu.command({
  label: 'import a pattern (JSON) and try it on [I]', run: importPatternFile,
  hint: 'read a pattern JSON file back in, sew it and lay it on the body',
});
ioMenu.command({
  label: 'export the pattern as SVG [P]', run: exportPattern,
  hint: 'the pieces flat at true scale, seam allowance and all: the file you print and cut',
});
ioMenu.command({
  label: 'export the pattern as JSON', run: exportPatternJSONFile,
  hint: 'the pattern as this program reads it -- pieces, seams and darts',
});
ioMenu.command({
  label: 'export the garment as OBJ [E]', run: exportOBJ,
  hint: 'the garment as it stands on screen, as a mesh',
});

// ------------------------------------------------- files

/**
 * Saving and loading, on its own menu: the dress form and the pattern are the
 * two things in here that are WORK -- measured with a tape, or edited piece by
 * piece -- and everything else can be regenerated from them.
 *
 * SAVING IS NOT EXPORTING, which is why the SVG, the OBJ and the pattern
 * import left this dialog on 2026-11-28 for the `import / export` menu: a
 * saved form is read back by this program, and an exported SVG is printed and
 * cut. todos/action-menus-spec.md section 2.
 */
const filesDialog = dialogGUI({
  id: 'files', label: 'files', title: 'save and load', width: 430,
});
const fFiles = filesDialog.gui;
fFiles.add(params, 'formName').name('name this dress form');
fFiles.add({ s: saveForm }, 's').name('save the dress form');
fFiles.add({ l: loadForm }, 'l').name('load a dress form');
fFiles.add({ s: savePattern }, 's').name('save the pattern (darts and all)');
fFiles.add({ l: loadPatternToTable }, 'l').name('load a pattern onto the table');

// ------------------------------------------------- the two drop tests
//
// Two pieces, two questions, two dialogs. The disc asks whether cloth stays
// ON a body; the accordion asks whether cloth has THICKNESS. The cloth
// settings they share -- fabric, friction, substeps, drag -- are in a dialog
// of their own, so changing the fabric changes it for both and there is only
// one place to look for it.
//
// Both pieces are ordinary pattern pieces, and each dialog can put its piece
// on the cutting table: a disc with a hole in it is a circular yoke, and a
// pleated strip is a pleated strip. Nothing about them is special to the
// test except that the test drops them.

const clothDialog = dialogGUI({
  id: 'cloth', label: 'cloth', title: 'cloth', width: 430,
  hint: 'the fabric itself: every test draws on these, so a change here changes all of them',
});
const fCloth = clothDialog.gui;
fCloth.add(params, 'fabric', Object.keys(FABRICS)).name('fabric')
  .onChange((v) => {
    const f = FABRICS[v];
    console.log(`${v}: ${f.gsm} gsm, bending length ${f.bendLengthCm} cm `
      + `(flexural rigidity ${rigidityOf(f.gsm, f.bendLengthCm).toFixed(0)} dyn cm), `
      + `friction mu ${f.friction}`);
  });
fCloth.add(params, 'friction', 0, 1, 0.05).name('friction mu');
fCloth.add(params, 'internalDamping', 0, 1, 0.05).name('internal damping (0 = fabric)');
fCloth.add(params, 'terminalCmPerSec', 0, 400, 10).name('air drag: terminal cm/s');
fCloth.add(params, 'substeps', 4, 24, 1).name('substeps / frame');
fCloth.add(params, 'selfCollision').name('self-collision');
// The short name is the one that fits: a lil-gui label wide enough to say
// "the body pokes through without it" pushes its own checkbox off the panel.
fCloth.add(params, 'edgeCollision').name('collide edge midpoints')
  .domElement.title = 'off: the body pokes through the cloth between vertices';
fCloth.add(params, 'slowMo', 0.1, 1, 0.1).name('slow motion');
fCloth.add(params, 'clothColour', ['stretch', 'panel', 'selection', 'contact', 'gap', 'plain'])
  .name('colour by').onChange(updateClothMesh);
fCloth.add({ p: () => { playing = !playing; } }, 'p').name('pause / resume [space]');
fCloth.add({ s: () => { if (sim) { sim.step(1 / 60); updateClothMesh(); updateHUD(); } } }, 's')
  .name('one frame');
fCloth.add({ x: clearDrop }, 'x').name('clear');

// The tests share a menubar entry rather than taking one each: the bar is
// flat, eleven sections are still waiting to move onto it, and fifteen
// entries in one row is the single-panel problem again one level up. The
// dialogs themselves are untouched -- same ids, same remembered positions,
// and both can still be open side by side.
//
// `tests`, not `drop test`: dropping cloth is one experiment among several
// and the name had already stopped covering what belongs here. The Cusick
// drape coefficient and the Peirce cantilever both want a place in this menu
// -- the standard tests that say whether a fabric behaves like linen or like
// cardboard -- and neither of them drops anything.
const dropMenu = bar.menu({ id: 'drop', label: 'tests' });

const dropDialog = dialogGUI({
  id: 'droptest', label: 'disc', title: 'the disc with a hole', width: 430,
  menu: dropMenu,
  hint: 'drop a flat annulus and watch it fall: the dynamic test',
});
const fDrop = dropDialog.gui;
fDrop.add(params, 'holeR', 3, 24, 0.5).name('hole radius cm');
fDrop.add(params, 'discR', 12, 60, 1).name('disc radius cm');
fDrop.add(params, 'discEdge', 1.2, 5, 0.1).name('triangle edge cm');
fDrop.add(params, 'dropCm', 0, 20, 1).name('release height cm');
fDrop.add({ d: startDrop }, 'd').name('drop it [D]');
fDrop.add({ t: () => putOnTable(discPattern(), `disc-${params.holeR}x${params.discR}`) }, 't')
  .name('cut it as a pattern piece instead');

const accDialog = dialogGUI({
  id: 'accordion', label: 'accordion', width: 430,
  title: 'the pleated strip',
  menu: dropMenu,
  hint: 'fold a strip, drop it, measure the heap: does the cloth have thickness?',
});
const fAcc = accDialog.gui;
fAcc.add(params, 'accWidthCm', 5, 60, 1).name('strip width cm');
fAcc.add(params, 'accLengthCm', 20, 200, 5).name('strip length cm');
fAcc.add(params, 'accPleatCm', 3, 30, 1).name('pleat (one layer) cm');
fAcc.add(params, 'accGapCm', 0.4, 6, 0.1).name('crease diameter cm (fold tightness)');
fAcc.add(params, 'accAngleDeg', 0, 80, 5).name('pleat opens at this angle, deg');
fAcc.add(params, 'accEdge', 1.0, 4, 0.1).name('triangle edge cm');
fAcc.add(params, 'accDropCm', 0, 40, 1).name('release height cm');
fAcc.add({ a: startAccordion }, 'a').name('fold it and drop it [A]');
fAcc.add({ t: () => putOnTable(accordionPattern(),
  `strip-${params.accWidthCm}x${params.accLengthCm}`) }, 't')
  .name('cut it as a pattern piece instead');

const cusickDialog = dialogGUI({
  id: 'cusick', label: 'drape (Cusick)', width: 430,
  title: 'the drape coefficient',
  menu: dropMenu,
  hint: 'BS 5058: a disc draped over a smaller one. 100 = a sheet of card, 0 = no stiffness at all',
});
const fCusick = cusickDialog.gui;
fCusick.add(params, 'cusickSpecimenR', 5, 30, 0.5).name('specimen radius cm (standard 15)');
fCusick.add(params, 'cusickSupportR', 3, 20, 0.5).name('support radius cm (standard 9)');
fCusick.add(params, 'cusickEdge', 0.6, 3, 0.1).name('triangle edge cm');
fCusick.add({ y: startCusick }, 'y').name('drape a specimen');
fCusick.add({ m: measureCusickNow }, 'm').name('measure it');
fCusick.add(params, 'cusickDC').name('drape coefficient %').listen().disable();
fCusick.add(params, 'cusickFolds').name('folds').listen().disable();
fCusick.add(params, 'cusickVerdict').name('against its class').listen().disable();

const bendDialog = dialogGUI({
  id: 'cantilever', label: 'cantilever (Peirce)', width: 430,
  title: 'bending length',
  menu: dropMenu,
  hint: 'ASTM D1388: clamp a strip, slide it out until the tip droops 41.5 deg. Half that length is the bending length a textile lab quotes',
});
const fBend = bendDialog.gui;
fBend.add(params, 'bendEdge', 0.2, 1.2, 0.05).name('triangle edge cm (0.6 is converged)');
fBend.add({ m: measureBendingNow }, 'm').name('measure the current fabric');
fBend.add(params, 'bendMeasuredCm').name('bending length cm').listen().disable();
fBend.add(params, 'bendVerdict').name('against asked / published').listen().disable();

// --------------------------------------- flare and gathers, on the patterns menu
//
// The flared skirt's arguments, out of the panel and behind the menu named for
// what they make (todos/patterns-menu-spec.md §2). The producer is
// `flaredSkirtPattern` in skirt.js, and the folder this replaces was that
// producer's argument list with four other sections' rows mixed into it: of
// thirteen, six were sector dimensions, two changed what came out of the
// draft, one was read by the laying out, one by nothing at all and three by
// the weld-and-drop or by their own button.
//
// WHICH ROWS MOVED is not "the draft arguments" -- it is *does the press read
// it*. The user, 2026-11-29: *"'cut the test darts' is part of the process,
// since if it's not checked, there are no test darts. So group them by
// section in the dialog. For those that you don't know what do with them,
// keep them in the right panel."* So the dart checkbox moves although it is
// not a dimension, `arrange this far out` moves although it is not a pattern
// parameter -- `startAssembly` reads it at the press -- and the four rows the
// press never reads stay in the panel, named in the spec's §6 rather than
// carried along.
const skirtDialog = dialogGUI({
  id: 'skirt', label: 'flare and gathers', title: 'flare and gathers',
  menu: patternsMenu, width: 430,
  hint: 'draft a flared or gathered circle skirt to the body\'s waist ring, and '
      + 'lay its pieces out: panels, hem, length and how much of the excess gathers',
});
const fSkirt = skirtDialog.gui;

const fSkirtDraft = fSkirt.addFolder('the pattern');
fSkirtDraft.add(params, 'skirtPanels', 2, 8, 1).name('panels (2, 4, 6, 8)');
fSkirtDraft.add(params, 'skirtHemCm', 80, 320, 5).name('hem circumference cm');
fSkirtDraft.add(params, 'skirtLengthCm', 20, 100, 1).name('length cm');
fSkirtDraft.add(params, 'skirtGather', 1, 3, 0.1).name('gather (1 = flat, 2 = dirndl)');
fSkirtDraft.add(params, 'skirtEaseCm', 0, 4, 0.5).name('waist ease cm');
fSkirtDraft.add(params, 'skirtEdge', 2, 5, 0.25).name('triangle edge cm');

// A deliberately lopsided fixture, because a symmetric garment hides
// left-right mistakes: a mirrored piece and a correct one look the same.
// app/js/skirtdarts.js says what it cuts and why. Both rows are read by
// `currentSkirtPattern`, which is the function the button below reaches, so
// they are arguments to this press.
const fSkirtDarts = fSkirt.addFolder('the test darts');
fSkirtDarts.add(params, 'skirtDarts').name('cut the test darts in [J, K]');
fSkirtDarts.add(params, 'dartScale', 0.5, 4, 0.25)
  .name('test dart size (1 = as drafted)');

// Not a draft argument, and it moves anyway: `layOut` reads it at the press
// (`startAssembly`). The other candidate home is the arranging window, and it
// is the wrong one -- that window opens AFTER `layOut` has run, so a standoff
// set there changes nothing until the next press.
const fSkirtLay = fSkirt.addFolder('laying out');
fSkirtLay.add(params, 'standoffCm', 2, 20, 1).name('arrange this far out, cm');

// THE BUTTON IS `startAssembly` ITSELF, not a copy of its steps: one path, not
// two (rule 9). The user, 2026-11-29: *"The validate button does the same as
// what J does, that's what I said"* -- and read literally that is exact, since
// `J` with nothing in hand drafts this skirt from these sliders and lays the
// pieces round the body.
//
// LAST, not first. The sew dialog puts its button at the top deliberately
// (sew-dialog-spec.md §1), because there the entry was an action before the
// window existed. This window is the opposite shape -- the values are set,
// then the press is made -- and a button above the values it reads would be
// the one control in the page you scroll past to reach its arguments.
//
// Named for the action and its key rather than `validate`, which tells a
// person nothing about what is about to happen to the screen. `1. lay the
// pieces out [J]` keeps its place on the `actions` menu: it lays out WHATEVER
// is in hand, and only falls back to drafting a skirt when nothing is.
fSkirt.add({ j: startAssembly }, 'j').name('lay the pieces out [J]');

// --------------------------------------- band and gores, on the patterns menu
//
// The second pattern producer, beside the flared skirt and on the same menu
// (todos/pattern-dialog-spec.md). The producer is `patternJSON`: a grid shell
// over the band of the body between `vLo` and `vHi`, offset by `ease`, cut
// into vertical strips and flattened.
//
// NOT labelled `pattern`. On a menu called `patterns` that says nothing; what
// distinguishes this entry from `flare and gathers` is which part of the
// figure it covers and how many strips it is cut into.
//
// `covers`, `ease`, `vLo` and `vHi` were in the `shell (step two)` folder,
// which went with the tile library (tile-library-todo.md item 4). They were
// never the shell's: `patternJSON` reads all four.
const patternDialog = dialogGUI({
  id: 'pattern', label: 'band and gores', title: 'band and gores',
  menu: patternsMenu, width: 430,
  hint: 'draft a pattern over a band of the body: which band, how far off the '
      + 'skin, and into how many gores it is cut',
});
const fPat = patternDialog.gui;

const fPatBand = fPat.addFolder('the band');
fPatBand.add(params, 'garment', ['bodice', 'skirt', 'dress', 'torso', 'full'])
  .name('covers').onChange(() => {
    // bands are named landmarks, not numbers: adding the legs moved every
    // numeric v, so nothing should hold a literal
    Object.assign(params, torso.band(params.garment));
    refreshGUI();
    if (loadedPattern) loadedPattern = null;
  });
fPatBand.add(params, 'vLo', 0, 1, 0.005).listen();
fPatBand.add(params, 'vHi', 0, 1, 0.005).listen();
fPatBand.add(params, 'ease', 0, 6, 0.1).name('ease (cm)');

const fPatMesh = fPat.addFolder('the mesh');
fPatMesh.add(params, 'gores', 4, 20, 1).name('gores (panels)');
fPatMesh.add(params, 'patternRows', 12, 60, 2).name('vertical resolution');

// THE TWO NUMBERS THE BUTTON BELOW READS, and they were in a folder of their
// own -- `try a pattern on`, named after an action on another menu since
// 2026-11-28 and named in action-menus-spec.md section 5 as code that no
// longer fits, *for whoever moves this folder to the bar*. A press was in one
// section of the panel and its arguments in another; `drapePattern` reads both
// of these.
const fPatTry = fPat.addFolder('trying it on');
fPatTry.add(params, 'gravity', 0, 0.03, 0.001).name('gravity');
fPatTry.add(params, 'drapeIters', 40, 400, 20).name('drape iterations');

// TWO BUTTONS, and the pair is the point: one shows the result and the other
// deliberately does not. `re-draft for this body` puts a pattern in hand and
// leaves the screen alone, which is what `T` wants pressed first if the pieces
// on the table are to be gores rather than the flared skirt; it is also the
// only way to clear a stale pattern, since `currentPattern`'s shortcut hands
// back what is in hand and only `covers` nulls it (the spec's section 5).
//
// `try the current pattern on` is `tryOnCurrent` itself -- one line,
// `drapePattern(currentPattern())` -- the same function the `actions` entry
// runs, which keeps its place there: that entry tries on WHATEVER is in hand,
// including an imported pattern, and only falls back to drafting a band.
fPat.add({ d: redraftForThisBody }, 'd').name('re-draft for this body');
fPat.add({ t: tryOnCurrent }, 't').name('try the current pattern on');

// --------------------------------------- what the flared skirt left behind
//
// Four rows the press above never reads, so by the user's criterion they stay
// in the panel -- and the folder is RENAMED rather than left claiming to be
// the flared skirt's section, which would be a fresh copy of
// action-menus-spec.md §5's defect: a folder named for a dialog on another
// menu. Each of the four is named as code that no longer fits in
// todos/patterns-menu-spec.md §6: `stitchSeconds` is read by nothing in the
// viewer at all, the two waistband rows belong to `[X]`, and the asymmetric
// darts button is a fourth route that produces a pattern.
const fLoose = gui.addFolder('loose ends -- waistband, sewing time, cutting out');
fLoose.add(params, 'pinWaist').name('waistband (off = it slides off)');
fLoose.add(params, 'waistPinReachCm', 2, 40, 1)
  .name('waistband reaches this far, cm');
fLoose.add(params, 'stitchSeconds', 0.5, 6, 0.5).name('seconds to sew the seams');
fLoose.add({ d: cutAsymmetricDarts }, 'd').name('cut asymmetric darts into it');
// From `pattern`, 2026-11-29: these two are read by NOTHING either producer
// does -- only by `export the pattern as SVG [P]`, through `nest`
// (panels.js) and patternsvg.js. So they are that command's arguments, and
// the dialog they want does not exist (todos/pattern-dialog-spec.md section 6).
fLoose.add(params, 'seamAllowanceCm', 0, 2.5, 0.1).name('seam allowance cm');
fLoose.add(params, 'fabricWidthCm', 90, 160, 5).name('fabric width cm');

// --------------------------------------- select and move the pieces

/**
 * The arranging window: choose the pieces, place them, and then W sews what
 * is selected. See docs/15-manual-sewing.md.
 *
 * It was `sewing by hand -- select, move, sew`, the tallest section of the
 * panel, and it is a DIALOG opened by the action that makes it useful. The
 * user, 2026-11-29: *"we want to move the select and move the selection
 * controls into a modal dialog that appears when running the 'lay the pieces
 * out. action"*. Every one of these rows is behind `canArrange()`, so they
 * did nothing at all until `1. lay the pieces out [J]` had put pieces on the
 * body -- and they stood on screen all day regardless. The folder's other
 * contents had already left: W and X for the actions menu on 2026-11-28, the
 * six sewing numbers for the sew dialog on 2026-11-29. This empties it, so
 * the section goes. todos/arrange-dialog-spec.md.
 *
 * `entry: false`: NOTHING on the bar opens this. `startAssembly` does, which
 * is the one path J and the menu entry share, and the pin below is what makes
 * that safe -- an unlisted window that could be closed would be a window a
 * person cannot get back.
 *
 * The buttons are generated from arrange.TRANSFORMS rather than written out,
 * so a new transform is one line in one place and cannot disagree with the
 * gesture that does the same thing.
 */
const arrangeDialog = dialogGUI({
  id: 'arrange', entry: false, width: 430,
  // Where it goes the first time, since nobody opened it: between the HUD on
  // the left and the panel on the right, at the top, because the cascade the
  // other dialogs use put a 467 px window at y=436 and ran it off the bottom
  // of the screen. A window that opens by itself has to land somewhere good.
  x: Math.max(12, Math.min(520, innerWidth - 430 - 24 - 450)), y: 46,
  title: 'select and move the pieces',
  hint: 'choose the pieces laid out on the body and place them, which is what '
      + 'W then sews',
});
const fArrange = arrangeDialog.gui;

// Two columns, not 25 rows: `.btn-grid` is in index.html, with the rest of the
// dialog CSS, because what it styles is lil-gui's own structure
// (todos/arrange-dialog-spec.md section 3).
const fSel = fArrange.addFolder('select');
fSel.domElement.classList.add('btn-grid');
fSel.add({ a: () => { if (assembling) setSelection(assembling.pattern.panels.map((_, i) => i)); } },
  'a').name('select all [A]');
fSel.add({ n: () => setSelection([]) }, 'n').name('select none');
fSel.add({ i: () => {
  if (!assembling) return;
  setSelection(assembling.pattern.panels
    .map((_, i) => i).filter((i) => !assembling.selected.has(i)));
} }, 'i').name('invert');
fSel.add({ s: () => {
  if (!assembling) return;
  // the pieces that are not sewn to anything yet: what is left to do
  const done = new Set();
  for (const st of assembling.laid.stitches) {
    if (assembling.sewn.has(seamKeyOf(st))) { done.add(st.pa); done.add(st.pb); }
  }
  setSelection(assembling.pattern.panels.map((_, i) => i).filter((i) => !done.has(i)));
} }, 's').name('still unsewn');

const fMove = fArrange.addFolder('move the selection');
fMove.domElement.classList.add('btn-grid');
// The two steps are sliders rather than buttons, so they take the whole row
// (the .btn-grid rule) -- and they are read by the arrow keys as well as by
// the twelve buttons below them.
fMove.add(params, 'stepCm', 0.1, 10, 0.1).name('step, cm');
fMove.add(params, 'stepDeg', 1, 45, 1).name('step, degrees');
// `label | − | + | label | − | +`, so two transforms to a row: the name is
// written ONCE, not once per button, and the buttons shrink to the sign they
// carry. The user, 2026-11-29: *"so two text labels per row, one "-" button,
// and one "+" button per label"*. Item 1's version labelled both buttons, which
// printed each of the six names twice and spent six rows doing it.
//
// The label is a plain div because lil-gui has no controller for text -- it has
// only controllers, whose label lives inside the widget. It is appended to the
// folder's own `.children` in creation order, so the three cells of a pair stay
// together, and `.btn-label` / `.nudge` in index.html are what make the row six
// columns wide. todos/arrange-dialog-todo.md item 7.
for (const t of arrange.TRANSFORMS) {
  const label = document.createElement('div');
  label.className = 'btn-label';
  label.textContent = t.label;
  // What it means is a TOOLTIP, not a parenthetical in the name: `spin`, not
  // `spin (in its own surface)`.
  if (t.hint) label.title = t.hint;
  fMove.$children.appendChild(label);
  const o = {
    minus: () => nudgeSelection(t.field, -1),
    plus: () => nudgeSelection(t.field, +1),
  };
  for (const [key, sign] of [['minus', '−'], ['plus', '+']]) {
    const c = fMove.add(o, key).name(sign);
    c.domElement.classList.add('nudge');
    c.domElement.title = t.hint ? `${t.label} ${sign} (${t.hint})` : `${t.label} ${sign}`;
  }
}
fMove.add({ f: () => selectionAction(arrange.flip) }, 'f').name('flip')
  .domElement.title = 'lay the piece face down';
fMove.add({ m: () => selectionAction(arrange.mirror) }, 'm')
  .name('mirror across the centre front');
fMove.add({ d: () => selectionAction(arrange.distribute) }, 'd')
  .name('distribute evenly around the body');
fMove.add({ w: () => selectionAction((P, sel) => arrange.setWrap(P, sel, true)) }, 'w')
  .name('roll onto the body');
fMove.add({ v: () => selectionAction((P, sel) => arrange.setWrap(P, sel, false)) }, 'v')
  .name('lay flat').domElement.title = 'on a tangent plane';
fMove.add({ e: () => selectionAction(arrange.reroll) }, 'e')
  .name('re-roll to hug the body here');
fMove.add({ r: () => selectionAction(arrange.reset) }, 'r').name('reset to the placement hints');

/**
 * Keep the window while there is something in it to do.
 *
 * `canArrange()` is the guard every control in it is already behind, so this
 * is not a second reading of the garment's state -- it is the same one. The
 * user asked for a window that cannot be closed while there are pieces that
 * can be moved or selected, and `X` (phase `falling`) and `clearDrop`
 * (`assembling` null) release it without knowing the window exists, because
 * both paint the HUD. todos/arrange-dialog-spec.md section 2.
 */
function syncArrangeDialog() { arrangeDialog.setPinned(canArrange()); }

const telemetrySessionId = startTelemetry({
  url: params.serverUrl, enabled: params.telemetry,
});

// ------------------------------------------------- the drape

/**
 * The drape runs HERE, in wasm (src/sewcloth), and the side-car is gone from
 * this path. Its contact is the oracle's: 0 % of the cloth's area inside the
 * body on the four-panel skirt, measured over the cloth surface by
 * clearance.js, which is what stock Blender scores on the same garment -- and
 * 1.5 s against its 90.7 s. docs/16-solvers.md section 3b has the three-way
 * table and says which backend is the reference for which question.
 *
 * Blender is still reachable, from the instruments and not from here:
 * `node tools/trace.mjs --sidecar`.
 */
const fDrape = gui.addFolder('the drape -- how the cloth falls');
fDrape.add(params, 'drapeSeconds', 1, 20, 1).name('seconds of drape to solve');
fDrape.add({ d: () => sendToWasm() }, 'd').name('re-drape what is on screen now');
fDrape.add(params, 'bodyInsetCm', 0, 0.2, 0.01)
  .name('draw the body inset by, cm (cloth half-thickness)')
  .onChange(buildBodyMesh);

/**
 * Say that a tool is in the menu but not built.
 *
 * The menu lists the planned tools on purpose. A tool nobody can find is a
 * tool nobody can ask for, and the alternative -- documenting them in
 * docs/14-editing.md and leaving the menu as it was -- is how this project
 * ends up describing capabilities that the thing a person presses does not
 * have (rule 9). So they are pressable, and pressing one says what it will do
 * and what it is waiting on, in the words patternedit.js keeps so that the
 * headless path and this dialog cannot drift apart.
 */
function sayPlanned(id) {
  const msg = plannedMessage(id);
  console.log(msg);
  alert(msg);
}

// `the cutting table -- edit the pieces` was a folder of thirteen rows here
// until 2026-11-29, standing in the panel whether there was a table or not.
// Its tools are the toolbar below, its tool settings the window that follows
// the tool, and its eight tool-less controls the toolbar's dropdown -- all
// three of them on screen only while there are pieces on the table
// (todos/cutting-table-dialog-spec.md). The folder is the fifth of the
// fifteen original sections to leave the panel.

// What each gesture means, so the toolbar's tooltips say it rather than
// naming a verb and leaving the drag to be guessed at.
const TOOL_GESTURE = {
  select: 'select -- drag to orbit',
  dart: 'dart -- drag from the apex outwards',
  spread: 'spread -- drag from the pivot outwards',
  turn: 'turn -- drag round the point you press',
  move: 'move -- drag the piece where you want it',
  mirror: 'mirror -- drag the line to reflect about',
  split: 'cut in two -- drag the line to cut along',
  join: 'join -- press one piece, release on another',
};
/**
 * Choose a tool. ONE path, whichever surface picked it.
 *
 * The toolbar's buttons are the only surface now, and this stays a function
 * rather than being folded into the button's handler because the thing it
 * does is not "light a button": it is to set `table.tool` beside `params.tool`
 * and say what a planned tool is waiting on. A second caller that did four of
 * those five things is rule 9's failure in miniature.
 */
function setTool(v) {
  params.tool = v;
  if (table) table.tool = v;
  if (isPlanned(v)) sayPlanned(v);
  refreshGUI();
  updateHUD();
}

/**
 * The allowance is a property of the pattern, not of the printer.
 *
 * It used to be an argument to `patternSVG` alone, so the sheet could be
 * printed with 2 cm at the hem and the pattern itself did not know it -- and
 * a pattern saved and reloaded came back with whatever the slider happened to
 * say. Now it is set on the pattern, recorded as an edit, and the SVG reads
 * it; the slider is how it gets there.
 */
function applyAllowance() {
  if (!table || !table.pattern) return;
  table.command('allowance', {
    seam: params.seamAllowanceCm,
    top: params.seamAllowanceCm,
    bottom: params.hemAllowanceCm,
  });
}

// ------------------------------------------------- the cutting table's toolbar
//
// A tool is picked constantly, is not a number, and is useless until there are
// pieces on the table -- so it is a button on a strip that appears with the
// table, not a row that stands in the panel all day
// (todos/cutting-table-dialog-spec.md sections 1 and 2). The user, 2026-11-29:
// *"the tools must appear in a toolbar"*, and *"Toolbars live under the menu
// bar"*.
const tableBar = bar.toolbar({ id: 'table' });

// Generated from the same two lists the dropdown reads, so a PLANNED tool
// still appears before it works -- the discipline docs/14-editing.md section 4
// records. The button carries the tool's NAME and `TOOL_GESTURE`'s sentence is
// its tooltip: `select`, not `select -- drag to orbit`, which is the habit
// todos/arrange-dialog-spec.md section 6 named and left for this pair.
const TOOL_LABEL = {
  select: 'select', dart: 'dart', spread: 'spread', turn: 'turn',
  move: 'move', mirror: 'mirror', split: 'cut in two', join: 'join',
};
/** The gesture, without the name the button already carries. */
function toolHint(id) {
  const g = TOOL_GESTURE[id];
  if (!g) return '';
  const i = g.indexOf(' -- ');
  return i < 0 ? g : g.slice(i + 4);
}
for (const id of IMPLEMENTED) {
  tableBar.tool({ id, label: TOOL_LABEL[id] || id, hint: toolHint(id), run: setTool });
}
for (const t of PLANNED) {
  if (t.kind !== 'gesture') continue;
  tableBar.tool({
    id: t.id, label: `${t.label} (not built)`, hint: toolHint(t.id), run: setTool,
  });
}

// The eight controls that belong to no tool: five commands and three numbers.
// A dropdown holds buttons -- `.menu-pop` is a list of `.menu-item`s -- so the
// three numbers cannot be entries, and they are not tool settings either:
// `applyAllowance`'s own comment says the allowance is a property of the
// PATTERN. They get a small dialog, listed in the same dropdown, which is what
// `Menu` already does for the bar (todos/cutting-table-dialog-spec.md §4).
const tableMenu = tableBar.menu({ id: 'table-cmds', label: 'the table' });
tableMenu.command({
  label: 'undo [U]', run: () => { if (table && table.undo()) updateHUD(); },
  hint: 'the pattern is snapshotted before every operation, fifty deep -- commands included',
});
tableMenu.command({
  label: 'look down at the table', run: () => { if (table) table.topDown(); },
  hint: 'snap the camera to an orthographic view straight down: true distances, no foreshortening',
});
tableMenu.command({
  label: 'clear the table', run: () => { if (table) { table.hide(); updateHUD(); } },
  hint: 'put the camera back and leave the cutting table',
});
// The edits that are not a gesture. Each one goes through `table.command`,
// which is the same machinery a drag goes through -- snapshot, operation,
// `check()`, report -- so an undo undoes these too.
tableMenu.command({
  label: 'true the darts',
  hint: "square each dart's legs so the two halves meet when it is folded shut",
  run: () => {
    if (!table) return;
    const r = table.command('true-darts');
    if (!r) return;
    console.log(`trued ${r.trued} of ${r.darts} darts: step `
      + `${r.stepBeforeCm.worst} -> ${r.stepAfterCm.worst} cm, turn `
      + `${r.turnBeforeDeg.worst} -> ${r.turnAfterDeg.worst} deg at the worst dart`);
    if (r.failed.length) console.warn('could not true:', r.failed.join('; '));
  },
});
tableMenu.command({
  label: 'replay these edits onto this body',
  hint: 'the fit test: the same edits, cut into a piece drafted for the body as it stands now',
  run: () => {
    if (!table) return;
    const onto = currentSkirtPattern({ fresh: true });
    const r = table.command('replay', { onto });
    if (!r) return;
    table.show(r.pattern, { origin: [55, 0, 0] });
    loadedPattern = r.pattern;
    console.log(`replayed ${r.applied} edits onto a freshly drafted skirt`
      + `${r.skipped.length ? `, ${r.skipped.length} skipped: ${r.skipped.join(' | ')}` : ''}`);
    updateHUD();
  },
});

// Listed in the dropdown, so it can be got back, so it CLOSES normally: the
// opposite of the tool dialog, which is pinned because nothing lists it
// (todos/cutting-table-dialog-spec.md §3 and §4).
const allowanceDialog = dialogGUI({
  id: 'table-allowance', label: 'allowance and grain', title: 'allowance and grain',
  menu: tableMenu, width: 430,
  hint: 'what the pattern carries into the SVG: the seam and hem allowances, '
      + 'and the grain line -- edits like any other, undone by U',
});
const fAllow = allowanceDialog.gui;
fAllow.add(params, 'seamAllowanceCm', 0.5, 3, 0.1).name('allowance: seams, cm')
  .onChange(() => applyAllowance());
fAllow.add(params, 'hemAllowanceCm', 0.5, 6, 0.1).name('allowance: hem, cm')
  .onChange(() => applyAllowance());
// Still `piece 1`, and still wired to `panelIndex: 0` -- 19-todo.md's
// "house error in miniature". Moving it does not widen it, and the label is
// what stops it being read as the pattern's grain
// (todos/cutting-table-dialog-spec.md §7).
fAllow.add(params, 'grainDeg', 0, 180, 1).name('grain on piece 1, degrees')
  .onChange((v) => { if (table) table.command('grain', { panelIndex: 0, degrees: v }); });

/**
 * The setting of the tool in hand, and nothing else.
 *
 * Four of the eight tools have one number or one choice, and four have none.
 * The user, 2026-11-29: *"the other settings must only appear when they are
 * relevant to the selected tools"* -- and, of the four with nothing: *"The
 * settings dialog must say the tool has no parameter."* So the window never
 * stands empty and never vanishes; it answers.
 *
 * Each entry is a function rather than a row, because the dialog's contents
 * are REBUILT on every change of tool -- `fillDialogGUI`, the same gesture the
 * measurement form uses on a unit change, which reassigns `dlg.gui` so
 * `refreshGUI` keeps reaching it.
 */
const TOOL_SETTING = {
  dart: (g) => g.add(params, 'intakeDeg', 2, 45, 1).name('dart intake, degrees')
    .onChange((v) => { if (table) table.intakeDeg = v; }),
  spread: (g) => g.add(params, 'spreadDeg', 2, 60, 1).name('spread, degrees')
    .onChange((v) => { if (table) table.spreadDeg = v; }),
  mirror: (g) => g.add(params, 'mirrorMode', {
    'cut 2, one reversed': 'copy',
    'open out on the fold': 'fold',
    'flip this piece over': 'flip',
  }).name('what mirror does').onChange((v) => { if (table) table.mirrorMode = v; }),
  join: (g) => g.add(params, 'joinToleranceCm', 0.05, 3, 0.05).name('join: refuse past, cm')
    .onChange((v) => { if (table) table.joinToleranceCm = v; }),
};

// Nothing on the bar lists this window, which is only safe because it is
// pinned for exactly as long as it exists: an unlisted window that can be
// closed is one a person cannot get back
// (todos/arrange-dialog-spec.md section 2, the same reading).
const toolDialog = dialogGUI({
  id: 'table-tool', entry: false, width: 430,
  // Where it goes the first time, since nobody opened it: under the toolbar,
  // left of the panel and clear of the HUD, rather than wherever the cascade
  // would have dropped the fourteenth dialog.
  x: Math.max(12, Math.min(520, innerWidth - 430 - 24 - 450)), y: 92,
  title: 'select', hint: 'what the tool in hand is set to',
});

/** Rebuild the window for the tool in hand. Called only when it changes. */
let toolShown = null;
function fillToolDialog() {
  if (params.tool === toolShown) return;        // called once per HUD paint
  toolShown = params.tool;
  const name = TOOL_LABEL[params.tool] || params.tool;
  toolDialog.setTitle(name);
  // `fillDialogGUI` destroys the lil-gui it replaces and NOTHING ELSE, so the
  // note below has to be taken out by hand: without this the window read
  // `select has no parameter` / `move has no parameter` / ... one line per
  // tool ever picked, which is what driving it four tools deep showed
  // (todos/cutting-table-dialog-todo.md item 3).
  for (const n of toolDialog.body.querySelectorAll('.dlg-note')) n.remove();
  const g = fillDialogGUI(toolDialog, 430);
  const make = TOOL_SETTING[params.tool];
  if (make) { make(g); return; }
  // lil-gui has no controller for text -- every label lives inside its own
  // widget -- so saying something is a div, the same way the arranging
  // window's +/- labels are (todos/arrange-dialog-spec.md section 3).
  const note = document.createElement('div');
  note.className = 'dlg-note';
  note.textContent = `${name} has no parameter`;
  toolDialog.body.appendChild(note);
}

/**
 * Show the cutting table's controls while there is a cutting table.
 *
 * `table && table.visible` is the predicate the HUD above already reads, and
 * it is false both ways out: `clear the table` hides the table, and so does
 * `startAssembly`, because lifting the pieces onto the body IS leaving the
 * table. Pushed from `updateHUD` beside `syncSewButton` and
 * `syncArrangeDialog`, so nothing that hides the table has to know this strip
 * exists. todos/cutting-table-dialog-spec.md section 1.
 */
function syncTableUI() {
  const on = !!(table && table.visible);
  tableBar.setVisible(on);
  if (on) {
    tableBar.select(params.tool);
    fillToolDialog();
    toolDialog.setPinned(true);
    if (!toolDialog.isOpen) toolDialog.open();
  } else if (toolDialog.isOpen) {
    // The pin comes off FIRST, or `close` refuses -- which is what pinning is.
    toolDialog.setPinned(false);
    toolDialog.close();
  }
  if (!on && allowanceDialog.isOpen) {
    // A window listed only in a dropdown that is no longer on screen is a
    // window with no way back, so it goes with the strip that lists it.
    allowanceDialog.close();
  }
}

const fView = gui.addFolder('view');
fView.add(params, 'colour', ['defect', 'strain', 'fit', 'plain']).name('colour by').onChange(buildTileMesh);
fView.add(params, 'showTiles').onChange((v) => {
  if (tileMesh) tileMesh.visible = v;
  if (clothMesh) clothMesh.visible = v;
});
fView.add(params, 'showSeams').onChange((v) => { if (seamLines) seamLines.visible = v; });

// ------------------------------------------------- the cutting table

/**
 * The 2D pattern editor, in the 3D scene: a table beside the body with the
 * pieces lying flat on it at true scale.
 *
 * Edit here, then press J to lift the pieces onto the body, arrange them by
 * hand, and W to sew. The table's pattern is the one that gets lifted, so
 * there is no import, export or round trip in between -- what you cut is what
 * gets sewn.
 */
let table = null;

function openTable() {
  // Whatever is in hand goes on the table, not just a skirt: a loaded file or
  // a drafted bodice is exactly what someone wants to put a dart in, and
  // `currentSkirtPattern` would have drafted a skirt over the top of it.
  const pattern = currentArrangePattern();
  if (!table) {
    table = new PatternTable({
      scene, camera, controls, dom: renderer.domElement,
      onPlanned: sayPlanned,
      // An edit that cannot be done where it was asked for leaves the pattern
      // alone; saying so only in the console would leave the person looking
      // at an unchanged table with no idea why.
      onRefused: (tool, err) => alert(`${tool}: ${err.message}`),
      onEdit: (pat, report) => {
        loadedPattern = pat;
        console.table(table.report());
        if (report && report.removedCm2 !== undefined) {
          console.log(`dart: ${report.removedCm2} cm2 taken out, legs `
            + `${report.legCm.join(' / ')} cm (${report.legMismatchCm} cm apart), `
            + `${report.pairs} pairs to sew`);
        } else if (report && report.addedCm2 !== undefined) {
          console.log(`let in ${report.addedCm2} cm2 of cloth on a ${report.legCm} cm cut`);
        }
        updateHUD();
      },
    });
  }
  table.intakeDeg = params.intakeDeg;
  table.spreadDeg = params.spreadDeg;
  table.tool = params.tool;
  table.mirrorMode = params.mirrorMode;
  table.joinToleranceCm = params.joinToleranceCm;
  table.show(pattern, { origin: [torso.yMax !== undefined ? 55 : 55, 0, 0] });
  table.topDown();
  loadedPattern = pattern;
  clearDrop();
  clearShell();
  console.log(`${pattern.panels.length} pieces on the table. `
    + 'Pick a tool, then drag from an apex outwards. U undoes. J lifts them onto the body.');
  updateHUD();
}

/**
 * The pattern to arrange by hand: whatever is in hand, whatever it is.
 *
 * The assembly used to call currentSkirtPattern() unconditionally, which threw
 * away any loaded pattern that was not a flared skirt and drafted a skirt in
 * its place -- so a bodice, or an imported file, could not be arranged by hand
 * at all. An arranged pattern only has to have seams annotated, which every
 * path through patternio gives it.
 */
function currentArrangePattern() {
  if (loadedPattern && loadedPattern.panels && loadedPattern.panels.length) {
    return loadedPattern;
  }
  return currentSkirtPattern();
}

/**
 * Cut the asymmetric dart fixture into a freshly drafted skirt.
 *
 * Freshly drafted on purpose: darts REMOVE cloth, so cutting them into
 * whatever is already on the table would stack a second set on top of the
 * first every time the button is pressed, and the pattern would quietly lose
 * area at every press. A skirt that has already been darted is replaced
 * rather than added to, and that is said out loud.
 */
function cutAsymmetricDarts() {
  const already = loadedPattern && loadedPattern.meta && loadedPattern.meta.darts
    && loadedPattern.meta.darts.length;
  const fresh = flaredSkirtPattern({
    panels: params.skirtPanels,
    waistCm: (() => {
      const waistV = torso.landmarkV('waist');
      return waistRing(torso, { waistV, ease: params.skirtEaseCm }).circumferenceCm;
    })(),
    hemCm: Math.max(params.skirtHemCm, 1),
    lengthCm: params.skirtLengthCm,
    gather: params.skirtGather,
    edge: params.skirtEdge,
    waistV: torso.landmarkV('waist'),
  });
  const cut = asymmetricDarts(fresh, { scale: params.dartScale });
  if (already) console.log('the darted skirt was redrafted, not darted twice.');
  console.table(cut.darts);
  if (cut.skipped.length) console.table(cut.skipped);
  console.log(`${cut.darts.length} darts, ${cut.removedCm2} cm2 taken out, `
    + `intakes ${cut.darts.map((d) => d.intakeDeg).join(', ')} deg. `
    + 'J lifts them onto the body; W sews the dart legs with the seams.');
  putOnTable(cut.pattern, `skirt-asym-darts-${params.skirtPanels}`);
}

/** The pattern the table and the assembly share. */
function currentSkirtPattern({ fresh = false } = {}) {
  // `fresh` is for replaying an edit list: the point of a replay is to cut the
  // same darts into a piece drafted for THIS body, and handing back the
  // pattern already in hand -- which is what the shortcut below does, and
  // rightly, everywhere else -- would replay the edits onto the pattern they
  // came from and prove nothing.
  if (!fresh && loadedPattern && loadedPattern.meta && loadedPattern.meta.test === 'flared-skirt') {
    return loadedPattern;
  }
  const waistV = torso.landmarkV('waist');
  const ring = waistRing(torso, { waistV, ease: params.skirtEaseCm });
  const pattern = flaredSkirtPattern({
    panels: params.skirtPanels,
    waistCm: ring.circumferenceCm,
    hemCm: Math.max(ring.circumferenceCm * params.skirtGather + 1, params.skirtHemCm),
    lengthCm: params.skirtLengthCm,
    gather: params.skirtGather,
    edge: params.skirtEdge,
    waistV,
  });
  // THE TEST DARTS ARE IN THE SKIRT J DRAFTS, not only in the one the cutting
  // table's button cuts. Reported twice from the screen: "when I do J I don't
  // see the test darts" -- and measured on a fresh page, J laid out 1,064
  // vertices and 1,872 triangles with **0 darts**, because the fixture was
  // reachable only by pressing a button in another folder first. A fixture
  // that has to be found is a fixture nobody tests with.
  if (!params.skirtDarts) return pattern;
  // DRAFTED WIDER BY WHAT THE DARTS TAKE OUT. A skirt drafted to the waist
  // already holds exactly the cloth the body needs, so darts cut into it
  // leave the waist short and they cannot close -- 16.6 cm short at 2x,
  // against 3.8 cm of give in a woven. The allowance is part of the draft.
  const draftAt = (waistCm) => flaredSkirtPattern({
    panels: params.skirtPanels,
    waistCm,
    hemCm: Math.max(ring.circumferenceCm * params.skirtGather + 1, params.skirtHemCm),
    lengthCm: params.skirtLengthCm,
    gather: params.skirtGather,
    edge: params.skirtEdge,
    waistV,
  });
  const cut = dartedSkirt(draftAt, {
    waistCm: ring.circumferenceCm, scale: params.dartScale,
  });
  console.log(`${cut.darts.length} test darts cut (${params.dartScale}x): `
    + `${cut.darts.map((d) => d.intakeDeg).join(', ')} deg, `
    + `${cut.removedCm2} cm2 taken out. Drafted ${cut.allowanceCm} cm wider at `
    + `the waist to pay for them, so it finishes at ${cut.finishedWaistCm} cm `
    + `against the body's ${ring.circumferenceCm.toFixed(1)} cm. `
    + 'Turn them off in patterns > "flare and gathers" for a plain skirt.');
  return cut.pattern;
}

// ------------------------------------------------- arranging, by hand

/**
 * Arranging the pieces by hand, before anything is sewn.
 *
 * Every motion is RIGID, so a moved piece is still exactly the piece that was
 * cut and the garment still starts unstrained however it is arranged. That is
 * the whole reason the pieces may be moved freely: nothing about the
 * arrangement is a claim about the cloth.
 *
 * What changed: a gesture no longer moves vertices. It edits the piece's
 * stored PLACEMENT (arrange.js) and the vertices are recomputed from the
 * pattern. So the buttons and the mouse are the same operation, a piece can be
 * reset or mirrored, and composing a hundred small moves cannot drift.
 *
 *   click        select a piece (shift-click to add, ctrl-click to remove)
 *   drag         slide the selection around the body, and up and down
 *   shift-drag   spin each piece in its own surface
 *   alt-drag     push the selection away from the body or pull it in
 */
const dragState = {
  verts: null, axis: null, a0: 0, y0: 0, mode: null, moved: false,
  collapseTo: null,
};
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

const setNDC = (ev) => {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
  ndc.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
};

/** Where the mouse ray meets a vertical cylinder of radius R about the axis. */
function rayOnCylinder(R, axis) {
  const o = raycaster.ray.origin, d = raycaster.ray.direction;
  const ox = o.x - axis[0], oz = o.z - axis[2];
  const a = d.x * d.x + d.z * d.z;
  if (a < 1e-9) return null;
  const b = 2 * (ox * d.x + oz * d.z);
  const c = ox * ox + oz * oz - R * R;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  const t = Math.min(...[(-b - sq) / (2 * a), (-b + sq) / (2 * a)].filter((x) => x > 0));
  if (!Number.isFinite(t)) return null;
  const p = [o.x + d.x * t, o.y + d.y * t, o.z + d.z * t];
  // the body's own convention: outward(a) = [-sin a, 0, cos a]
  return { angle: Math.atan2(-(p[0] - axis[0]), p[2] - axis[2]), y: p[1], point: p };
}

/** Can the pieces still be moved? Only before the garment is welded. */
const canArrange = () => !!assembling && assembling.phase !== 'falling';

/**
 * Recompute the selected pieces' vertices from their placements, and tell the
 * solver the cloth has been moved rather than having moved itself.
 *
 * Zeroing the velocities matters: a piece that was just picked up and put down
 * has no momentum, and leaving the old velocity in makes it lurch when the
 * simulation next steps.
 */
function reapplyPlacements(which = null) {
  if (!assembling) return;
  const { laid, pattern } = assembling;
  const ids = which || [...assembling.selected];
  arrange.applyPlacements(laid.asm, pattern, laid.placements, laid.axis, laid.offsets, ids);
  for (const pi of ids) {
    const base = laid.offsets[pi];
    for (let i = 0; i < pattern.panels[pi].pts.length; i++) {
      const v = sim.vel[base + i];
      v[0] = 0; v[1] = 0; v[2] = 0;
    }
  }
  // Moving a piece that has already been sewn pulls its seams open again, so
  // the threads on them are let out to where the cloth now is. Otherwise the
  // next press of W would meet a seam that is suddenly 20 cm open with a
  // thread tied for 0 cm, and snap it shut at the force limit.
  const moved = new Set(ids);
  const n = sim.retieStitches((st) => moved.has(st.pa) || moved.has(st.pb));
  if (n) assembling.retied = (assembling.retied || 0) + n;
  updateClothMesh();
  updateStitchLines();
  updateHUD();
}

/** The piece under the mouse, or null. */
function pieceUnderMouse(ev) {
  if (!clothMesh) return null;
  setNDC(ev);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObject(clothMesh, false)[0];
  if (!hit) return null;
  // the geometry is indexed as asm.tiles.flatMap(t => t.v), so face i is tile i
  return assembling.laid.panelOf[asm.tiles[hit.faceIndex].v[0]];
}

// ---- the transform buttons, which are the same operations as the gestures

/** One press of a button: move the selection by one step. */
function nudgeSelection(field, sign, mult = 1) {
  if (!canArrange() || !assembling.selected.size) return;
  const t = arrange.TRANSFORMS.find((x) => x.field === field);
  const step = (t.unit === 'cm' ? params.stepCm : params.stepDeg) * mult;
  arrange.nudge(assembling.laid.placements, assembling.selected, field, step * sign);
  reapplyPlacements();
}

function selectionAction(fn) {
  if (!canArrange() || !assembling.selected.size) return;
  fn(assembling.laid.placements, assembling.selected, assembling.laid.defaults);
  reapplyPlacements();
}

/**
 * What the selected pieces' placements are, in numbers: one column per piece,
 * the nine fields of `arrange.describe`.
 *
 * It had a button, `where are they? (numbers)` in the `select` folder, until
 * 2026-11-29. It was the **eleventh** console-only readout and the 2026-11-27
 * pass missed it, which is why `04-software.md` could say the page had none
 * left while this one was still there
 * (todos/console-readouts-spec.md section 2). The user: *"Remove the button,
 * but keep the feature so that you can use it when investigating things."*
 *
 * So it is reached as `__placements()` now, beside `__dbg` and `__sel`, and
 * it RETURNS the rows as well as logging them -- a `console.table` is what an
 * instrument driving this page has to monkey-patch to read, which is the
 * difference between a readout and a thing a script can measure.
 */
function logPlacement() {
  if (!assembling || !assembling.selected.size) return null;
  const rows = Object.fromEntries([...assembling.selected].map((i) =>
    [assembling.pattern.panels[i].name, arrange.describe(assembling.laid.placements[i])]));
  console.table(rows);
  return rows;
}

renderer.domElement.addEventListener('pointerdown', (ev) => {
  if (!canArrange() || !clothMesh) return;
  const pi = pieceUnderMouse(ev);
  if (pi === null || pi === undefined) return;

  // Selection, and the one subtle case: a plain click on a piece that is
  // ALREADY selected.
  //
  // It cannot narrow the selection there and then, because a plain drag is how
  // a whole selection is moved and collapsing to one piece on pointerdown
  // would make a multi-piece drag impossible. But it must not do nothing
  // either -- everything is selected after J, so "click the piece you want"
  // would have no effect at all, which is the first thing anyone tries.
  //
  // So it is decided on the way up: a click that moved nothing collapses to
  // the piece under it, a click that dragged moves the selection it had.
  const sel = new Set(assembling.selected);
  dragState.collapseTo = null;
  if (ev.ctrlKey || ev.metaKey) sel.delete(pi);
  else if (ev.shiftKey) { if (!sel.has(pi)) sel.add(pi); }
  else if (!sel.has(pi)) { sel.clear(); sel.add(pi); }
  else if (sel.size > 1) dragState.collapseTo = pi;
  if (sel.size !== assembling.selected.size
    || ![...sel].every((x) => assembling.selected.has(x))) setSelection(sel);

  const axis = assembling.laid.axis;
  const R = assembling.laid.placements[pi].radius;
  const at = rayOnCylinder(R, axis);
  if (!at) return;
  dragState.axis = axis;
  dragState.R = R;
  dragState.a0 = at.angle;
  dragState.y0 = at.y;
  dragState.moved = false;
  dragState.mode = ev.shiftKey ? 'spin' : (ev.altKey ? 'radius' : 'move');
  controls.enabled = false;
  renderer.domElement.setPointerCapture(ev.pointerId);
});

renderer.domElement.addEventListener('pointermove', (ev) => {
  if (!dragState.mode || !canArrange()) return;
  setNDC(ev);
  raycaster.setFromCamera(ndc, camera);
  const at = rayOnCylinder(dragState.R, dragState.axis);
  if (!at) return;
  let dA = at.angle - dragState.a0;
  while (dA > Math.PI) dA -= 2 * Math.PI;
  while (dA < -Math.PI) dA += 2 * Math.PI;
  const dY = at.y - dragState.y0;
  const P = assembling.laid.placements;
  const sel = assembling.selected;

  // Each gesture is one field of the placement. The mouse and the buttons are
  // now literally the same operation on the same numbers.
  if (dragState.mode === 'move') {
    for (const i of sel) { P[i].station += dA; P[i].y += dY; }
  } else if (dragState.mode === 'spin') {
    for (const i of sel) P[i].spin += dA;
  } else {
    // vertical mouse travel reads as in/out
    for (const i of sel) P[i].radius = Math.max(1, P[i].radius + dY);
  }
  dragState.a0 = at.angle;
  dragState.y0 = at.y;
  dragState.moved = true;
  reapplyPlacements();
});

const endDrag = (ev) => {
  if (!dragState.mode) return;
  // a click, not a drag: take the piece that was clicked
  if (!dragState.moved && dragState.collapseTo !== null) {
    setSelection([dragState.collapseTo]);
  }
  dragState.collapseTo = null;
  dragState.mode = null;
  controls.enabled = true;
  if (ev && ev.pointerId !== undefined && renderer.domElement.hasPointerCapture(ev.pointerId)) {
    renderer.domElement.releasePointerCapture(ev.pointerId);
  }
};
renderer.domElement.addEventListener('pointerup', endDrag);
renderer.domElement.addEventListener('pointercancel', endDrag);

// ---------------------------------------------------------------- keys

const COLOURS = ['defect', 'strain', 'fit', 'plain'];

/**
 * The keys that only mean something while the pieces are being arranged.
 *
 * They are handled first and separately rather than added to the global list,
 * because several of the letters the arranging needs are also global ones, and
 * silently stealing them would break the rest of the viewer. In this mode they
 * mean the arranging thing; outside it they mean what they always did.
 *
 * This used to name G and R as the conflict -- grow the shell and rebuild it.
 * Both keys were freed on 2026-11-28 when the tiled shell went
 * (todos/tile-library-spec.md), so they are no longer the example; the
 * separation still stands for the letters that remain taken.
 *
 * The arrow keys are the transform buttons under the fingers: a press is one
 * step, shift is five steps, alt is a fifth of one.
 */
function arrangeKey(ev) {
  if (!canArrange()) return false;
  const k = ev.key.toLowerCase();
  const all = () => assembling.pattern.panels.map((_, i) => i);
  const mult = ev.shiftKey ? 5 : (ev.altKey ? 0.2 : 1);
  switch (k) {
    case 'a': setSelection(all()); return true;
    case 'n': setSelection([]); return true;
    case 'x': finishAssembly(); return true;
    case 'm': selectionAction(arrange.mirror); return true;
    case 'f': selectionAction(arrange.flip); return true;
    case '0': selectionAction(arrange.reset); return true;
    case 'arrowleft': nudgeSelection('station', -1, mult); return true;
    case 'arrowright': nudgeSelection('station', +1, mult); return true;
    case 'arrowup': nudgeSelection(ev.shiftKey ? 'radius' : 'y', +1, ev.shiftKey ? 1 : mult); return true;
    case 'arrowdown': nudgeSelection(ev.shiftKey ? 'radius' : 'y', -1, ev.shiftKey ? 1 : mult); return true;
    case '[': nudgeSelection('spin', -1, mult); return true;
    case ']': nudgeSelection('spin', +1, mult); return true;
    case ';': nudgeSelection('tilt', -1, mult); return true;
    case "'": nudgeSelection('tilt', +1, mult); return true;
    default: return false;
  }
}

addEventListener('keydown', (ev) => {
  if (ev.target.tagName === 'INPUT') return;
  if (arrangeKey(ev)) { ev.preventDefault(); return; }
  const k = ev.key.toLowerCase();
  if (k === ' ') {
    ev.preventDefault();
    if (sim) playing = !playing; else doRelax(20);
  }
  else if (k === 'd') startDrop();
  else if (k === 'a' && !assembling) startAccordion();
  else if (k === 'k') startSkirt();
  else if (k === 'j') startAssembly();
  else if (k === 'w') toggleSewing();
  else if (k === 'u') { if (table && table.undo()) updateHUD(); }
  else if (k === 'e') exportOBJ();
  else if (k === 'p') exportPattern();
  else if (k === 'i') importPatternFile();
  else if (k === 't') openTable();
  else if (k === 'c') {
    params.colour = COLOURS[(COLOURS.indexOf(params.colour) + 1) % COLOURS.length];
    buildTileMesh(); refreshGUI();
  }
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------------------------------------------------------------- start

// Step one is the body, on its own. Nothing is drawn on it until asked.
Object.assign(params, torso.band(params.garment));
buildBodyMesh();
frameScene(true);
rebuildMeasurementGUI();
updateHUD();

/**
 * One frame of simulation: step, push the geometry at the GPU, and decide
 * whether the cloth has stopped moving.
 *
 * This is a function and not the body of the render loop because `__pump`
 * also has to run it. The pump was a second copy of the loop that stepped and
 * redrew but left OUT the healthy/settled test, so headless runs never
 * stopped, never reported, and -- once the drop tests got telemetry -- would
 * have logged nothing, while the same drop in a browser logged a settle. That
 * is rule 7 exactly: the two paths have to do the same thing, so there is now
 * only one of them.
 */
function stepFrame() {
  // THE DRAPE IS STEPPED EVEN THOUGH `playing` IS FALSE, and that is the
  // point: `playing` means "the local solver may run", and the local solver
  // must NOT run while the wasm drape owns the vertices -- two simulations
  // writing the same positions is what made the view snap backwards when the
  // side-car's answer used to land. The fall still has to be driven, so it is
  // driven here, ahead of that guard.
  //
  // Putting this line AFTER the guard is the bug that was reported as "X says
  // it is draping and nothing moves": `sendToWasm` sets `playing = false`, so
  // the function returned before it ever reached the drape.
  if (wasmDrape) { stepWasmDrape(); return; }
  if (!(playing && sim)) return;
  // A sewing pass: ramp the thread tension, then stop and report.
  //
  // The ramp is on the FORCE LIMIT now, not on the correction -- the same
  // thread pulled progressively harder, which is what drawing a seam closed
  // by hand is. And the end of a pass returns to arranging rather than
  // welding the whole garment, so the next pieces can be chosen: that is
  // what makes the assembly progressive.
  // Sewing is a constant-rate feed now (cloth.js `_feedStitches`), so there
  // is no ramp to drive here. It stops itself once every seam being sewn has
  // had its whole gap taken up and the cloth has caught up with the feed --
  // or the moment W is pressed again, whichever comes first.
  // THE WASM PASS OWNS THE VERTICES while it is running: stepping the local
  // solver as well would be two simulations writing the same positions, which
  // is the mistake the side-car taught (see sendToWasm's header).
  if (wasmSew && assembling && assembling.phase === 'stitching') {
    wasmSew.step((1 / 60) * params.slowMo);
    wasmSew.mirrorOnto(null);
    hudStatsStale = true;
    updateClothMesh();
    updateStitchLines();
    const gap = wasmSew.maxGapCm();
    if (!wasmSew.isSewing() && gap <= params.weldTolCm) {
      pauseSewing('sewn');
    } else if (wasmSew.stalled()) {
      // IT HAS STOPPED GETTING ANYWHERE. Not an error and not a crash: a dart
      // or a seam that the body has no room for cannot close, and the honest
      // thing is to stop where it got to and leave it on screen, open, so the
      // place it could not close can be SEEN rather than inferred from a
      // number. Feeding more thread at it would only make the pass longer.
      const p = wasmSew.progress();
      console.warn(`the sewing stopped improving at ${gap.toFixed(2)} cm `
        + `(stuck for ${p.stuckFrames} frames). What is still open is open `
        + 'because the cloth will not reach, not because the pass gave up '
        + 'early -- look at the garment, and at the seam table below.');
      pauseSewing('as close as it gets');
    } else if (!wasmSew.isSewing()) {
      // The feed is spent and a seam is still wider than the weld will close.
      pauseSewing('sewn (with seams still open)');
    }
    updateHUD();
    return;
  }
  // Waiting for the wasm module: the garment is held exactly where J left it
  // rather than being sewn by the solver that is about to be replaced.
  if (assembling && assembling.awaitingWasm) return;
  if (assembling && assembling.phase === 'stitching') {
    if (!sim.isSewing() && sim.rmsSpeed() < 1.0) pauseSewing('sewn');
    // A SEWING PASS THAT CANNOT FINISH HAS TO STOP ANYWAY.
    //
    // `isSewing()` stays true while any armed stitch still has feed left, and
    // a stitch whose gap has stopped shrinking keeps that feed forever: with
    // the asymmetric darts in, the worst gap parks at 1.72 cm and the feed
    // 0.56 cm short, measured from frame 100 to frame 600 without moving. W
    // then never stopped on its own and the page sewed at 2.3 fps
    // indefinitely (todos/19-todo.md). A seam that will not close is the
    // measurement -- the weld tolerance already leaves it open -- so the pass
    // ends and says so rather than feeding into a wall.
    //
    // Stall, not failure: the gap not improving by `stallEpsCm` over
    // `stallFrames` frames while the cloth is no longer moving quickly. The
    // underlying bug is in the sewing solver and is queued; this makes the
    // viewer honest in the meantime, and it belongs here rather than there
    // because the stop-and-report decision is the viewer's either way.
    else {
      const gap = sim.maxStitchGap();
      const st = assembling.stall || (assembling.stall = { best: Infinity, since: 0 });
      if (gap < st.best - 0.002) { st.best = gap; st.since = 0; } else st.since++;
      if (st.since > 120 && sim.rmsSpeed() < 2.0) {
        console.warn(`the sewing stalled: the widest gap stopped improving at `
          + `${gap.toFixed(2)} cm with ${sim.remainingFeedCm().toFixed(2)} cm `
          + 'of thread still to feed. Stopping where it got to.');
        pauseSewing('stalled');
      }
    }
  }
  sim.step((1 / 60) * params.slowMo);
  hudStatsStale = true;
  updateClothMesh();
  updateStitchLines();
  if (!sim.healthy()) {
    playing = false;
    logDropSettled('blew-up');
    hudSnapshot(true);
    console.error('the cloth solver blew up; try more substeps or a smaller triangle');
  } else if (sim.rmsSpeed() < 0.3 && sim.time > 0.5
    && !(assembling && assembling.phase === 'stitching')) {
    if (assembling && assembling.phase === 'falling' && !assembling.previewLogged) {
      assembling.previewLogged = true;
      tlog('preview-settled', phaseMetrics({}));
    }
    // A sewing pass is quasi-static by design -- the cloth creeps along at
    // the feed rate, which is well under this threshold -- so the
    // settled-and-stop test has to leave it alone or it would pause the
    // sewing on its first frame.
    playing = false;
    logDropSettled('settled');
    hudSnapshot(true);
    console.table(sim.report());
    updateHUD();
  }
}

(function loop() {
  requestAnimationFrame(loop);
  // The cloth is stepped here, in the render loop, because the point of the
  // test mode is to WATCH it fall. It stops itself once the cloth is still,
  // so a settled drape costs nothing.
  stepFrame();
  controls.update();
  renderer.render(scene, camera);
})();

// The wasm solver is wanted the moment someone presses W or X, and it takes
// about a second to fetch and instantiate. Asking for it now costs nothing --
// it is a promise, resolved once and kept -- and means the first pass does not
// stand still waiting for it.
sewclothModule().catch(() => { /* the fallbacks say so themselves */ });

// expose for console poking
Object.assign(globalThis, {
  THREE, scene, torso, params, relax, buildGridShell,
});
// Live, not a snapshot. `Object.assign` with a getter in the literal CALLS
// the getter and copies the value, so `globalThis.asm` used to be whatever
// asm was at module-evaluation time -- null -- for the whole session.
// defineProperty is the one that forwards.
for (const [name, get] of [['asm', () => asm], ['sim', () => sim],
  ['garment', () => garment]]) {
  Object.defineProperty(globalThis, name, { get, configurable: true });
}
// A one-line summary of the hand-assembly state, for headless checks of the
// viewer: what is selected, what is armed, and how far there is to go.
globalThis.__dbg = () => (assembling ? JSON.stringify({
  phase: assembling.phase,
  playing,
  simSeconds: +sim.time.toFixed(2),
  frames: sim.steps,
  selected: [...assembling.selected],
  armed: sim.stitches.filter((s) => s.active).length,
  feeding: sim.stitches.filter((s) => s.feeding).length,
  feedLeftCm: +sim.remainingFeedCm().toFixed(2),
  widestGapCm: +sim.maxStitchGap().toFixed(2),
}) : 'no assembly');
// A frame pump for headless checks: requestAnimationFrame does not fire in
// headless Chrome, so the render loop never runs there and the canvas stays
// blank. This drives the same work the loop does, so a screenshot taken after
// it shows what the viewer would show.
globalThis.__pump = (n = 1) => {
  for (let i = 0; i < n; i++) {
    stepFrame();
    controls.update();
    renderer.render(scene, camera);
  }
};
Object.assign(globalThis, { renderer, camera, controls, frameScene });
// Headless runs end by closing the tab, which is sooner than the 4 s
// telemetry flush: without this a scripted drop measured everything and
// posted none of it.
globalThis.__flushTelemetry = flushTelemetry;
/* Which solver drapes, from a script. The viewer has no control for this
 * yet; tools/viewshot.py and anything else driving the page needs a way to
 * ask for the wasm path without clicking through a menu that does not exist.
 * Returns the backend in force, so a caller can check rather than assume. */
globalThis.__sel = (ids) => setSelection(ids);
// Where the selected pieces are, as numbers: the measurement that lost its
// button on 2026-11-29 and kept its caller (`logPlacement`).
globalThis.__placements = logPlacement;

/**
 * What the cutting table itself is set to -- not what `params` says.
 *
 * The two are set in one statement by `setTool` and by each tool setting's
 * `onChange`, and that is exactly why the table's copy is worth a readout: a
 * control that moves `params` and not `table` looks right in the window and
 * does the old thing on the cloth. There is no other way to see it from
 * outside the module (todos/cutting-table-dialog-spec.md section 8).
 */
globalThis.__table = () => (table ? {
  visible: table.visible,
  tool: table.tool,
  intakeDeg: table.intakeDeg,
  spreadDeg: table.spreadDeg,
  mirrorMode: table.mirrorMode,
  joinToleranceCm: table.joinToleranceCm,
} : null);
// An instrument should ask the page what the form offers, not parse this
// file for it: the bounds are derived now, not literals (rule 9).
globalThis.__ranges = () => ({ measurements: MEASUREMENTS.map(([k]) => k),
  pairs: SHAPE_PAIRS.map(([k]) => k), ranges: RANGES });
