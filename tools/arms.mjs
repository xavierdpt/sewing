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
import { SDF } from '../app/js/sdf.js';

const pad = (s, n) => String(s).padStart(n);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]];

// The surface point the joint is derived from: same side, same height. The
// armscye walk starts from exactly this (u, v), so it is the surface's own
// notion of where the arm meets it.
const uOf = (side) => (side < 0 ? 0.25 : 0.75);

function roots(body, { withField = true } = {}) {
  // `intoBody` is measured TWICE, by two unrelated methods, because the first
  // one is not trustworthy near a surface and this file once published a
  // number that depended on it. `closestPoint` returns the nearest of a grid
  // of samples and that sample's tangent plane, which docs/11-cloth.md records
  // reporting points beside a shoulder as a centimetre inside the body; the
  // level set is exact and continuous. They agree on the magnitude that
  // mattered -- the old arm root was 1.23 and 1.25 cm outside the body in
  // Slouched, by the two methods -- and they disagree about the SIGN whenever
  // the point is on the surface, which is where the joint sits now. A sign
  // test on a quantity that is zero is not a test; the pair of numbers is.
  const f = withField ? SDF.fromSurface(body, { cell: 0.8, band: 4 }) : null;
  return body.shoulderJoints().map(({ side, p }) => {
    const u = uOf(side);
    const v = body.vOfY(p[1]);
    const s = body.point(u, v);
    return { side, joint: p, surface: s, apart: dist(p, s),
      intoBody: -body.closestPoint(p).signed,
      outByField: f && f.inBounds(p) ? f.at(p) : NaN };
  });
}

// --------------------------------------------------------------- by pose

console.log('Each pose, left side (the side `shoulderDrop` applies to).');
console.log('`apart` is joint centre to the shoulder-ring point at the same height');
console.log('and side. `inside` and `field` both say how far the joint is from the');
console.log('surface, by the nearest-sample test and by the level set -- positive');
console.log('INSIDE for `inside`, positive OUTSIDE for `field`. Read them together:');
console.log('where both are near zero the joint is on the skin and the signs mean');
console.log('nothing. A sign test on a quantity that is zero is not a test.\n');
console.log('pose                  rotation   joint x    y      z     apart  inside   field');
console.log('                         (deg)                (cm)        (cm)    (cm)    (cm)');
for (const name of Object.keys(POSES)) {
  const body = new Body();
  body.applyPose(name);
  // the TORSO's inside, not the limbs': a joint buried in its own arm capsule
  // would read as deep inside a body it is actually sitting on the skin of
  body.includeArms = false; body.includeLegs = false;
  const [L] = roots(body);
  console.log(`${name.padEnd(20)} ${pad(body.M.rotation ?? 0, 8)}`
    + ` ${pad(L.joint[0].toFixed(2), 9)} ${pad(L.joint[1].toFixed(2), 6)}`
    + ` ${pad(L.joint[2].toFixed(2), 6)} ${pad(L.apart.toFixed(2), 9)}`
    + ` ${pad(L.intoBody.toFixed(2), 7)} ${pad(L.outByField.toFixed(2), 7)}`);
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
    const [L] = roots(body, { withField: false });
    if (!base) base = L;
    console.log(`${pad(v, 10)} ${pad(dist(L.surface, base.surface).toFixed(2), 14)}`
      + ` ${pad(dist(L.joint, base.joint).toFixed(2), 13)}`
      + ` ${pad(L.apart.toFixed(2), 10)} ${pad((L.apart - base.apart).toFixed(2), 8)}`);
  }
}

// --------------------------------------- the shoulder girdle (T2, T5)
//
// Before 2026-11-29 the ring stack ignored every pose, so this table could
// only have been a column of identical numbers. `limit` is what the surface
// can actually take before the side of the body folds over itself.

console.log('\nThe shoulder girdle: shrug, and the share of an arm raise it carries.');
{
  const lim = new Body().shoulderLiftLimit();
  console.log(`  the lift is clamped to ${lim[0].toFixed(2)} .. ${lim[1].toFixed(2)} cm,`
    + ' measured from where the meridian folds');
  console.log('\nshrug (cm)   lift   shoulder y   seam   neck girth   back length');
  for (const r of [-5, -3, -1, 0, 1, 2, 3]) {
    const b = new Body({ shoulderRaise: r });
    const m = b.measure();
    console.log(`${pad(r.toFixed(1), 10)} ${pad(b.shoulderLift.toFixed(2), 6)}`
      + ` ${pad(m.shoulderHeight.toFixed(2), 12)} ${pad(m.shoulderLength.toFixed(2), 6)}`
      + ` ${pad(m.neckCircumference.toFixed(3), 12)} ${pad(m.backLength.toFixed(3), 13)}`
      + (b.warning && /shoulder raise/.test(b.warning) ? '   clamped' : ''));
  }
  console.log('\narm raise   lift   shoulder y   armscye');
  for (const a of [10, 30, 60, 90, 108]) {
    const b = new Body({ armRaise: a });
    const loop = b.armscye(-1);
    let per = 0;
    for (let i = 0; i < loop.length; i++) {
      const p = loop[i].p, q = loop[(i + 1) % loop.length].p;
      per += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    }
    console.log(`${pad(a, 9)} ${pad(b.shoulderLift.toFixed(2), 6)}`
      + ` ${pad(b.measure().shoulderHeight.toFixed(2), 12)} ${pad(per.toFixed(1), 9)}`);
  }
  console.log('\n  The neck girth and the back length do not move, by construction: the');
  console.log('  lift is zero at the neck ring and on the centre-back line, which is');
  console.log('  where those two are taken. The shoulder SEAM does move, and should.');
}

// ------------------------------------------------- the girth profile (T3, T4)
//
// The arm's own shape, which until 2026-11-29 it did not have: one capsule of
// constant radius cannot taper and has no elbow. These two tables are the
// tests for targets T3 and T4 in todos/arms-spec.md.

console.log('\nThe girth profile, shoulder to wrist (T3).');
console.log('station          from shoulder   girth');
console.log('                         (cm)     (cm)');
{
  const b = new Body();
  const segs = b.armSegments().filter((q) => q.side === -1);
  let run = 0;
  const rows = [['shoulder', 0, segs[0].rA]];
  for (const q of segs) {
    run += len3(sub3(q.b, q.a));
    rows.push([q.part === 'upperArm' ? 'elbow'
      : q.part === 'forearmUpper' ? 'forearm' : 'wrist', run, q.rB]);
  }
  for (const [name, at, r] of rows) {
    console.log(`${name.padEnd(16)} ${pad(at.toFixed(1), 11)} ${pad((2 * Math.PI * r).toFixed(1), 8)}`);
  }
  const g = rows.map(([, , r]) => 2 * Math.PI * r);
  console.log(`\n  rises to a maximum before the elbow, reading from the wrist: ${g[3] < g[2] ? 'yes' : 'NO'}`);
  console.log(`  dips at the elbow:                                            ${g[1] < g[0] && g[1] < g[2] ? 'yes' : 'NO'}`);
  console.log(`  smaller towards the hand:                                     ${g[3] < g[2] ? 'yes' : 'NO'}`);
}

// T4: bending the elbow lengthens the path over the OUTSIDE of it. On capsules
// that is exact geometry rather than a model -- the outer offset gains the arc
// the bend sweeps, r * theta -- so the table doubles as a check that the hinge
// is built right. Skin does more than this (+44 %, spec section 5.4); the
// envelope layer is what would add the rest.
console.log('\nThe path over the outside of the elbow (T4).');
console.log('elbowFlex   outer path   inner path   outer gain   r*theta');
console.log('    (deg)        (cm)         (cm)         (cm)      (cm)');
{
  let base = null;
  for (const flex of [0, 30, 60, 90, 135]) {
    const b = new Body({ elbowFlex: flex });
    const segs = b.armSegments().filter((q) => q.side === -1);
    // The bend happens in the plane of the two segment directions, so the
    // outward side has to be taken IN THAT PLANE -- and the path over a joint
    // follows the capsule's ARC, not the chord across it. The first version of
    // this did neither: it rebuilt the offset direction per segment from the
    // global +z and joined the pieces with a straight line, which made the
    // outer and inner paths come out exactly equal and the gain FALL beyond
    // 90 degrees. A number that looked like a measurement and was not.
    const upper = segs[0], rest = segs.slice(1);
    const d1 = upper.dir, d2 = rest[0].dir;
    const theta = Math.acos(Math.max(-1, Math.min(1, dot3(d1, d2))));
    let n = cross3(d1, d2);
    const bent = len3(n) > 1e-9;
    if (bent) n = mul3(n, 1 / len3(n));
    // perpendicular to `d` in the bend plane, pointing AWAY from the wedge the
    // bend closes: that is the extensor side, the outside of the elbow
    const outward = (d) => {
      if (!bent) return [0, 0, 0];
      const o = cross3(n, d);
      const k = dot3(o, d2) < 0 ? 1 : -1;      // away from where the forearm goes
      return mul3(o, k / len3(o));
    };
    const pathOn = (sign) => {
      let L = 0;
      for (const q of segs) {
        const o = mul3(outward(q.dir), sign);
        const pts = [];
        for (let k = 0; k <= 12; k++) {
          const t = k / 12;
          const c = add3(q.a, mul3(sub3(q.b, q.a), t));
          const r = q.rA + (q.rB - q.rA) * t;
          pts.push(add3(c, mul3(o, r)));
        }
        for (let i = 1; i < pts.length; i++) L += len3(sub3(pts[i], pts[i - 1]));
      }
      // the elbow itself: the surface turns through `theta` at the joint's
      // radius, and that arc is the whole of what bending adds
      return L + sign * upper.rB * theta;
    };
    const outer = pathOn(1), inner = pathOn(-1);
    if (base === null) base = outer;
    const rElbow = segs[0].rB;
    console.log(`${pad(flex, 9)} ${pad(outer.toFixed(2), 12)} ${pad(inner.toFixed(2), 12)}`
      + ` ${pad((outer - base).toFixed(2), 12)} ${pad((rElbow * flex * Math.PI / 180).toFixed(2), 9)}`);
  }
}

console.log('\nRead the last two tables down the "joint moved" column: a zero there with a');
console.log('non-zero "surface moved" is the arm root staying put while the shoulder it is');
console.log('rooted in goes somewhere else. "change" is what that costs in centimetres.');
