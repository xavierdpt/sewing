// Top-down test: does the thing three.js will actually do work?
//
// Create a cloth, pin a vertex, step a second, read positions back through a
// Float32Array view over the module's own memory -- no copying per frame,
// which is the only reason to put a solver in wasm rather than write it in JS.
// The CommonJS build: see build.sh for why the ESM one is browser-only
// under this emscripten version.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const Module = require('../build/sewcloth.cjs');

// Hand it the bytes rather than let it find them. Node 18 defines a global
// `fetch`, so this emscripten version takes its browser path and passes a
// filesystem path to fetch(), which fails. Supplying wasmBinary sidesteps
// the question of how the module locates its own payload.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
const here = dirname(fileURLToPath(import.meta.url));
const wasmBinary = readFileSync(join(here, '..', 'build', 'sewcloth.wasm'));

const m = await Module({ wasmBinary });

const api = {
  create: m.cwrap('sc_create', 'number', ['number', 'number']),
  destroy: m.cwrap('sc_destroy', null, ['number']),
  pin: m.cwrap('sc_set_pinned', null, ['number', 'number', 'number']),
  step: m.cwrap('sc_step', null, ['number', 'number', 'number']),
  positions: m.cwrap('sc_positions', 'number', ['number']),
  count: m.cwrap('sc_vertex_count', 'number', ['number']),
  caps: m.cwrap('sc_capabilities', null, ['number']),
  fabric: m.cwrap('sc_set_fabric', null, ['number', 'number', 'number', 'number']),
  springs: m.cwrap('sc_set_springs', 'number', ['number', 'number', 'number']),
  maxStep: m.cwrap('sc_max_stable_step', 'number', ['number']),
  implicit: m.cwrap('sc_set_implicit', null, ['number', 'number']),
  cgIters: m.cwrap('sc_cg_iterations', 'number', ['number']),
  gravity: m.cwrap('sc_set_gravity', null, ['number', 'number', 'number', 'number']),
};

// three vertices in a row, centimetres
const start = new Float32Array([0, 0, 0, 10, 0, 0, 20, 0, 0]);
const inPtr = m._malloc(start.byteLength);
m.HEAPF32.set(start, inPtr >> 2);
const cloth = api.create(3, inPtr);
m._free(inPtr);

api.pin(cloth, 0, 1); // vertex 0 is the waistband
// This file falls along -z and checks z. The library's default down is -y,
// where this project's bodies stand, so the axis is asked for explicitly
// rather than assumed -- the assumption is what let a drape pull a skirt
// along the body's back for weeks.
api.gravity(cloth, 0, 0, -981);

// FREE FALL MEANS NO DRAG. The default damping is 0.999 per substep, which
// over 60 substeps costs 6 % of the velocity -- about 2 cm after one second.
// That is small enough to hide inside a tolerance set for the integrator's
// own bias, and it did: the one-second check passed while the two-second one
// failed by 62 cm. A test whose tolerance covers an effect it did not intend
// to measure is not testing what its name says.
api.fabric(cloth, 1.0, 15.0, 1.0);

// what it admits to being able to do
const capPtr = m._malloc(8 * 4);
api.caps(capPtr);
const caps = new Int32Array(m.HEAP32.buffer, capPtr, 8);
console.log(`capabilities  gravity=${caps[0]} springs=${caps[1]} implicit=${caps[2]} ` +
            `collision=${caps[3]} self=${caps[4]} ` +
            `bending=${caps[5]} stitches=${caps[6]} strain=${caps[7]}`
            + '  <- all three landed 2026-10-17; W is not wired to them yet');
// The capability has to match the library, not the wiring: bending landed
// 2026-10-17 (test_hinge.c holds it to its gradient), stitches have not. The
// day sc_set_stitches exists, this line is what says so out loud.
if (caps[5] !== 1) throw new Error('bending is implemented but reports 0');
if (caps[6] !== 1) throw new Error('the stitch feed is implemented but reports 0');
if (caps[7] !== 1) throw new Error('the strain limit is implemented but reports 0');
// Both halves are in the library now. What is NOT done is step 5 -- W still
// sews through cloth.js -- and no capability flag can say that, because it is
// a fact about the viewer, not about this module. docs/19-todo.md item 1.
m._free(capPtr);

api.step(cloth, 1.0, 60);

// the zero-copy read: one pointer, a view, no allocation per frame
const ptr = api.positions(cloth);
const n = api.count(cloth);
const pos = new Float32Array(m.HEAPF32.buffer, ptr, n * 3);

const g = -981.0, dt = 1.0 / 60.0;
const exact = 0.5 * g * 1.0;
const bias = Math.abs(0.5 * g * dt * 1.0); // semi-implicit Euler's known overshoot

let bad = 0;
const check = (what, got, want, tol) => {
  const ok = Math.abs(got - want) <= tol;
  if (!ok) bad++;
  console.log(`  ${what.padEnd(34)} ${got.toFixed(3).padStart(11)}  want ` +
              `${want.toFixed(3).padStart(10)}  ${ok ? 'ok' : 'FAIL'}`);
};

check('pinned vertex z', pos[2], 0, 0);
check('free vertex 1 z after 1 s', pos[5], exact, bias * 1.02);
check('free vertex 2 z after 1 s', pos[8], exact, bias * 1.02);
check('pinned vertex x unmoved', pos[0], 0, 0);
check('free vertex 1 x unmoved', pos[3], 10, 0);

// the view must still be live after another step -- that is what "zero-copy"
// means in practice, and it is the thing that breaks if memory grows
api.step(cloth, 1.0, 60);
api.positions(cloth);
check('same view sees the second second', pos[5], 0.5 * g * 4.0,
      Math.abs(0.5 * g * dt * 2.0) * 1.02);

api.destroy(cloth);

// ---------------------------------------------------------------------------
// Springs, through the same public API, against the same closed form the
// native test uses: a mass hanging from a spring settles at an extension of
// exactly m*g/k, whatever the damping or the step size. Testing it here and
// not only in C proves the wiring -- sc_set_springs, the fabric parameters
// and the force path all cross the wasm boundary intact.
const L = 10.0;
const hang = new Float32Array([0, 0, 0, 0, 0, -L]);
const hp = m._malloc(hang.byteLength);
m.HEAPF32.set(hang, hp >> 2);
const chain = api.create(2, hp);
api.gravity(chain, 0, 0, -981);   // this one hangs along -z too
m._free(hp);

const pairs = new Int32Array([0, 1]);
const pp = m._malloc(pairs.byteLength);
m.HEAP32.set(pairs, pp >> 2);
api.springs(chain, 1, pp);   // rest length taken from the geometry as given
m._free(pp);

const mass = 1.0, k = 2000.0;
api.fabric(chain, mass, k, 0.99);
api.pin(chain, 0, 1);

// Substeps chosen from the fabric, not from habit: the module publishes the
// explicit integrator's stability limit, so ask it.
const hmax = api.maxStep(chain);
const subs = Math.max(1, Math.ceil((1 / 60) / (hmax * 0.25)));
console.log(`\nspring: stability limit ${hmax.toExponential(2)} s -> ${subs} substeps per frame`);
for (let f = 0; f < 240; f++) api.step(chain, 1 / 60, subs);

const cp = api.positions(chain);
const cpos = new Float32Array(m.HEAPF32.buffer, cp, 6);
check('hanging extension = mg/k', -cpos[5] - L, (mass * 981.0) / k, 1e-3);
check('hanging vertex has not drifted in x', cpos[3], 0, 1e-6);
api.destroy(chain);

// ---------------------------------------------------------------------------
// Backward Euler through wasm, at a stiffness explicit stepping cannot take:
// h_max there is 2e-3 s, so one 1/60 s step is eight times past the limit.
const stiff = api.create(2, (() => {
  const p = new Float32Array([0, 0, 0, 0, 0, -L]);
  const q = m._malloc(p.byteLength); m.HEAPF32.set(p, q >> 2); return q;
})());
api.gravity(stiff, 0, 0, -981);   // and this one
const sp = m._malloc(8);
m.HEAP32.set(new Int32Array([0, 1]), sp >> 2);
api.springs(stiff, 1, sp);
m._free(sp);
api.fabric(stiff, 1.0, 1e6, 0.99);
api.pin(stiff, 0, 1);
api.implicit(stiff, 1);
for (let f = 0; f < 400; f++) api.step(stiff, 1 / 60, 1);
const sptr = api.positions(stiff);
const spos = new Float32Array(m.HEAPF32.buffer, sptr, 6);
console.log(`\nimplicit at k=1e6, one substep: ${api.cgIters(stiff)} CG iterations`);
check('stiff extension = mg/k', -spos[5] - L, 981.0 / 1e6, 1e-4);
check('stiff solve stayed finite', Number.isFinite(spos[5]) ? 1 : 0, 1, 0);
api.destroy(stiff);

console.log(bad ? 'FAILED' : 'wasm module behaves as the header promises');
process.exit(bad ? 1 : 0);
