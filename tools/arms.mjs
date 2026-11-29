// Where the arm root sits, and whether it follows the shoulder it hangs off.
//
//   node tools/arms.mjs
//
// `shoulderJoints()` places the joint from `backWidth` and the shoulder ring's
// height. `point()` then moves that ring -- `rotation` twists the whole upper
// torso, `lateralShift` slides it sideways -- and the joint reads neither. So
// the arm root should drift away from the surface it is supposed to be rooted
// in, and the pose "Reach across" sets `rotation: 9`, which makes this a pose
// the viewer offers rather than a hypothetical.
//
// That was read off the source in todos/arms-spec.md section 1.4 and NOT
// measured, which under rule 1 leaves it a guess. This is the measurement.
import { Body, POSES } from '../app/js/body.js';

const pad = (s, n) => String(s).padStart(n);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// The surface point the joint is derived from: same side, same height. The
// armscye walk starts from exactly this (u, v), so it is the surface's own
// notion of where the arm meets it.
const uOf = (side) => (side < 0 ? 0.25 : 0.75);

function roots(body) {
  return body.shoulderJoints().map(({ side, p }) => {
    const u = uOf(side);
    const v = body.vOfY(p[1]);
    const s = body.point(u, v);
    const c = body.closestPoint(p);
    return { side, joint: p, surface: s, apart: dist(p, s), intoBody: -c.signed };
  });
}

// --------------------------------------------------------------- by pose

console.log('Each pose, left side (the side `shoulderDrop` applies to).');
console.log('`apart` is joint centre to the shoulder-ring point at the same height');
console.log('and side; `inside` is how far the joint sits under the nearest surface.\n');
console.log('pose                  rotation   joint x    y      z     apart  inside');
console.log('                         (deg)                (cm)        (cm)    (cm)');
for (const name of Object.keys(POSES)) {
  const body = new Body();
  body.applyPose(name);
  const [L] = roots(body);
  console.log(`${name.padEnd(20)} ${pad(body.M.rotation ?? 0, 8)}`
    + ` ${pad(L.joint[0].toFixed(2), 9)} ${pad(L.joint[1].toFixed(2), 6)}`
    + ` ${pad(L.joint[2].toFixed(2), 6)} ${pad(L.apart.toFixed(2), 9)}`
    + ` ${pad(L.intoBody.toFixed(2), 7)}`);
}

// ------------------------------------------- the two fields the joint ignores
//
// A sweep, because one pose cannot separate "the joint is offset by design"
// from "the joint has come unstuck": what matters is whether `apart` MOVES
// when the surface does. The baseline at zero is the designed offset.

// `shoulderDrop` is in this list for a different reason from the other two: it
// is the one field applied in BOTH places, to the surface in `point()` and to
// the joint in `shoulderJoints()`. So it is where a fix that takes the joint
// from the surface could double-count the drop, and the column that would say
// so is "joint moved" running at twice "surface moved".
for (const field of ['rotation', 'lateralShift', 'shoulderDrop']) {
  const steps = field === 'rotation' ? [0, 5, 10, 15, 20] : [0, 2, 4, 6, 8];
  console.log(`\n${field}: how far each one travels from its value at 0.`);
  console.log(`${field.padEnd(14)} surface moved   joint moved    apart   change`);
  console.log('                       (cm)          (cm)       (cm)     (cm)');
  let base = null;
  for (const v of steps) {
    const body = new Body({ [field]: v });
    const [L] = roots(body);
    if (!base) base = L;
    console.log(`${pad(v, 10)} ${pad(dist(L.surface, base.surface).toFixed(2), 14)}`
      + ` ${pad(dist(L.joint, base.joint).toFixed(2), 13)}`
      + ` ${pad(L.apart.toFixed(2), 10)} ${pad((L.apart - base.apart).toFixed(2), 8)}`);
  }
}

console.log('\nRead the last two tables down the "joint moved" column: a zero there with a');
console.log('non-zero "surface moved" is the arm root staying put while the shoulder it is');
console.log('rooted in goes somewhere else. "change" is what that costs in centimetres.');
