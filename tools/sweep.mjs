// Cell-size sweep: how fit quality, seam length and induced strain trade off
// against the grid's cell size.   node tools/sweep.mjs
//
// It used to sweep the standard-triangle library's module `u` and print the
// quantisation error each size left behind. The library went on 2026-11-28
// (todos/tile-library-spec.md), and with it `quantize` and the settle loop, so
// there is no quantisation residual to report. What is left is the question
// that survives it: a finer grid follows the body more closely and costs seam
// length for it. `u` now sizes the cells -- about 4u wide by 3u tall -- and the
// strain column is what FITTING the grid to the body costs, not what snapping
// it to a catalogue cost.
import { Body } from '../app/js/body.js';
import { buildGridShell } from '../app/js/lattice.js';
import { relax, faceClearanceReport } from '../app/js/relax.js';

const torso = new Body();
const body_band = torso.band('bodice');
const EASE = 0.8;

// `facesIn` is the FACE measure, not the corner one: a flat triangle spanning
// a curve sags below it, so a grid whose corners all clear the body can still
// have its faces buried in the bust. CLAUDE.md rule 2.
console.log('  u(cm)  tris   seam(m)  strain%  fit(cm)  facesIn  deepest  meanDefect  area(m2)');
for (const u of [1.0, 1.5, 2.0, 2.5, 3.0, 4.0]) {
  const sh = buildGridShell(torso, { u, ...body_band, ease: EASE });
  const { stats: s } = relax(sh, torso, {
    iters: 40, ease: EASE, attract: 0.4, tangentDrift: 1, edgePasses: 4,
  });
  const fc = faceClearanceReport(sh, torso, 0);
  console.log(`  ${u.toFixed(1).padStart(5)}  ${String(s.tiles).padStart(5)}`
    + `  ${(s.seamLengthCm / 100).toFixed(1).padStart(7)}`
    + `  ${(s.rmsStrain * 100).toFixed(2).padStart(7)}`
    + `  ${s.rmsFitCm.toFixed(3).padStart(7)}`
    + `  ${String(fc.tilesCuttingIn).padStart(7)}`
    + `  ${fc.deepestFaceCm.toFixed(2).padStart(7)}`
    + `  ${s.meanAbsDefectDeg.toFixed(1).padStart(10)}`
    + `  ${(s.areaCm2 / 10000).toFixed(3).padStart(8)}`);
}
