// The body, from tape measurements.
//
// This comes first, and it stands alone: no gores, no pattern, no cloth. Get the
// body right and everything downstream is just geometry.
//
// It used to say "step one", against a step two that was the tiled shell. That
// numbering went with the shell (tile-library-todo.md item 5); what follows the
// body now is drafting a pattern, not building a shell on it.
//
// The parameter set is the one a made-to-measure pattern service actually asks
// for, because those are the measurements a person can take with a tape and a
// mirror. Notably it does NOT ask for bust projection, which is almost
// impossible to measure on yourself; it asks instead for two lengths taken from
// the centre back neck point, and infers prominence from the difference. That is
// the classic patternmaking trick and it is why this parametrisation is better
// than the one it replaces.
//
// Units are centimetres internally, y = 0 at the natural waist, +z forward,
// +x to the wearer's left.

import {
  sub, add, mul, dot, cross, norm, len, dist, monotone, clamp, smoothstep,
} from './geom.js';

export const INCH = 2.54;

// ---------------------------------------------------------------- the schema

/** Belly protuberance A (flat) to F (very protruding), in cm of bulge. */
export const BELLY = { A: 0.0, B: 1.1, C: 2.2, D: 3.4, E: 4.7, F: 6.2 };

/** Buttocks shape, in cm of bulge at the seat (negative = flatter than average). */
export const BUTTOCKS = {
  'Very Flat': -2.6, Flat: -1.3, Average: 0.0, Curvy: 1.9, 'Very Curvy': 3.8,
};

/**
 * Posture, as a set of sagittal-plane displacements. Each entry gives
 * [upper-back roundness, lumbar hollow, chest lift, forward lean of the top],
 * all in cm; lumbar hollow is a scoop in the back at waist level.
 */
export const POSTURE = {
  'Straight Back':    { roundBack: 0.0, lumbar: 0.4, chestLift: 0.0, lean:  0.0 },
  'Military Posture': { roundBack: -0.6, lumbar: 1.6, chestLift: 1.1, lean: -0.8 },
  'Round Shoulders':  { roundBack: 2.2, lumbar: 0.5, chestLift: -0.7, lean:  1.4 },
  'Hollow Back':      { roundBack: 0.6, lumbar: 2.4, chestLift: 0.4, lean: -0.4 },
  'Saddle Back':      { roundBack: 1.2, lumbar: 2.9, chestLift: 0.0, lean:  0.2 },
};

/** Shoulder slope, as the drop from the neck base to the shoulder point (cm). */
export const SHOULDER_SLOPE = {
  Square: 3.0, Normal: 4.4, 'Slightly Sloping Shoulders': 5.8, 'Very Sloping Shoulders': 7.2,
};

/**
 * Predefined poses.
 *
 * Not an animation rig: a handful of named positions a garment has to survive.
 * A bodice fitted with the arms down pulls across the back the moment you reach
 * forward, and the allowance patternmakers add for that is largely folklore.
 * With these, the drape can measure it instead -- see tools/poses.mjs.
 */
export const POSES = {
  'Rest (standing)':  { armRaise: 10, armForward: 5, rotation: 0,
                        legSpread: 2, legForward: 0, stride: 0 },
  'Arms forward':     { armRaise: 14, armForward: 62, rotation: 0,
                        legSpread: 2, legForward: 0, stride: 0 },
  'Reach across':     { armRaise: 18, armForward: 85, rotation: 9,
                        legSpread: 2, legForward: 0, stride: 0 },
  'Arms raised':      { armRaise: 92, armForward: 8, rotation: 0,
                        legSpread: 2, legForward: 0, stride: 0 },
  'Arms overhead':    { armRaise: 108, armForward: 4, rotation: 0,
                        legSpread: 2, legForward: 0, stride: 0 },
  'Slouched':         { armRaise: 12, armForward: 26, rotation: 0,
                        legSpread: 2, legForward: 0, stride: 0,
                        posture: 'Round Shoulders' },
  // the ones a skirt has to survive
  'Walking stride':   { armRaise: 10, armForward: 8, legSpread: 3, legForward: 0, stride: 22 },
  'Long stride':      { armRaise: 10, armForward: 12, legSpread: 4, legForward: 0, stride: 36 },
  'Climbing stairs':  { armRaise: 10, armForward: 10, legSpread: 4, legForward: 14, stride: 30 },
  'Sitting':          { armRaise: 8, armForward: 30, legSpread: 6, legForward: 82, stride: 0 },
  'Legs apart':       { armRaise: 12, armForward: 5, legSpread: 18, legForward: 0, stride: 0 },
};

export const DEFAULT_BODY = {
  units: 'cm',
  height: 168,                  // total stature
  bust: 92,
  underBust: 76,
  waist: 72,
  lowHip: 98,
  neckCircumference: 36,
  neckHeight: 7,                // how much neck to carry above the nape
  backLength: 41,               // centre back neck point, down the back, to the waist
  bustHeightFromCBNP: 30,       // over the shoulder to the bust apex
  frontLengthFromCBNP: 54,      // over the shoulder and the apex, to the waist
  backWidth: 35,
  apexToApex: 19,
  // Breadth and depth. A girth alone does not say what SHAPE the cross section
  // is: 98 cm of hip can be wide and flat or narrow and deep, and they need
  // different patterns. Leave at 0 to use a default proportion.
  //
  // Naming follows apparel practice, which differs from anthropometry and from
  // itself. Here:
  //   hipWidth     = side-to-side breadth at the low hip. Anthropometry calls
  //                  the bony version BITROCHANTERIC BREADTH.
  //   hipThickness = front-to-back depth at the same level. Anthropometry calls
  //                  it BUTTOCK DEPTH.
  //   waistToHip   = the VERTICAL drop from waist to low hip. Several drafting
  //                  books call this one "hip depth", which is why the
  //                  front-to-back measurement is called thickness here.
  hipWidth: 0,
  hipThickness: 0,
  waistWidth: 0,
  waistThickness: 0,
  // lower body
  thighGirth: 58,               // fullest part of the upper thigh
  midThighGirth: 0,             // 0 = taper smoothly from thigh to knee
  kneeGirth: 37,
  waistToHip: 20,               // waist down to the low hip
  crotchDepth: 27,              // waist down to the crotch (the rise)
  waistToKnee: 58,
  upperArmGirth: 28,            // M17, around the widest part of the upper arm
  // The arm below the biceps. Until 2026-11-29 none of these existed and the
  // arm was ONE capsule of 0.19 * height with a constant radius -- an upper
  // arm, no elbow, no forearm, no wrist (todos/arms-spec.md section 9).
  elbowGirth: 25,               // around the elbow, taken BENT, as the sheet does
  forearmGirth: 26,             // the fullest part of the forearm
  wristGirth: 16,               // M18
  shoulderToElbow: 33,          // M16, shoulder point to elbow
  shoulderToWrist: 57,          // M15, shoulder point to wrist. See armSegments.
  elbowFlex: 0,                 // degrees the elbow is bent; 0 is a straight arm
  armRaise: 10,                 // abduction: degrees away from the side
  armForward: 5,                // flexion: degrees forward of the coronal plane
  legSpread: 2,                 // abduction: degrees apart
  legForward: 0,                // both hips flexed, as in sitting
  stride: 0,                    // antisymmetric flexion: one leg forward, one back
  bellyProtuberance: 'B',
  buttocksShape: 'Average',
  posture: 'Straight Back',
  shoulderSlope: 'Normal',
  // Modelling constants, exposed because they are assumptions, not measurements.
  // ribAtBust is the fraction of the bust-minus-underbust difference that
  // belongs to the ribcage rather than to the breasts; the rest becomes apex
  // projection. See build().
  ribAtBust: 0.35,
  superness: 2.6,
  // asymmetry, which no size chart has ever offered
  // The shoulder girdle: a shrug, and how much of an arm raise it contributes.
  //
  // shoulderRaise is T5 -- a shrug, in cm, up or down, on its own.
  // scapularRise is T2's coupling: how far the shoulder rises when the arm
  // goes 90 degrees past its resting raise. The COUPLING is not invented --
  // the scapulohumeral rhythm is about 2:1, so roughly a third of any
  // elevation is the girdle rather than the humerus, and a constant ratio is
  // what makes the lift linear in armRaise here (todos/arms-spec.md 5.3).
  // The MAGNITUDE is a modelling choice and is marked as one, in the same way
  // neckHeight's range is: no source in this repository gives the acromion's
  // vertical travel in centimetres, so this is a placeholder with a name
  // rather than a number hidden in an expression. It is 1.0 and not the 2 cm
  // a real shoulder probably rises, because THIS BODY CANNOT EXPRESS MORE:
  // see `shoulderLiftLimit`.
  shoulderRaise: 0.0,
  scapularRise: 1.0,
  shoulderDrop: 0.0,
  lateralShift: 0.0,
  bustAsym: 0.0,
  rotation: 0.0,
};

/**
 * A generic European size chart. NOT any particular brand's: vanity sizing makes
 * published charts disagree by several centimetres, so treat these as a starting
 * point to edit, which is the whole premise of the project anyway.
 */
// How closely the calibrated rings must read what the tape asked for, in cm,
// and how many rounds may be spent getting there. Both are measured against
// the gate: `todos/body-measurements-todo.md` item 7.
const CALIBRATION_TOL = 0.05;
const CALIBRATION_ROUNDS = 12;

export const SIZE_CHART = {
  labels: { eu: [32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52],
            us: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22],
            uk: [6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26],
            fr: [34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54],
            it: [38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58],
            ru: [38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58] },
  rows: [
    //  bust under waist   hip  neck  back bustH front backW  apex
    // Girths grade 4-6 cm per size. LENGTHS grade about half a centimetre:
    // a larger size is wider, not taller. Grading the vertical columns as
    // steeply as the girths drove the bust apex so high that there was no
    // room left below the nape for the chest and shoulder rings, and the
    // back-length solve had nowhere to go.
    [   80,    64,    60,    86,  33.1,  39.2,  28.5,  51.3,  31.7,  16.4],
    [   84,    68,    64,    90,  34.1,  39.8,  29.0,  52.2,  32.8,  17.3],
    [   88,    72,    68,    94,  35.0,  40.4,  29.5,  53.1,  33.9,  18.1],
    [   92,    76,    72,    98,  36.0,  41.0,  30.0,  54.0,  35.0,  19.0],
    [   96,    80,    76,   102,  37.0,  41.6,  30.5,  54.9,  36.1,  19.9],
    [  100,    84,    81,   106,  37.9,  42.2,  31.0,  55.8,  37.2,  20.7],
    [  104,    88,    86,   110,  38.9,  42.8,  31.5,  56.7,  38.3,  21.6],
    [  110,    94,    92,   116,  39.8,  43.4,  32.0,  57.6,  39.4,  22.4],
    [  116,   100,    98,   122,  40.8,  44.0,  32.5,  58.5,  40.5,  23.2],
    [  122,   106,   104,   128,  41.7,  44.6,  33.0,  59.4,  41.6,  24.1],
    [  128,   112,   110,   134,  42.6,  45.2,  33.5,  60.3,  42.7,  24.9],
  ],
  keys: ['bust', 'underBust', 'waist', 'lowHip', 'neckCircumference',
    'backLength', 'bustHeightFromCBNP', 'frontLengthFromCBNP', 'backWidth', 'apexToApex'],
};

/** Measurements for a standard size, in cm. */
/**
 * The bounds the measurement form offers, DERIVED rather than invented.
 *
 * The first version of the form carried a hand-written minimum and maximum per
 * field -- bust 45 to 170, low hip 30 to 200 -- which came from nowhere and
 * bore no relation to each other, so the form offered combinations that are
 * not bodies and the generator built them (`todos/body-measurements-spec.md`
 * section 3 item 2). These come from `SIZE_CHART`, which is in this file and
 * is graded, and from `DEFAULT_BODY` where the chart is silent. Each rule says
 * which, because a bound whose provenance is unknown is the thing being
 * replaced here.
 */
export const STATURE_RANGE = [120, 215];
const CHART_MARGIN = 0.25;          // of the chart's own span, at each end
// Lengths grow with stature rather than with size (the chart's own comment:
// "a larger size is wider, not taller"), so they are bounded by the chart's
// extremes carried across the stature range instead.
const CHART_LENGTHS = ['backLength', 'bustHeightFromCBNP', 'frontLengthFromCBNP'];
// Not in the chart, and bodies, so the default body carried across the stature
// range is the honest bound.
const SCALED_LENGTHS = ['waistToHip', 'crotchDepth', 'waistToKnee',
  'shoulderToElbow', 'shoulderToWrist'];
// Not in the chart and not stature-driven: half the default to nearly twice
// it. The weakest rule here, and marked as such.
const SPREAD_GIRTHS = { thighGirth: [0.5, 1.8], kneeGirth: [0.5, 1.8],
  // The arm girths take the same rule, and inherit the same weakness. ANSUR II
  // has real distributions for all three -- forearm with the elbow flexed 90
  // degrees and the fist clenched, elbow over the olecranon, wrist over the
  // stylion -- and todos/arms-spec.md section 5.5 is where they should come
  // from. Until they do, this is the honest bound rather than an invented one.
  upperArmGirth: [0.5, 1.8], elbowGirth: [0.5, 1.8],
  forearmGirth: [0.5, 1.8], wristGirth: [0.5, 1.8] };

/**
 * The relations the size chart holds across every one of its rows: the bust is
 * 16 cm more than the underbust, the low hip 6 cm more than the bust, the
 * waist 18 to 20 cm less. They are what makes a set of measurements a body
 * rather than a set of numbers, and the form used to represent none of them.
 *
 * The tolerance is the chart's own grading step -- girths grade 4 to 6 cm per
 * size -- taken twice over: a body two sizes away from the relation is a real
 * body, one further out is worth saying out loud. It is advisory. Whether the
 * generator can actually BUILD the measurements is a separate question, and
 * `unmet` answers that one.
 */
const CHART_RELATIONS = [
  { of: 'bust', from: 'underBust', by: 16, tol: 8, label: 'bust over underbust' },
  { of: 'lowHip', from: 'bust', by: 6, tol: 8, label: 'low hip over bust' },
  { of: 'bust', from: 'waist', by: 20, tol: 8, label: 'bust over waist' },
  // The verticals relate too, and breaking one is what still split the torso
  // after the girths were coupled: an apex that cannot sit between the nape
  // and the waist has nowhere to go. The chart's own spread across eleven
  // sizes is 4 cm for the first and 1 cm for the second, so the tolerance is
  // wider than the spread and still far inside the degenerate cases, which
  // miss by 13 and 19 cm.
  { of: 'frontLengthFromCBNP', from: 'bustHeightFromCBNP', by: 24, tol: 6,
    label: 'front length over bust height' },
  { of: 'backLength', from: 'bustHeightFromCBNP', by: 11, tol: 6,
    label: 'back length over bust height' },
];

export function relationNotes(M) {
  const out = [];
  for (const r of CHART_RELATIONS) {
    const got = M[r.of] - M[r.from];
    if (Math.abs(got - r.by) > r.tol) {
      out.push(`${r.label} is ${got.toFixed(1)} cm where the size chart has ${r.by}`);
    }
  }
  return out;
}

/**
 * What the coupled fields become when `key` moves from `was` to `value`.
 *
 * `was` is passed in rather than read from `M`, because the control writes
 * the new value into `M` BEFORE the edit-finished handler runs -- reading it
 * there gives a delta of zero every time, which is how the first version of
 * this quietly did nothing.
 */
const COUPLINGS = {
  // a graded chart moves the girths together ...
  bust: ['underBust', 'waist', 'lowHip'],
  // ... and the verticals together with the nape, so moving the back length
  // or the bust height does not leave the apex stranded
  backLength: ['bustHeightFromCBNP', 'frontLengthFromCBNP'],
  // and NOT bustHeightFromCBNP -> frontLengthFromCBNP, however tempting the
  // symmetry looks: the generator reads those two only as their difference
  // (the apex-to-waist arc), so carrying one with the other leaves the body
  // identical and makes the control inert -- measured at 0 changed pixels,
  // twice, which is the same fault as the breadth pairs had.
};

export function coupledEdit(M, key, value, was) {
  const out = {};
  const follows = COUPLINGS[key];
  if (!follows) return out;
  // A graded chart moves the girths together, so the bust carries the others
  // with it and a person's own deviation from the relation is PRESERVED --
  // which a snap to the chart's exact difference would destroy. Editing a
  // carried field afterwards simply sets it; nothing snaps back.
  const d = value - was;
  if (!d) return out;
  for (const key2 of follows) out[key2] = +(M[key2] + d).toFixed(1);
  return out;
}

export function measurementRanges() {
  const r1 = (v) => +v.toFixed(1);
  const lo0 = STATURE_RANGE[0] / DEFAULT_BODY.height;
  const hi0 = STATURE_RANGE[1] / DEFAULT_BODY.height;
  const R = { height: [...STATURE_RANGE] };
  SIZE_CHART.keys.forEach((key, i) => {
    const col = SIZE_CHART.rows.map((row) => row[i]);
    const lo = Math.min(...col), hi = Math.max(...col);
    R[key] = CHART_LENGTHS.includes(key)
      ? [r1(lo * lo0), r1(hi * hi0)]
      : [r1(lo - (hi - lo) * CHART_MARGIN), r1(hi + (hi - lo) * CHART_MARGIN)];
  });
  for (const key of SCALED_LENGTHS) {
    R[key] = [r1(DEFAULT_BODY[key] * lo0), r1(DEFAULT_BODY[key] * hi0)];
  }
  for (const [key, [a, b]] of Object.entries(SPREAD_GIRTHS)) {
    R[key] = [r1(DEFAULT_BODY[key] * a), r1(DEFAULT_BODY[key] * b)];
  }
  // How much neck to carry above the nape is a modelling choice, not a
  // measurement of a person, and 0 (no neck above the nape) has to stay
  // reachable -- so this one keeps its stated range.
  R.neckHeight = [0, 20];
  // Breadth and depth: 0 keeps the default proportion, and the upper bound is
  // geometry rather than a survey -- a closed loop of girth G cannot be wider
  // than G / 2.
  R.hipWidth = [0, r1(R.lowHip[1] / 2)];
  R.hipThickness = [0, r1(R.lowHip[1] / 2)];
  R.waistWidth = [0, r1(R.waist[1] / 2)];
  R.waistThickness = [0, r1(R.waist[1] / 2)];
  return R;
}

export function standardSize(index) {
  const row = SIZE_CHART.rows[clamp(index, 0, SIZE_CHART.rows.length - 1)];
  const out = {};
  SIZE_CHART.keys.forEach((k, i) => { out[k] = row[i]; });
  return out;
}

/** Fields that are lengths, and so need converting when the units change. */
export const LENGTH_KEYS = ['height', 'bust', 'underBust', 'waist', 'lowHip',
  'neckCircumference', 'neckHeight', 'backLength', 'bustHeightFromCBNP', 'frontLengthFromCBNP',
  'backWidth', 'apexToApex', 'upperArmGirth', 'thighGirth', 'kneeGirth',
  'elbowGirth', 'forearmGirth', 'wristGirth', 'shoulderToElbow', 'shoulderToWrist',
  'midThighGirth', 'waistToHip', 'crotchDepth', 'waistToKnee',
  'hipWidth', 'hipThickness', 'waistWidth', 'waistThickness',
  'shoulderDrop', 'lateralShift', 'bustAsym', 'shoulderRaise', 'scapularRise'];

// ------------------------------------------------------------ the surface

/** Monotone-chain convex hull of 2D points. */
function convexHull2(pts) {
  const p = pts.slice().sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
  if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (arr) => {
    const out = [];
    for (const q of arr) {
      while (out.length >= 2 && cr(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    return out;
  };
  return half(p).slice(0, -1).concat(half(p.slice().reverse()).slice(0, -1));
}

function superUnit(t, n) {
  const c = Math.cos(t), s = Math.sin(t);
  const e = 2 / n;
  return [Math.sign(c) * Math.abs(c) ** e, Math.sign(s) * Math.abs(s) ** e];
}

function superPerimeter(a, b, n, steps = 240) {
  let p = 0, prev = null;
  for (let i = 0; i <= steps; i++) {
    const [cx, cz] = superUnit((i / steps) * Math.PI * 2, n);
    const q = [cx * a, cz * b];
    if (prev) p += Math.hypot(q[0] - prev[0], q[1] - prev[1]);
    prev = q;
  }
  return p;
}

/** Semi-axes for a ring of the given girth and width/depth ratio. */
function axesFor(girth, ratio, n) {
  const b = girth / superPerimeter(ratio, 1, n);
  return { a: ratio * b, b };
}

// The body is a tube from the crotch up: one closed loop at every height, which
// is what a torso actually is. It STOPS at the crotch, because below that a
// body is two loops -- one per leg -- and a tube parametrisation cannot express
// that. Below the crotch the body is legs, modelled as articulated tubes.
//
// Nothing wraps the legs. An earlier version carried the tube down to the knee
// as an "envelope" around both of them, on the grounds that a skirt is that
// shape. It is, but a body is not, and conflating the two made a seated pose
// render as a vertical column with legs sticking out of it.
//
// A skirt is drafted on the body down to the hip and then EXTENDED to length
// with a chosen flare, which is how skirts are really drafted: below the hip
// the body dictates nothing except how much room the legs need to move.
const BODY_RINGS = ['crotch', 'lowHip', 'highHip', 'waist',
  'underBust', 'bust', 'chest', 'shoulder', 'neck', 'neckTop'];

/**
 * The nape -- the base of the neck, where a collar sits and where the two
 * "from centre back neck point" measurements start.
 *
 * It is no longer the top of the model: a stub of neck continues above it, so
 * necklines and collars have something to be cut against. Anything that means
 * "the nape" must say so, because v = 1 is now the top of the neck column.
 */
const NAPE_V = BODY_RINGS.indexOf('neck') / (BODY_RINGS.length - 1);
const RATIO = {
  lowHip: 1.42, highHip: 1.40, waist: 1.38, underBust: 1.34,
  bust: 1.30, chest: 1.34, shoulder: 1.62, neck: 1.12, neckTop: 1.10,
};
/**
 * Where the shoulder joint sits between the shoulder ring and the neck ring.
 *
 * NOT invented: 0.172 is where the previous height-based formula
 * (`vOfY(heights.shoulder - 1.5 * hf)`) put the joint on the default body, so
 * this reproduces that placement and then holds it as the stack moves. The
 * height version did not -- see `shoulderJoints`.
 */
const SHOULDER_JOINT_V = 0.172;

/**
 * The arm raise the measurements were taken at. A body built from a tape is a
 * body standing at rest, so the scapular lift of `scapularRise` is measured
 * from here and not from zero -- otherwise the default body would already be
 * shrugging.
 */
const ARM_RAISE_REST = 10;

/** Rings whose semi-axes come from the legs or a breadth, not from a girth. */
const ENVELOPE_RINGS = ['crotch', 'shoulder'];

export class Body {
  constructor(m = {}) {
    this.m = { ...DEFAULT_BODY, ...m };
    this.build();
  }

  set(key, value) { this.m[key] = value; this.build(); return this; }
  update(obj) { Object.assign(this.m, obj); this.build(); return this; }

  /** Measurements in centimetres, whatever units they were entered in. */
  cm() {
    const k = this.m.units === 'in' ? INCH : 1;
    const out = { ...this.m };
    for (const key of LENGTH_KEYS) if (typeof out[key] === 'number') out[key] *= k;
    return out;
  }

  /** Adopt a named pose, keeping every measurement. */
  applyPose(name) {
    const p = POSES[name];
    if (!p) throw new Error(`unknown pose ${name}`);
    this.poseName = name;
    return this.update(p);
  }

  /** Apply a standard size, keeping units, posture and asymmetry. */
  applyStandardSize(index) {
    const s = standardSize(index);
    const k = this.m.units === 'in' ? 1 / INCH : 1;
    const scaled = {};
    for (const [key, v] of Object.entries(s)) scaled[key] = +(v * k).toFixed(2);
    return this.update(scaled);
  }

  build() {
    const M = this.cm();
    this.M = M;
    const n = M.superness;
    const hf = M.height / 168;                       // height scaling
    this.posture = POSTURE[M.posture] || POSTURE['Straight Back'];
    this.belly = BELLY[M.bellyProtuberance] ?? 0;
    this.seat = BUTTOCKS[M.buttocksShape] ?? 0;
    this.shoulderDropCm = (SHOULDER_SLOPE[M.shoulderSlope] ?? 4.4) * hf;
    this.hf = hf;

    // --- girths that are not measured, derived from those that are
    const chestGirth = M.underBust + 0.55 * (M.bust - M.underBust);
    const highHipGirth = M.waist + 0.55 * (M.lowHip - M.waist);
    // The ring at bust level is the RIBCAGE, not the bust. Sizing that ring to
    // the measured bust girth and then adding apex bumps on top double counts
    // the breasts -- which is what the first version did, and it drove the
    // projection solve straight into its lower bound.
    const ribAtBustGirth = M.underBust + M.ribAtBust * (M.bust - M.underBust);

    // --- the shoulder ring is set by back width, not by a girth
    const chestAxes = axesFor(chestGirth, RATIO.chest, n);
    // Shoulder point to shoulder point is a little wider than the across-back
    // measurement, which is taken between the armhole creases.
    const shoulderA = (M.backWidth * 1.12) / 2;
    const shoulderB = chestAxes.b * 0.95;

    // --- legs. Centres close enough that the thighs meet at the crotch.
    const thighR = M.thighGirth / (2 * Math.PI);
    const kneeR = M.kneeGirth / (2 * Math.PI);
    this.legs = { thighR, kneeR, spacing: thighR * 1.08 };
    const legHalf = this.legs.spacing / 2;
    const radAt = (y) => {
      // 0 at the crotch, 1 at the knee; y is negative below the waist
      const t = clamp((-y - M.crotchDepth) / (M.waistToKnee - M.crotchDepth || 1), 0, 1);
      return thighR + (kneeR - thighR) * t;
    };
    this.legRadiusAt = radAt;

    // --- vertical landmarks. bustY and neckY are solved below; seed them.
    this.heights = {
      knee: -M.waistToKnee,
      midThigh: -(M.crotchDepth + (M.waistToKnee - M.crotchDepth) * 0.42),
      crotch: -M.crotchDepth,
      lowHip: -M.waistToHip, highHip: -M.waistToHip * 0.5, waist: 0,
      underBust: 12 * hf, bust: 20 * hf, chest: 26 * hf,
      shoulder: 36 * hf, neck: 40 * hf, neckTop: 40 * hf + M.neckHeight,
    };
    this.bustProjection = 3.5 * hf;

    // Reset, every build. These scales used to be created once and then
    // carried from one body to the next, which made build() a function of its
    // HISTORY as well as its measurements: the same measurements gave a
    // different body depending on what had been built before, and one extreme
    // value left every later body deformed (`todos/body-measurements-spec.md`
    // section 2 has the measurement -- bust apex 22.1 cm, then 4.9 cm for the
    // same numbers). The calibration below now starts from 1 and iterates
    // until it has converged, so the starting point no longer matters.
    this.girthScale = { lowHip: 1, highHip: 1, waist: 1, underBust: 1, chest: 1, neck: 1 };
    const G = this.girthScale;
    // A measured breadth and depth fix the ASPECT of a ring; the girth still
    // fixes its size. Giving all three over-determines the ellipse, so girth
    // wins and measure() reports the breadth and depth actually achieved, which
    // is where you see the disagreement.
    const ratioOf = (key, fallback, girth, n) => {
      const w = { lowHip: M.hipWidth, waist: M.waistWidth }[key] || 0;
      const d = { lowHip: M.hipThickness, waist: M.waistThickness }[key] || 0;
      if (w > 0 && d > 0) return w / d;
      // ONE HALF OF A PAIR IS ENOUGH. The girth already fixes the size of the
      // ring, so a breadth on its own fixes the aspect too: find the ratio
      // whose ring is that wide (or that deep) at this girth. It used to take
      // both halves, which made a single measurement inert -- 3 changed
      // pixels, measured in three sweeps (`todos/body-measurements-spec.md`
      // section 4 question 5). Width grows with the ratio and depth shrinks,
      // so plain bisection is enough.
      if (w > 0 || d > 0) {
        let lo = 0.5, hi = 4;
        for (let i = 0; i < 30; i++) {
          const mid = (lo + hi) / 2;
          const ax = axesFor(girth, mid, n);
          const got = w > 0 ? 2 * ax.a : 2 * ax.b;
          if (w > 0 ? got < w : got > d) lo = mid; else hi = mid;
        }
        return (lo + hi) / 2;
      }
      return fallback;
    };
    const setRings = () => {
      // Derive into a LOCAL copy. Writing the derived heights back onto
      // this.heights let the clamp below accumulate across solver iterations.
      const H = { ...this.heights };
      // The chest (armpit level) sits partway between the bust apex and the
      // nape, not a fixed distance above the apex: on a large body a fixed
      // 6 cm offset crowded it right up against the shoulder ring.
      H.chest = H.bust + Math.max(3 * hf, 0.45 * (H.neck - H.bust));
      H.underBust = H.bust - 8 * hf;
      H.shoulder = H.neck - this.shoulderDropCm;
      H.neckTop = H.neck + M.neckHeight;

      // The ring stack MUST ascend. It is a loft: if two rings cross, the
      // surface folds back on itself and every arc measured on it becomes
      // meaningless -- which is exactly what happened above EU 46, where the
      // chest ring rose above the shoulder, the back-length arc blew up, and
      // the solver read that as "too long, lower the neck", driving itself
      // further into the fold. A self-reinforcing trap that silently produced
      // a broken body for the four largest sizes.
      const MIN_GAP = 1.5 * hf;
      const upward = ['waist', 'underBust', 'bust', 'chest', 'shoulder', 'neck', 'neckTop'];
      this.clamped = [];
      for (let i = 1; i < upward.length; i++) {
        const floorY = H[upward[i - 1]] + MIN_GAP;
        if (H[upward[i]] < floorY) {
          H[upward[i]] = floorY;
          this.clamped.push(upward[i]);
        }
      }
      this.ringHeights = H;
      this.rings = BODY_RINGS.map((key) => {
        const y = H[key];
        if (key === 'shoulder') return { key, y, a: shoulderA, b: shoulderB };
        if (ENVELOPE_RINGS.includes(key)) {
          // half-width spans from the outside of one leg to the outside of the
          // other; half-depth is just the leg itself
          const r = (key === 'midThigh' && M.midThighGirth > 0)
            ? M.midThighGirth / (2 * Math.PI) : radAt(y);
          // Use where the legs ACTUALLY are at this height, not where they
          // would be if they hung perfectly vertically: even two degrees of
          // spread moves them a centimetre apart by the knee, and an envelope
          // built on the vertical assumption is narrower than the legs it is
          // supposed to contain.
          const spread = (M.legSpread * Math.PI) / 180;
          const outAt = legHalf + Math.max(0, -y - M.crotchDepth) * Math.tan(spread);
          // a few millimetres of clearance, so the legs sit INSIDE the envelope
          // rather than exactly on it -- coincident surfaces z-fight, and more
          // importantly a skirt hangs off the envelope, not off the skin
          return { key, y, a: outAt + r + 0.35, b: r * 1.06 + 0.35 };
        }
        const girth = { lowHip: M.lowHip, highHip: highHipGirth, waist: M.waist,
          underBust: M.underBust, bust: ribAtBustGirth, chest: chestGirth,
          // the neck narrows a little going up from the nape
          neck: M.neckCircumference, neckTop: M.neckCircumference * 0.93 }[key];
        const scaled = girth * (G[key] === undefined ? 1 : G[key]);
        const { a, b } = axesFor(scaled, ratioOf(key, RATIO[key], scaled, n), n);
        return { key, y, a, b };
      });
      this.ys = this.rings.map((r) => r.y);
      this.as = this.rings.map((r) => r.a);
      this.bs = this.rings.map((r) => r.b);
      this.yMin = this.ys[0];
      this.yMax = this.ys[this.ys.length - 1];
      this._samples = null;
      this._hash = null;
    };
    setRings();

    // --- solve the three measurements that are arc lengths on the surface.
    // Each is monotone in its own parameter, so plain bisection is enough and
    // cannot wander the way a Newton step would near the bust.
    // Bisection, with a residual check. A solve that rails against its bounds
    // silently produces a body that does not match the measurement it was given,
    // which is the worst possible failure mode here: everything downstream still
    // runs, and the numbers merely stop being true.
    this.unmet = [];
    const solve = (name, lo, hi, measure, target, apply, iters = 26, tol = 0.15) => {
      for (let i = 0; i < iters; i++) {
        const mid = (lo + hi) / 2;
        apply(mid);
        setRings();
        if (measure() < target) lo = mid; else hi = mid;
      }
      apply((lo + hi) / 2);
      setRings();
      const got = measure();
      if (Math.abs(got - target) > tol) {
        this.unmet.push({ measurement: name, asked: target, got, errorCm: got - target });
      }
    };

    // 1. neck height, from the back length (nape to waist, down the centre back)
    // lower bound keeps the neck above the chest and shoulder, so the search
    // never enters the folded region in the first place
    // Just enough room for the chest and shoulder rings above the bust. The
    // MIN_GAP clamp in setRings already guarantees the stack cannot invert, so
    // this only has to keep the search out of the clamped region -- an extra
    // margin on top of it simply made large sizes infeasible for no reason.
    const neckFloor = () => this.heights.bust + 6 * hf + this.shoulderDropCm + 1.0 * hf;
    solve('backLength', neckFloor(), 80 * hf,
      () => this.arcLength(0.5, NAPE_V, this.vOfY(0)), M.backLength,
      (v) => { this.heights.neck = v; });

    // 2. bust apex height, from (front length - bust height), which is the arc
    //    from the apex down to the waist and cancels the over-shoulder detour
    const apexToWaist = M.frontLengthFromCBNP - M.bustHeightFromCBNP;
    const uApex = this.uOfApex();
    solve('apex to waist (front)', 4 * hf, this.heights.neck - 6 * hf,
      () => this.arcLength(uApex, this.vOfY(this.heights.bust), this.vOfY(0)), apexToWaist,
      (v) => { this.heights.bust = v; });

    // 3. bust projection, from the bust girth: the apices must add exactly the
    //    girth the ribcage ring does not already account for. Monotone, and it
    //    needs no calibration constant -- unlike trying to reconstruct the
    //    over-the-shoulder path of the CBNP measurements, which has no
    //    counterpart on a lofted torso and was the previous approach's fudge.
    solve('bust', 0.0, 16 * hf,
      () => this.girthAt(this.vOfY(this.heights.bust), 240), M.bust,
      (v) => { this.bustProjection = v; });

    // the apex height solve above was run against a flat chest, so redo it now
    // that the apices exist
    solve('apex to waist (front)', 4 * hf, this.heights.neck - 6 * hf,
      () => this.arcLength(this.uOfApex(), this.vOfY(this.heights.bust), this.vOfY(0)),
      apexToWaist, (v) => { this.heights.bust = v; }, 18);
    solve('bust', 0.0, 16 * hf,
      () => this.girthAt(this.vOfY(this.heights.bust), 240), M.bust,
      (v) => { this.bustProjection = v; }, 18);

    // --- calibrate the rings against what a tape would actually read.
    // The bust apices bleed girth onto the underbust ring and the posture
    // fields move the neck, so the nominal girth of a ring is not its measured
    // girth. Scale each ring until the two agree, then re-run the arc solves,
    // because moving a ring moves the arcs that located it. Converges in three.
    // Calibrate only against girths that were actually MEASURED. highHip and
    // chest are derived, so forcing the surface to reproduce them is circular --
    // and it was the chest one that shrank its ring to two thirds of its width
    // to cancel out the neighbouring shoulder, flaring the surface into a
    // horizontal plate at the shoulders on the largest sizes.
    const targets = { lowHip: M.lowHip, waist: M.waist,
      underBust: M.underBust, neck: M.neckCircumference };
    for (const k2 of ENVELOPE_RINGS) delete G[k2];     // these are not girth-driven
    // Iterate until the rings read what the tape asked for, rather than a
    // fixed three rounds: three was enough from the warm start of a body that
    // was already close, and is not enough from a cold one. CALIBRATION_TOL
    // is the residual that counts as converged and CALIBRATION_ROUNDS the cap,
    // so a body that cannot be reached stops rather than spinning -- and says
    // so through `unmet` below.
    this.calibrationRounds = 0;
    for (let round = 0; round < CALIBRATION_ROUNDS; round++) {
      const got = {};
      let worst = 0;
      for (const key of Object.keys(targets)) {
        got[key] = this.girthAt(this.vOfY(this.heights[key]), 200);
        worst = Math.max(worst, Math.abs(got[key] - targets[key]));
      }
      // Converged: stop BEFORE touching anything, so the body that is kept is
      // the one that was just measured and `unmet` still describes it.
      if (round > 0 && worst <= CALIBRATION_TOL) break;
      for (const key of Object.keys(targets)) {
        if (got[key] > 1) G[key] *= targets[key] / got[key];
      }
      this.calibrationRounds = round + 1;
      // `unmet` describes the body that comes out, not the rounds on the way
      // to it: a residual the next round fixes is not a measurement that was
      // missed. Every solve in this loop runs again on the next round, and
      // the loop only ends through the check above or the round cap, so the
      // entries kept are always the last ones written.
      this.unmet = [];
      setRings();
      solve('backLength', neckFloor(), 80 * hf,
        () => this.arcLength(0.5, NAPE_V, this.vOfY(0)), M.backLength,
        (v) => { this.heights.neck = v; }, 18);
      solve('apex to waist (front)', 4 * hf, this.heights.neck - 6 * hf,
        () => this.arcLength(this.uOfApex(), this.vOfY(this.heights.bust), this.vOfY(0)),
        apexToWaist, (v) => { this.heights.bust = v; }, 18);
      solve('bust', 0.0, 16 * hf,
        () => this.girthAt(this.vOfY(this.heights.bust), 200), M.bust,
        (v) => { this.bustProjection = v; }, 18);
    }

    // Breadths and depths are not reached through `solve()` -- the girth sets
    // the ring's size and they only set its aspect -- so their residuals were
    // reaching nobody: at a 98 cm hip, a width asked as 49, 55 or 73 cm all
    // came out 44.4 and said nothing (`todos/body-measurements-todo.md` item
    // 13). A loop of a given girth can only be so wide.
    {
      const A = this.measure();
      for (const key of ['hipWidth', 'hipThickness', 'waistWidth', 'waistThickness']) {
        const asked = M[key];
        if (asked > 0 && Math.abs(A[key] - asked) > 0.15) {
          this.unmet.push({ measurement: key, asked, got: A[key], errorCm: A[key] - asked });
        }
      }
    }

    // The shoulder girdle's lift, clamped to what the surface can take, and
    // reported through `unmet` when the ask is larger -- the same voice as a
    // girth the solver could not reach, because it is the same kind of
    // failure: the body does not do what was asked.
    {
      const asked = (M.shoulderRaise || 0)
        + (M.scapularRise || 0) * Math.max(0, (M.armRaise - ARM_RAISE_REST) / 90);
      const [down, up] = this.shoulderLiftLimit();
      this.shoulderLift = clamp(asked, down, up);
      if (Math.abs(asked - this.shoulderLift) > 1e-6) {
        this.unmet.push({ measurement: 'shoulder raise', asked,
          got: this.shoulderLift, errorCm: this.shoulderLift - asked });
      }
    }

    const notes = [];
    if (this.clamped && this.clamped.length) {
      notes.push(`ring heights clamped (${[...new Set(this.clamped)].join(', ')})`);
    }
    for (const u of this.unmet) {
      notes.push(`${u.measurement} off by ${u.errorCm.toFixed(1)} cm`
        + ` (asked ${u.asked.toFixed(1)}, model ${u.got.toFixed(1)})`);
    }
    this.warning = notes.length
      ? `these measurements do not fit together: ${notes.join('; ')}` : null;
    // Kept apart from `warning` on purpose: a measurement the solver could
    // not reach is a failure, and a body that differs from the size chart is
    // only unusual -- which is the premise of the project, so it must not be
    // reported in the same voice.
    this.relations = relationNotes(M);
    this.advisory = this.relations.length
      ? `unusual for a size chart: ${this.relations.join('; ')}` : null;

    this.derived = {
      chestGirth, highHipGirth, bustProjection: this.bustProjection,
      neckY: this.heights.neck, bustY: this.heights.bust,
      shoulderY: this.heights.shoulder,
    };
  }

  /**
   * v of a named landmark. Everything downstream should ask for 'waist' rather
   * than for 0.5: adding the legs moved every numeric v, and anything holding a
   * literal silently started pointing somewhere else on the body.
   */
  landmarkV(name) {
    const H = this.ringHeights || this.heights;
    if (H[name] === undefined) throw new Error(`no landmark ${name}`);
    const y = H[name];
    if (y < this.yMin - 1e-6) {
      throw new Error(`landmark '${name}' is below the body, which stops at the`
        + ' crotch; below that there are legs, not a surface');
    }
    return this.vOfY(y);
  }

  /** The v band a garment covers. */
  band(garment = 'bodice', inset = 0.012) {
    // Everything stops at the crotch, because that is where the body stops.
    // Skirt length below it is added afterwards, as flare.
    const spans = {
      bodice: ['lowHip', 'neck'],
      skirt: ['crotch', 'waist'],
      dress: ['crotch', 'neck'],
      torso: ['lowHip', 'shoulder'],
      full: ['crotch', 'neck'],
    };
    const [lo, hi] = spans[garment] || spans.bodice;
    return { vLo: this.landmarkV(lo) + inset, vHi: this.landmarkV(hi) - inset };
  }

  /** v parameter of a given height, by inverting the ring stack. */
  vOfY(y) {
    const n = this.rings.length - 1;
    for (let i = 0; i < n; i++) {
      if (y >= this.ys[i] && y <= this.ys[i + 1]) {
        const t = (y - this.ys[i]) / ((this.ys[i + 1] - this.ys[i]) || 1);
        return (i + t) / n;
      }
    }
    return y < this.ys[0] ? 0 : 1;
  }

  /** The u where the bust apex sits (x = -apexToApex/2, wearer's left). */
  uOfApex() {
    const half = this.M.apexToApex / 2;
    const v = this.vOfY(this.heights.bust);
    let best = 0.12, bestErr = Infinity;
    for (let i = 0; i <= 200; i++) {
      const u = 0.25 * (i / 200);                 // front quarter only
      const p = this.point(u, v);
      const e = Math.abs(-p[0] - half);
      if (e < bestErr) { bestErr = e; best = u; }
    }
    return best;
  }

  /** Arc length along a meridian u, between two v values. */
  arcLength(u, vA, vB, steps = 160) {
    const lo = Math.min(vA, vB), hi = Math.max(vA, vB);
    let L = 0, prev = this.point(u, lo);
    for (let i = 1; i <= steps; i++) {
      const q = this.point(u, lo + (hi - lo) * (i / steps));
      L += len(sub(q, prev));
      prev = q;
    }
    return L;
  }

  point(u, v) {
    const M = this.M;
    const nSteps = this.rings.length - 1;
    const t = clamp(v, 0, 1) * nSteps;
    let y = monotone(this.ys, t);
    const a = monotone(this.as, t);
    const b = monotone(this.bs, t);
    const [sx, sz] = superUnit(u * Math.PI * 2 + Math.PI / 2, M.superness);
    let x = sx * a;
    let z = sz * b;

    const front = z > 0 ? smoothstep(0, 0.35 * b, z) : 0;
    const back = z < 0 ? smoothstep(0, 0.35 * b, -z) : 0;
    const hf = this.hf;
    const bump = (yc, sigY, amp, lateral = null, sigX = null, sigYBelow = null) => {
      const s2 = (y < yc && sigYBelow !== null) ? sigYBelow : sigY;
      let f = Math.exp(-(((y - yc) / s2) ** 2));
      if (lateral !== null) f *= Math.exp(-(((x - lateral) / sigX) ** 2));
      return amp * f;
    };

    // --- bust apices
    if (front > 0 && this.bustProjection > 0) {
      for (const side of [-1, 1]) {
        const ax = side * M.apexToApex / 2;
        const amp = this.bustProjection + (side < 0 ? M.bustAsym : 0);
        // Horizontal spread follows the apex spacing; VERTICAL extent follows
        // the underbust-to-apex gap, which is about 8 cm on any body. Scaling
        // the vertical sigma from apexToApex too meant that at EU 52 the breast
        // still had 84% of its projection six centimetres above the apex -- the
        // chest ring then got shrunk to a sixth of its width to compensate, and
        // the surface flared out into a horizontal plate at the shoulders.
        const r = Math.max(5, M.apexToApex * 0.5);
        const vert = Math.max(4, (this.heights.bust - this.heights.underBust) * 0.95);
        z += bump(this.heights.bust, vert, amp, ax, r, vert * 0.62) * front;
      }
    }
    // --- belly
    if (front > 0 && this.belly > 0) {
      z += bump(this.heights.lowHip * 0.4, 9 * hf, this.belly) * front;
    }
    // --- seat
    if (back > 0 && this.seat !== 0) {
      z -= bump(this.heights.lowHip * 0.75, 10 * hf, this.seat) * back;
    }
    // --- posture
    const P = this.posture;
    if (back > 0) {
      z -= bump(this.heights.shoulder - 6 * hf, 9 * hf, P.roundBack) * back;
      z += bump(-1 * hf, 6 * hf, P.lumbar) * back;           // lumbar hollow
    }
    if (front > 0) {
      z += bump(this.heights.chest, 7 * hf, P.chestLift) * front;
    }
    if (P.lean) {
      const above = smoothstep(0, this.heights.neck, y);
      z += P.lean * above;
    }

    // --- asymmetry
    const above = smoothstep(0, this.heights.shoulder, y);
    if (M.lateralShift) {
      x += M.lateralShift * Math.sin(Math.PI * clamp(y / this.heights.shoulder, 0, 1));
    }
    if (M.shoulderDrop) {
      y -= M.shoulderDrop * above * smoothstep(0, 1, clamp(x / (0.6 * a), 0, 1));
    }
    // The shoulder girdle rises: a shrug, plus the share of an arm raise that
    // belongs to the scapula rather than to the humerus.
    //
    // It is shaped so that it CANNOT disturb the measurements the body is
    // solved to. Vertically it is zero at the chest ring and zero at the neck
    // ring, peaking at the shoulder, so `neckCircumference` -- a girth taken
    // round the neck ring -- is untouched. Around the body it is zero at the
    // front and back centre lines and largest at the sides, which is both
    // anatomically right (a shrug lifts the acromion, not the spine) and what
    // leaves `backLength` alone, since that arc is taken at exactly u = 0.5.
    // Everything the gate asserts sits below the chest or on one of those two
    // lines. `frontArc` does move, and is reported rather than asserted.
    const lift = this.shoulderLift || 0;
    if (lift) {
      const wy = smoothstep(this.heights.chest, this.heights.shoulder, y)
        * (1 - smoothstep(this.heights.shoulder, this.heights.neck, y));
      const su = Math.sin(2 * Math.PI * u);
      y += lift * wy * su * su;
    }
    if (M.rotation) {
      const ang = (M.rotation * Math.PI / 180) * above;
      const c = Math.cos(ang), s = Math.sin(ang);
      const nx = x * c - z * s, nz = x * s + z * c;
      x = nx; z = nz;
    }
    return [x, y, z];
  }

  normal(u, v) {
    const e = 1e-3;
    const du = sub(this.point(u + e, v), this.point(u - e, v));
    const dv = sub(this.point(u, clamp(v + e, 0, 1)), this.point(u, clamp(v - e, 0, 1)));
    let nrm = norm(cross(dv, du));
    const p = this.point(u, v);
    if (dot(nrm, [p[0], 0, p[2]]) < 0) nrm = mul(nrm, -1);
    return nrm;
  }

  frame(u, v) {
    const e = 1e-3;
    const du = norm(sub(this.point(u + e, v), this.point(u - e, v)));
    const nr = this.normal(u, v);
    return [du, norm(cross(nr, du)), nr];
  }

  mesh({ nu = 110, nv = 80 } = {}) {
    const positions = [], normals = [], indices = [], uvs = [];
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const u = (i / nu) % 1, v = j / nv;
        const p = this.point(u, v), nr = this.normal(u, v);
        positions.push(p[0], p[1], p[2]);
        normals.push(nr[0], nr[1], nr[2]);
        uvs.push(i / nu, v);
      }
    }
    const row = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const A = j * row + i, B = A + 1, C = A + row, D = C + 1;
      indices.push(A, C, B, B, C, D);
    }
    return { positions, normals, indices, uvs };
  }

  girthAt(v, steps = 480) {
    let p = 0, prev = this.point(0, v);
    for (let i = 1; i <= steps; i++) {
      const q = this.point(i / steps, v);
      p += len(sub(q, prev));
      prev = q;
    }
    return p;
  }

  /** Surface area, optionally over a v band only. */
  surfaceArea(nu = 180, nv = 130, vLo = 0, vHi = 1) {
    const V = (j) => vLo + (vHi - vLo) * (j / nv);
    let A = 0;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p00 = this.point(i / nu, V(j)), p10 = this.point((i + 1) / nu, V(j));
      const p01 = this.point(i / nu, V(j + 1)), p11 = this.point((i + 1) / nu, V(j + 1));
      A += 0.5 * len(cross(sub(p10, p00), sub(p01, p00)));
      A += 0.5 * len(cross(sub(p10, p11), sub(p01, p11)));
    }
    return A;
  }

  /** Surface area of the band a garment covers. */
  bandArea(garment = 'bodice', nu = 180, nv = 130) {
    const { vLo, vHi } = this.band(garment);
    return this.surfaceArea(nu, nv, vLo, vHi);
  }

  /**
   * Measure the model the way a tape would, so the inputs can be checked
   * against the outputs. This is the only honest test of a body generator.
   */
  measure() {
    const uApex = this.uOfApex();
    const vWaist = this.vOfY(0);
    const st = this.armStations(-1);
    const arm = this.armSegments().filter((q) => q.side === -1);
    const upperArm = arm.find((q) => q.part === 'upperArm');
    const forearm = arm.find((q) => q.part === 'forearmLower');
    return {
      bust: this.girthAt(this.vOfY(this.heights.bust)),
      underBust: this.girthAt(this.vOfY(this.heights.underBust)),
      waist: this.girthAt(vWaist),
      lowHip: this.girthAt(this.vOfY(this.heights.lowHip)),
      neckCircumference: this.girthAt(NAPE_V),
      backLength: this.arcLength(0.5, NAPE_V, vWaist),
      apexToWaistFront: this.arcLength(uApex, this.vOfY(this.heights.bust), vWaist),
      // the model's own front length, from the neck ring down over the apex.
      // It is shorter than the measured frontLengthFromCBNP by the
      // over-the-shoulder detour, which a lofted torso has no shelf for.
      frontArc: this.arcLength(uApex, NAPE_V, vWaist),
      apexToApex: 2 * Math.abs(this.point(uApex, this.vOfY(this.heights.bust))[0]),
      hipWidth: 2 * Math.abs(this.point(0.25, this.landmarkV('lowHip'))[0]),
      hipThickness: this.point(0, this.landmarkV('lowHip'))[2]
        - this.point(0.5, this.landmarkV('lowHip'))[2],
      waistWidth: 2 * Math.abs(this.point(0.25, this.landmarkV('waist'))[0]),
      waistThickness: this.point(0, this.landmarkV('waist'))[2]
        - this.point(0.5, this.landmarkV('waist'))[2],
      thighGirth: 2 * Math.PI * this.legs.thighR,
      kneeGirth: 2 * Math.PI * this.legs.kneeR,
      // measured off the legs, not off a ring: there is no knee ring any more
      acrossKnees: this.legSpanAt(this.heights.knee).widthCm,
      bustProjection: this.bustProjection,
      // --- the arm. Three rows, and the reason they are here is `measure()`'s
      // whole purpose: a measurement the body cannot be asked to report back is
      // unverified by construction (todos/arms-spec.md section 4.4 item 3).
      // Until 2026-11-29 not one arm dimension was in this table.
      //
      // M14, the shoulder seam: the surface arc at the side of the body from
      // the shoulder joint up to the nape's ring. It is DERIVED here, not
      // asked -- `backWidth` and `shoulderSlope` decide it between them -- so
      // this row is what makes the consequence readable before anything tries
      // to make it settable.
      shoulderLength: this.arcLength(0.25, this.shoulderJointV(), NAPE_V),
      // T2 and T5 need a number, and this is it: how high the shoulder point
      // actually sits. It is read off the surface, so it carries the shrug and
      // the scapular share of an arm raise without either being echoed back.
      shoulderHeight: st.shoulder[1],
      // M17 round trip: the capsule's radius came from the girth, so this says
      // only that nothing mangled it on the way. `thighGirth` above is the
      // same shape of check.
      upperArmGirth: 2 * Math.PI * (this.M.upperArmGirth / (2 * Math.PI)),
      // M16 and M15, re-measured off the chain rather than echoed back: the
      // distance shoulder-to-elbow, and the path along the arm to the wrist.
      // With the elbow straight the second equals `shoulderToWrist`; bend it
      // and the path stays while the straight-line distance shortens, which is
      // the difference that makes this a measurement and not a copy.
      shoulderToElbow: dist(st.shoulder, st.elbow),
      armLength: dist(st.shoulder, st.elbow) + dist(st.elbow, st.wrist),
      // The girth profile's four stations, read off the capsule radii.
      elbowGirth: 2 * Math.PI * upperArm.rB,
      forearmGirth: 2 * Math.PI * forearm.rA,
      wristGirth: 2 * Math.PI * forearm.rB,
    };
  }

  // ------------------------------------------------------------------- arms
  //
  // The torso stays a clean (u,v) tube -- everything downstream depends on that
  // -- and the arms are added as separate jointed primitives that take part in
  // collision and define the armscye. A full skinned rig would buy animation
  // this project has no use for; what it needs from arms is an armhole and the
  // ability to raise them and see what binds.

  /**
   * The two legs, as tapered capsules hinged at the hip.
   *
   * Same treatment as the arms: the garment surface stays the standing
   * envelope, and the limbs move through it. A skirt that fits standing is not
   * the question -- whether you can sit down or take a stride in it is.
   */
  legSegments() {
    const M = this.M;
    const half = this.legs.spacing / 2;
    const L = M.waistToKnee - M.crotchDepth;
    const spread = (M.legSpread * Math.PI) / 180;
    const fwd = (M.legForward * Math.PI) / 180;
    const stride = (M.stride * Math.PI) / 180;
    return [-1, 1].map((side) => {
      // the left leg strides forward, the right one back
      const flex = fwd + (side < 0 ? stride : -stride);
      const d = norm([
        side * Math.sin(spread) * Math.cos(flex),
        -Math.cos(spread) * Math.cos(flex),
        Math.sin(flex),
      ]);
      const a = [side * half, this.heights.crotch, 0];
      return { side, a, b: add(a, mul(d, L)), rA: this.legs.thighR,
        rB: this.legs.kneeR, dir: d };
    });
  }

  /**
   * How much room the legs need at a given height: the convex hull of their two
   * cross sections there.
   *
   * This is the number a skirt lives or dies by. A hem narrower than this
   * perimeter cannot be walked or sat in, however well it fits standing, and it
   * is why tight skirts get a vent.
   */
  legSpanAt(y) {
    const pts = [];
    let nearHorizontal = false;
    for (const seg of this.legSegments()) {
      const ab = sub(seg.b, seg.a);
      // A horizontal plane cuts a tilted cylinder in an ELLIPSE: semi-minor is
      // the radius, semi-major is radius / |cos(tilt)|. The first version
      // instead gathered every circle within a vertical window of the plane,
      // which quietly inflated the radius by the taper across that window and
      // reported a leg fatter than the envelope that contains it.
      if (Math.abs(ab[1]) < 1e-6) continue;              // leg is horizontal
      let t = (y - seg.a[1]) / ab[1];
      // the hem sits at the knee landmark, and a leg tilted even slightly ends
      // a few millimetres short of it, so allow a little slack at both ends
      if (t < -0.03 || t > 1.03) continue;                // the plane misses it
      t = clamp(t, 0, 1);
      const c = add(seg.a, mul(ab, t));
      const r = seg.rA + (seg.rB - seg.rA) * t;
      const dl = len(ab);
      const cosA = Math.abs(ab[1]) / (dl || 1);          // tilt from vertical
      // Past about 70 degrees from vertical the plane slices the thigh along
      // its LENGTH, and the resulting hull is not a girth any garment has to
      // pass over -- a skirt drapes across a seated lap, it does not thread
      // over it. Report it rather than returning a number that looks like one.
      if (cosA < 0.34) { nearHorizontal = true; continue; }
      const major = r / cosA;
      // the major axis lies along the horizontal projection of the leg's axis
      const hx = ab[0], hz = ab[2];
      const hl = Math.hypot(hx, hz);
      const ux = hl > 1e-9 ? hx / hl : 1, uz = hl > 1e-9 ? hz / hl : 0;
      for (let k = 0; k < 48; k++) {
        const th = (k / 48) * Math.PI * 2;
        const e = major * Math.cos(th), f = r * Math.sin(th);
        pts.push([c[0] + e * ux - f * uz, c[2] + e * uz + f * ux]);
      }
    }
    if (pts.length < 3) {
      return { perimeterCm: 0, widthCm: 0, depthCm: 0, hull: [], nearHorizontal };
    }
    const hull = convexHull2(pts);
    let per = 0;
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i], b = hull[(i + 1) % hull.length];
      per += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    const xs = hull.map((q) => q[0]), zs = hull.map((q) => q[1]);
    return {
      perimeterCm: per,
      widthCm: Math.max(...xs) - Math.min(...xs),
      depthCm: Math.max(...zs) - Math.min(...zs),
      hull,
      nearHorizontal,
    };
  }

  /**
   * Compare what the legs need against what a garment offers, at every height
   * it covers. The binding point is rarely the hem: stride and the knee rises,
   * so the hem may clear nothing at all while the thigh is jammed.
   *
   * `offeredAt(y)` returns the garment's circumference at that height, usually
   * taken from the body it was cut for.
   */
  clearanceProfile(offeredAt, yLo, yHi, step = 2) {
    const rows = [];
    let skipped = 0;
    for (let y = yLo; y <= yHi + 1e-9; y += step) {
      const span = this.legSpanAt(y);
      if (span.nearHorizontal) { skipped++; continue; }
      const need = span.perimeterCm;
      if (need <= 0) continue;
      const have = offeredAt(y);
      rows.push({ y, needCm: need, haveCm: have, spareCm: have - need });
    }
    const worst = rows.reduce((a, r) => (a === null || r.spareCm < a.spareCm ? r : a), null);
    return { rows, worst, skippedNearHorizontal: skipped };
  }

  /** Distance from p to the nearer leg, with its closest point and normal. */
  closestLeg(p) {
    let best = null;
    for (const seg of this.legSegments()) {
      const ab = sub(seg.b, seg.a);
      const t = clamp(dot(sub(p, seg.a), ab) / (dot(ab, ab) || 1), 0, 1);
      const q = add(seg.a, mul(ab, t));
      const r = seg.rA + (seg.rB - seg.rA) * t;
      const d = dist(p, q);
      const signed = d - r;
      if (!best || signed < best.signed) {
        const n = d > 1e-6 ? mul(sub(p, q), 1 / d) : [seg.side, 0, 0];
        best = { point: add(q, mul(n, r)), normal: n, signed, seg, t };
      }
    }
    return best;
  }

  /** The crotch point: where the two legs meet, at the top of the inseam. */
  crotchPoint() {
    return [0, this.heights.crotch, -this.legs.thighR * 0.15];
  }

  /**
   * Triangle mesh for the legs. Below the crotch these ARE the body, so they
   * get a closed cap at the knee rather than an open tube end.
   */
  legMesh({ radial = 26, along = 14 } = {}) {
    const positions = [], normals = [], indices = [];
    for (const seg of this.legSegments()) {
      const base = positions.length / 3;
      const d = seg.dir;
      const up = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const e1 = norm(cross(up, d)), e2 = cross(d, e1);
      for (let j = 0; j <= along; j++) {
        const t = j / along;
        const c = add(seg.a, mul(sub(seg.b, seg.a), t));
        const r = seg.rA + (seg.rB - seg.rA) * t;
        for (let i = 0; i <= radial; i++) {
          const th = (i / radial) * Math.PI * 2;
          const n = add(mul(e1, Math.cos(th)), mul(e2, Math.sin(th)));
          const p = add(c, mul(n, r));
          positions.push(p[0], p[1], p[2]);
          normals.push(n[0], n[1], n[2]);
        }
      }
      const row = radial + 1;
      for (let j = 0; j < along; j++) for (let i = 0; i < radial; i++) {
        const A = base + j * row + i, B = A + 1, C = A + row, D = C + 1;
        indices.push(A, C, B, B, C, D);
      }
      // cap the knee end
      const capC = positions.length / 3;
      positions.push(seg.b[0], seg.b[1], seg.b[2]);
      normals.push(d[0], d[1], d[2]);
      const lastRow = base + along * row;
      for (let i = 0; i < radial; i++) indices.push(capC, lastRow + i + 1, lastRow + i);
    }
    return { positions, normals, indices, uvs: null };
  }

  /**
   * Shoulder joint centres, left and right, TAKEN FROM THE SURFACE.
   *
   * They used to be computed from the undeformed measurements --
   * `x = +-(backWidth * 1.12 / 2 - 1.2)`, `z = 0`, with `shoulderDrop`
   * subtracted by hand -- which meant the arm root could not follow anything
   * `point()` does to the torso afterwards. Measured before the change
   * (`node tools/arms.mjs`, todos/arms-todo.md item 2): the joint sat at
   * (-18.40, 34.50, 0.00) in ALL ELEVEN poses, `rotation` 0 -> 20 degrees moved
   * the shoulder surface 6.32 cm and the joint 0.00, and in two shipped poses
   * -- Slouched and Reach across -- the joint ended up OUTSIDE the body, by
   * 1.23 and 0.03 cm. An arm rooted in air.
   *
   * The surface point at the same (u, v) the armscye walk starts from already
   * carries every one of those fields, so taking the joint from it is both the
   * smaller change and the one that cannot fall behind again. `shoulderDrop` is
   * NOT applied here any more: it reaches the joint through `point()`, and
   * subtracting it a second time would double-count it.
   */
  /**
   * How far the shoulder girdle may be lifted before the surface folds, down
   * and up, in cm.
   *
   * MEASURED, not chosen: the side meridian stops being monotone in y between
   * +1.25 and +1.50 cm of lift, and between -6 and -8, on the default body
   * (2026-11-29). Both are close to 0.58 of the gap the lift has to live in --
   * 2.14 cm from the shoulder ring up to the neck, 10.0 cm down to the chest
   * -- so the limit is a fraction of that gap, and 0.55 leaves a margin. A
   * non-monotone meridian is not merely ugly: `vOfY` inverts y to v and needs
   * monotonicity to mean anything.
   *
   * THE CEILING IS LOW, AND THAT IS THE FINDING. A real shoulder shrugs
   * several centimetres; this one manages 1.2, because a (u,v) tube has only
   * 2.14 cm between the shoulder ring and the neck ring to do it in. That is
   * the branch-point weakness the tree records under "The two rings that are
   * not girth-driven are the two places the body branches", and an argument
   * for the swept-ring direction rather than a bug to tune away.
   */
  shoulderLiftLimit() {
    const F = 0.55;
    return [-F * (this.heights.shoulder - this.heights.chest),
      F * (this.heights.neck - this.heights.shoulder)];
  }

  /**
   * The v the shoulder joint sits at. Shared, so that `measure()` reads the
   * shoulder seam to the same point the arm actually hangs from -- a
   * re-measurement that used its own idea of where the shoulder is would be
   * measuring something the body does not have.
   */
  shoulderJointV() {
    const vS = this.landmarkV('shoulder'), vN = this.landmarkV('neck');
    return vS + SHOULDER_JOINT_V * (vN - vS);
  }

  shoulderJoints() {
    // A FIXED PARAMETRIC POSITION, not a height. The first version of this
    // took `vOfY(heights.shoulder - 1.5 * hf)`, and that drifts: `yj` is
    // 34.50 cm in every pose, but the v it maps to is 0.7969 at rest and
    // 0.8279 slouched, because Round Shoulders brings the neck ring down by
    // 1.2 cm and the same height is then a different fraction of a compressed
    // stack. In the sharp shoulder-to-neck taper that moved the joint 5 cm
    // inboard and opened the armscye from 41 cm to 74 (measured, 2026-11-29).
    const v = this.shoulderJointV();
    // u = 0.25 is the -x side, which is side -1. The armscye walk starts from
    // exactly this (u, v), so the two cannot disagree about where the arm meets
    // the torso.
    return [-1, 1].map((side) => ({ side, p: this.point(side < 0 ? 0.25 : 0.75, v) }));
  }

  /**
   * The arm, as a chain of tapered capsules: upper arm, then the forearm in
   * two, so the girth profile a real arm has can be expressed at all.
   *
   * Reading from the hand towards the shoulder the circumference rises to a
   * maximum before the elbow, dips AT the elbow, then rises again to the
   * biceps. One capsule of constant radius cannot say that, and nor can two:
   * the forearm's own maximum sits between the wrist and the elbow, so it
   * needs a station of its own. Hence three segments and four stations --
   * wrist, forearm, elbow, shoulder -- each from its own measurement.
   *
   * `shoulderToWrist` (M15) is taken with the arm BENT, which is what puts a
   * sleeve's ease into the measurement itself. Used here as a straight-arm
   * length it is therefore slightly long; that is a known and recorded
   * approximation (todos/arms-spec.md section 7b), not an oversight, and it is
   * the reason the forearm length is derived by subtraction rather than asked.
   */
  armSegments() {
    const M = this.M;
    const g = (cm) => cm / (2 * Math.PI);
    const rShoulder = g(M.upperArmGirth), rElbow = g(M.elbowGirth);
    const rForearm = g(M.forearmGirth), rWrist = g(M.wristGirth);
    const L1 = M.shoulderToElbow;
    const L2 = Math.max(1, M.shoulderToWrist - M.shoulderToElbow);
    // The forearm's fullest part sits near the elbow, not midway: a quarter of
    // the way down is where the belly of the muscle is.
    const FOREARM_MAX_AT = 0.25;
    const raise = (M.armRaise * Math.PI) / 180;
    const fwd = (M.armForward * Math.PI) / 180;
    const flex = ((M.elbowFlex || 0) * Math.PI) / 180;
    const out = [];
    for (const { side, p } of this.shoulderJoints()) {
      const d1 = norm([
        side * Math.sin(raise) * Math.cos(fwd),
        -Math.cos(raise),
        Math.sin(fwd),
      ]);
      const elbow = add(p, mul(d1, L1));
      // The elbow is a hinge, and its axis is roughly medio-lateral, so the
      // forearm swings FORWARD out of the upper arm's line. Build that
      // direction by taking the part of +z perpendicular to the upper arm,
      // which degenerates only when the arm already points along z -- and then
      // -y serves instead.
      let f = sub([0, 0, 1], mul(d1, dot(d1, [0, 0, 1])));
      if (len(f) < 1e-6) f = sub([0, -1, 0], mul(d1, dot(d1, [0, -1, 0])));
      f = norm(f);
      const d2 = norm(add(mul(d1, Math.cos(flex)), mul(f, Math.sin(flex))));
      const mid = add(elbow, mul(d2, L2 * FOREARM_MAX_AT));
      const wrist = add(elbow, mul(d2, L2));
      out.push({ side, part: 'upperArm', a: p, b: elbow,
        rA: rShoulder, rB: rElbow, dir: d1 });
      out.push({ side, part: 'forearmUpper', a: elbow, b: mid,
        rA: rElbow, rB: rForearm, dir: d2 });
      out.push({ side, part: 'forearmLower', a: mid, b: wrist,
        rA: rForearm, rB: rWrist, dir: d2 });
    }
    return out;
  }

  /** Where the elbow and the wrist are, which `measure()` and the tools want. */
  armStations(side = -1) {
    const segs = this.armSegments().filter((q) => q.side === side);
    const upper = segs.find((q) => q.part === 'upperArm');
    const lower = segs.find((q) => q.part === 'forearmLower');
    return { shoulder: upper.a, elbow: upper.b, wrist: lower.b };
  }

  /** Distance from p to the arm capsules, with the closest point and normal. */
  closestArm(p) {
    let best = null;
    for (const seg of this.armSegments()) {
      const ab = sub(seg.b, seg.a);
      const t = clamp(dot(sub(p, seg.a), ab) / (dot(ab, ab) || 1), 0, 1);
      const q = add(seg.a, mul(ab, t));
      const r = seg.rA + (seg.rB - seg.rA) * t;
      const d = dist(p, q);
      const signed = d - r;
      if (!best || signed < best.signed) {
        const n = d > 1e-6 ? mul(sub(p, q), 1 / d) : [seg.side, 0, 0];
        best = { point: add(q, mul(n, r)), normal: n, signed, seg, t };
      }
    }
    return best;
  }

  /**
   * The armscye: the closed curve on the torso where the arm meets it.
   *
   * Found by walking the torso surface and keeping the points that sit within
   * `margin` of the arm capsule -- the arm root carves its own hole, so the
   * shape responds to shoulder slope, back width and arm pose, instead of being
   * a drawn oval that has to be redrawn whenever the body changes.
   */
  armscye(side = -1, { margin = 1.0, samples = 220 } = {}) {
    // The UPPER arm carves the armhole; the forearm is nowhere near the torso
    // unless the elbow is bent right up, and letting it vote would make the
    // armscye depend on `elbowFlex`, which an armhole does not.
    const seg = this.armSegments().find((s2) => s2.side === side && s2.part === 'upperArm');
    if (!seg) return [];
    const inside = (u, v) => {
      const p = this.point(u, v);
      const ab = sub(seg.b, seg.a);
      const t = clamp(dot(sub(p, seg.a), ab) / (dot(ab, ab) || 1), 0, 1);
      const r = seg.rA + (seg.rB - seg.rA) * t;
      return dist(p, add(seg.a, mul(ab, t))) - r < margin;
    };
    // march a ring of directions out from the joint's (u,v) and find the edge
    const vJ = this.vOfY(seg.a[1]);
    let uJ = 0.25 * (side < 0 ? 1 : -1);
    if (uJ < 0) uJ += 1;
    const loop = [];
    for (let k = 0; k < samples; k++) {
      const th = (k / samples) * Math.PI * 2;
      const du = Math.cos(th) * 0.0025, dv = Math.sin(th) * 0.004;
      let lo = 0, hi = 60;
      if (!inside(uJ, vJ)) return [];           // the arm does not reach the torso
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (inside((uJ + du * mid + 1) % 1, clamp(vJ + dv * mid, 0, 1))) lo = mid; else hi = mid;
      }
      const u = (uJ + du * lo + 1) % 1, v = clamp(vJ + dv * lo, 0, 1);
      loop.push({ u, v, p: this.point(u, v) });
    }
    return loop;
  }

  /**
   * Triangle mesh for the arms, for display: a tapered tube per segment, with
   * a rounded cap at the shoulder and at the wrist only. The joints between
   * segments are NOT capped -- they share a radius, so the tubes meet flush
   * and a cap there would be a bulge at the elbow.
   */
  armMesh({ radial = 20, along = 10 } = {}) {
    const positions = [], normals = [], indices = [];
    const segs = this.armSegments();
    for (const seg of segs) {
      const d = seg.dir;
      const up = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const e1 = norm(cross(up, d)), e2 = cross(d, e1);
      const base = positions.length / 3;
      const L = len(sub(seg.b, seg.a));
      const capA = seg.part === 'upperArm' ? seg.rA : 0;
      const capB = seg.part === 'forearmLower' ? seg.rB : 0;
      const total = L + capA + capB;
      for (let j = 0; j <= along; j++) {
        const sAlong = (j / along) * total - capA;        // -capA .. L+capB
        let rad;
        const t = clamp(sAlong / (L || 1), 0, 1);
        const rHere = seg.rA + (seg.rB - seg.rA) * t;
        if (sAlong < 0) {
          rad = seg.rA * Math.sqrt(Math.max(0, 1 - (sAlong / seg.rA) ** 2));
        }
        else if (sAlong > L) {
          const o = (sAlong - L) / (seg.rB || 1);
          rad = seg.rB * Math.sqrt(Math.max(0, 1 - o * o));
        }
        else {
          rad = rHere;
        }
        const c = add(seg.a, mul(d, sAlong));
        for (let i = 0; i <= radial; i++) {
          const th = (i / radial) * Math.PI * 2;
          const n = add(mul(e1, Math.cos(th)), mul(e2, Math.sin(th)));
          const q = add(c, mul(n, rad));
          positions.push(q[0], q[1], q[2]);
          const axial = sAlong < 0 ? sAlong : (sAlong > L ? sAlong - L : 0);
          const nn = norm(add(mul(n, Math.max(rad, 1e-6)), mul(d, axial)));
          normals.push(nn[0], nn[1], nn[2]);
        }
      }
      const row = radial + 1;
      for (let j = 0; j < along; j++) for (let i = 0; i < radial; i++) {
        const A = base + j * row + i, B = A + 1, C = A + row, D = C + 1;
        indices.push(A, C, B, B, C, D);
      }
    }
    return { positions, normals, indices, uvs: null };
  }

  // ---------------------------------------------------------------- queries

  _ensureSamples(nu = 144, nv = 96, cell = 3.0) {
    if (this._samples) return;
    const pts = [], nrm = [], uv = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) {
      const u = i / nu, v = j / nv;
      pts.push(this.point(u, v));
      nrm.push(this.normal(u, v));
      uv.push([u, v]);
    }
    const hash = new Map();
    const key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    pts.forEach((p, i) => {
      const k = key(p[0], p[1], p[2]);
      if (!hash.has(k)) hash.set(k, []);
      hash.get(k).push(i);
    });
    this._samples = { pts, nrm, uv };
    this._hash = { hash, cell, key };
  }

  closestPoint(p) {
    this._ensureSamples();
    const { pts, nrm, uv } = this._samples;
    const { hash, cell } = this._hash;
    let best = -1, bestD2 = Infinity;
    for (let r = 1; r <= 6 && best < 0; r++) {
      const cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell), cz = Math.floor(p[2] / cell);
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        if (r > 1 && Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) < r) continue;
        const bucket = hash.get(`${cx + i},${cy + j},${cz + k}`);
        if (!bucket) continue;
        for (const idx of bucket) {
          const q = pts[idx];
          const d2 = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
          if (d2 < bestD2) { bestD2 = d2; best = idx; }
        }
      }
    }
    if (best < 0) {
      for (let idx = 0; idx < pts.length; idx++) {
        const q = pts[idx];
        const d2 = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
        if (d2 < bestD2) { bestD2 = d2; best = idx; }
      }
    }
    const q = pts[best], nq = nrm[best];
    return { point: q, normal: nq, uv: uv[best], dist: Math.sqrt(bestD2), signed: dot(sub(p, q), nq) };
  }

  closestOnOffset(p, ease = 0.6) {
    const c = this.closestPoint(p);
    let best = { point: add(c.point, mul(c.normal, ease)), normal: c.normal,
      uv: c.uv, signed: c.signed - ease };
    if (this.includeArms) {
      // a garment cannot pass through an arm either
      const a = this.closestArm(p);
      if (a && a.signed - ease < best.signed) {
        best = { point: add(a.point, mul(a.normal, ease)), normal: a.normal,
          uv: c.uv, signed: a.signed - ease, onArm: true };
      }
    }
    if (this.includeLegs) {
      const l = this.closestLeg(p);
      if (l && l.signed - ease < best.signed) {
        best = { point: add(l.point, mul(l.normal, ease)), normal: l.normal,
          uv: c.uv, signed: l.signed - ease, onLeg: true };
      }
    }
    return best;
  }
}
