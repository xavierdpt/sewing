// The joining engine: a static, physics-free kinematic assembly of library
// tiles.
//
// SUPERSEDED PREMISE (2026-11-26). The standard-triangle library -- 3-4-5 right,
// isoceles, equilateral -- was the project's initial idea, and the project has
// deviated from it: garments are now drafted as cloth pattern pieces, edited on
// the cutting table, sewn and draped. If a bug, a failing test or an obstacle to
// a new feature points at this code, the first hypothesis is that it is old code
// no longer contributing to the project, and the fix may be to retire it rather
// than to repair it. ALWAYS CHECK THAT WITH THE USER FIRST: this is a hypothesis
// about the project's direction, not a fact about the code, and nobody has
// measured what still depends on it. See CLAUDE.md rule 10 and the knowledge-tree
// node "The standard-triangle library is retired".
//
// You never give a tile a position. You give it a RELATION: "take this edge of
// the existing shell, attach tile X to it, with its side of matching length on
// that edge, folded by phi degrees out of the neighbouring tile's plane".
// Because the tile's three side lengths are fixed, that relation determines the
// new vertex exactly -- the third vertex lies on a circle about the shared edge,
// and phi picks the point on it. One tile, one degree of freedom, which is the
// rigidity result of docs/01-geometry.md section 4 made operational.
//
// Vertices are welded on contact (within `weldTol`), which is how the shell
// closes up and how angle defect starts accumulating at a vertex.

import {
  sub, add, mul, dot, cross, norm, len, dist, cp, DEG, RAD, clamp,
} from './geom.js';

const ekey = (i, j) => (i < j ? `${i}_${j}` : `${j}_${i}`);

export class Assembly {
  /** @param {object} opts  u = module size in cm; weldTol in cm */
  constructor({ u = 2.0, weldTol = 0.45 } = {}) {
    this.u = u;
    this.weldTol = weldTol;
    this.verts = [];        // [x,y,z]
    this.pinned = [];       // bool per vertex
    this.tiles = [];        // { label, v:[i,j,k], sides:[cm,cm,cm] }
    this.edges = new Map(); // ekey -> { a, b, target, tiles:[tileIndex,...] }
  }

  // ------------------------------------------------------------- primitives

  addVertex(p) {
    for (let i = 0; i < this.verts.length; i++) {
      if (dist(this.verts[i], p) <= this.weldTol) return i;   // weld
    }
    this.verts.push(cp(p));
    this.pinned.push(false);
    return this.verts.length - 1;
  }

  findVertex(p, tol = this.weldTol) {
    for (let i = 0; i < this.verts.length; i++) if (dist(this.verts[i], p) <= tol) return i;
    return -1;
  }

  /**
   * Register a triangle, with its three side lengths measured from its own
   * vertices by the caller. Side i is opposite vertex i.
   *
   * This used to be the exception -- `addTile` took the lengths from the
   * standard-triangle library, and this was "what a sewn PATTERN needs, since
   * its triangles came off a flat panel". The library is gone
   * (tile-library-todo.md item 3) and every triangle in the project now comes
   * from a measurement: a drafted panel, or the grid in `buildGridShell`.
   */
  addRawTile(v, sides, label = 'raw') {
    const idx = this.tiles.length;
    this.tiles.push({ label, v: [...v], sides: [...sides] });
    const pairs = [[v[1], v[2], sides[0]], [v[2], v[0], sides[1]], [v[0], v[1], sides[2]]];
    for (const [a, b, target] of pairs) {
      const k = ekey(a, b);
      let e = this.edges.get(k);
      if (!e) {
        e = { a: Math.min(a, b), b: Math.max(a, b), target, targets: [target], tiles: [] };
        this.edges.set(k, e);
      } else {
        e.targets.push(target);
        e.target = e.targets.reduce((x, y) => x + y, 0) / e.targets.length;
        e.conflict = Math.max(...e.targets) - Math.min(...e.targets);
      }
      e.tiles.push(idx);
    }
    return idx;
  }

  boundaryEdges() {
    return [...this.edges.values()].filter((e) => e.tiles.length === 1);
  }

  /** The vertex of `tileIndex` that is not on edge (a,b). */
  oppositeVertex(tileIndex, a, b) {
    return this.tiles[tileIndex].v.find((x) => x !== a && x !== b);
  }

  /**
   * Angle sum at each vertex, from the triangles' ACTUAL corner angles.
   *
   * There used to be a `nominal` option that read the library tile's ideal
   * angles instead, to separate the surface's own curvature from the error the
   * quantiser left behind. Both the library and the quantiser are gone
   * (tile-library-todo.md item 3), and a grid triangle is the size it came out,
   * so there is no second set of angles to compare against.
   */
  angleSums() {
    const sums = new Array(this.verts.length).fill(0);
    const counts = new Array(this.verts.length).fill(0);
    for (const tl of this.tiles) {
      const P = tl.v.map((i) => this.verts[i]);
      const L = [dist(P[1], P[2]), dist(P[2], P[0]), dist(P[0], P[1])];
      const ang = [0, 1, 2].map((i) => {
        const a = L[i], b = L[(i + 1) % 3], c = L[(i + 2) % 3];
        const x = (b * b + c * c - a * a) / (2 * b * c);
        return Math.acos(x < -1 ? -1 : x > 1 ? 1 : x);
      });
      for (let i = 0; i < 3; i++) { sums[tl.v[i]] += ang[i]; counts[tl.v[i]]++; }
    }
    return { sums, counts };
  }

  /** Which vertices are interior (every incident edge has two tiles)? */
  interiorFlags() {
    const flag = new Array(this.verts.length).fill(true);
    for (const e of this.edges.values()) {
      if (e.tiles.length < 2) { flag[e.a] = false; flag[e.b] = false; }
    }
    return flag;
  }

  /**
   * Discrete Gaussian curvature K(v) = 2*pi - sum(theta), in degrees.
   * Only meaningful at interior vertices; boundary vertices get null.
   */
  angleDefects(opts = {}) {
    const { sums } = this.angleSums(opts);
    const interior = this.interiorFlags();
    return sums.map((s, i) => (interior[i] ? (2 * Math.PI - s) * DEG : null));
  }

  /** Edge strain: (actual - target) / target, per edge. */
  edgeStrains() {
    const out = [];
    for (const e of this.edges.values()) {
      const L = dist(this.verts[e.a], this.verts[e.b]);
      out.push({ e, L, strain: (L - e.target) / e.target });
    }
    return out;
  }

  stats(surface = null, ease = 0.6) {
    const strains = this.edgeStrains();
    const absS = strains.map((s) => Math.abs(s.strain));
    const defects = this.angleDefects().filter((d) => d !== null);
    const s = {
      tiles: this.tiles.length,
      vertices: this.verts.length,
      edges: this.edges.size,
      boundaryEdges: this.boundaryEdges().length,
      interiorVertices: defects.length,
      dof: 3 * this.verts.length - this.edges.size - 6,
      // Always from the geometry. A library tile used to report its NOMINAL
      // area here, which is not the area of the triangle on screen.
      areaCm2: this.tiles.reduce((a, t) => {
        const P = t.v.map((i) => this.verts[i]);
        return a + 0.5 * len(cross(sub(P[1], P[0]), sub(P[2], P[0])));
      }, 0),
      seamLengthCm: [...this.edges.values()].reduce((a, e) => a + e.target, 0),
      conflictEdges: [...this.edges.values()].filter((e) => (e.conflict || 0) > 1e-6).length,
      maxConflictCm: Math.max(0, ...[...this.edges.values()].map((e) => e.conflict || 0)),
      maxStrain: absS.length ? Math.max(...absS) : 0,
      rmsStrain: absS.length ? Math.sqrt(absS.reduce((a, x) => a + x * x, 0) / absS.length) : 0,
      meanAbsDefectDeg: defects.length ? defects.reduce((a, d) => a + Math.abs(d), 0) / defects.length : 0,
      totalDefectDeg: defects.reduce((a, d) => a + d, 0),
    };
    if (surface) {
      let sum = 0, max = 0, worstInside = 0;
      for (const p of this.verts) {
        const c = surface.closestOnOffset(p, ease);
        const d = Math.abs(c.signed);
        sum += d * d; if (d > max) max = d;
        if (c.signed < worstInside) worstInside = c.signed;
      }
      s.rmsFitCm = Math.sqrt(sum / Math.max(1, this.verts.length));
      s.maxFitCm = max;
      s.deepestPenetrationCm = -worstInside;
    }
    return s;
  }

  // ---------------------------------------------------------------- exports

  toOBJ(comment = '') {
    // Said "triangulated bodice shell ... module u = N cm", which named the
    // tile library's module on a mesh that is usually a sewn garment. The
    // library went 2026-11-28; `u` survives as the Assembly's cell size and is
    // reported as that (todos/tile-library-spec.md, hold H2).
    const L = [`# ${comment || 'triangulated mesh'}`,
      `# ${this.tiles.length} triangles, ${this.verts.length} vertices;`
      + ` cell size u = ${this.u} cm`];
    for (const p of this.verts) L.push(`v ${p[0].toFixed(4)} ${p[1].toFixed(4)} ${p[2].toFixed(4)}`);
    for (const t of this.tiles) {
      L.push(`g ${t.label || 'raw'}`, `f ${t.v[0] + 1} ${t.v[1] + 1} ${t.v[2] + 1}`);
    }
    return L.join('\n') + '\n';
  }

  toJSON() {
    return JSON.stringify({
      u: this.u,
      verts: this.verts,
      tiles: this.tiles.map((t) => ({ label: t.label, sides: t.sides, v: t.v })),
    });
  }

  /**
   * A file written before the tile library went (tile-library-todo.md item 3)
   * carries `tileId` and no `sides`, because the lengths lived in the library.
   * It still reads: the vertices are in the file, so the sides are measurable
   * from them, which is what an edge target means now in any case. `tileId` is
   * accepted and ignored rather than the format changing under files that
   * already exist (the spec's §6 H3).
   */
  static fromJSON(s) {
    const o = typeof s === 'string' ? JSON.parse(s) : s;
    const a = new Assembly({ u: o.u });
    a.verts = o.verts.map(cp);
    a.pinned = o.verts.map(() => false);
    for (const t of o.tiles) {
      let sides = t.sides;
      if (!sides) {
        const P = t.v.map((i) => a.verts[i]);
        sides = [dist(P[1], P[2]), dist(P[2], P[0]), dist(P[0], P[1])];
      }
      a.addRawTile(t.v, sides, t.label || 'raw');
    }
    return a;
  }
}

export { ekey };
