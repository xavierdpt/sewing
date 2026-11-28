// How much wearing ease does a triangulated shell actually need?
//
// Not a comfort question: a flat triangle spanning a curved region sags about
// h^2/(8R) below the surface, so unless the ease exceeds that sag the faces cut
// into the body however well the corners fit.   node tools/ease_sweep.mjs
//
// That is a property of any flat triangle, so the question outlived the
// standard-triangle library it was first written against (removed 2026-11-28,
// todos/tile-library-spec.md). What changed is only how the shell is built:
// `buildGridShell` and `relax`, with no snapping and no settle loop.
import { Body } from '../app/js/body.js';
import { buildGridShell } from '../app/js/lattice.js';
import { relax, faceClearanceReport, clearanceReport } from '../app/js/relax.js';

const torso = new Body();
const body_band = torso.band('bodice');
const U = 2;

console.log(' ease  tris   facesCuttingIn  deepest  minGap  meanGap  strain%');
for (const ease of [0.4, 0.8, 1.2, 1.6, 2.0, 2.5, 3.0]) {
  const sh = buildGridShell(torso, { u: U, ...body_band, ease });
  const { stats: s } = relax(sh, torso, {
    iters: 40, ease, attract: 0.4, tangentDrift: 1, edgePasses: 4,
  });
  // against the REAL body, not the ease surface: the ease surface is what the
  // shell was aimed at, and asking whether it reached its own target says
  // nothing about whether the cloth is inside the person.
  const fc = faceClearanceReport(sh, torso, 0);
  const cl = clearanceReport(sh, torso);
  console.log(`${ease.toFixed(1).padStart(5)} ${String(s.tiles).padStart(5)}`
    + ` ${String(fc.tilesCuttingIn).padStart(15)} ${fc.deepestFaceCm.toFixed(2).padStart(8)}`
    + ` ${cl.minGapCm.toFixed(2).padStart(7)} ${cl.meanGapCm.toFixed(2).padStart(8)}`
    + ` ${(s.rmsStrain * 100).toFixed(1).padStart(8)}`);
}
