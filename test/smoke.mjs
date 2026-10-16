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
};

// three vertices in a row, centimetres
const start = new Float32Array([0, 0, 0, 10, 0, 0, 20, 0, 0]);
const inPtr = m._malloc(start.byteLength);
m.HEAPF32.set(start, inPtr >> 2);
const cloth = api.create(3, inPtr);
m._free(inPtr);

api.pin(cloth, 0, 1); // vertex 0 is the waistband

// FREE FALL MEANS NO DRAG. The default damping is 0.999 per substep, which
// over 60 substeps costs 6 % of the velocity -- about 2 cm after one second.
// That is small enough to hide inside a tolerance set for the integrator's
// own bias, and it did: the one-second check passed while the two-second one
// failed by 62 cm. A test whose tolerance covers an effect it did not intend
// to measure is not testing what its name says.
api.fabric(cloth, 1.0, 15.0, 1.0);

// what it admits to being able to do
const capPtr = m._malloc(5 * 4);
api.caps(capPtr);
const caps = new Int32Array(m.HEAP32.buffer, capPtr, 5);
console.log(`capabilities  gravity=${caps[0]} springs=${caps[1]} implicit=${caps[2]} ` +
            `collision=${caps[3]} self=${caps[4]}`);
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
console.log(bad ? 'FAILED' : 'wasm module behaves as the header promises');
process.exit(bad ? 1 : 0);
