// Building a quad grid on a surface, split into triangles.
//
// `u` sizes the cells -- about 4u wide by 3u tall -- unless `cols` and `rows`
// are given outright, which is what the pattern path does. It is the one thing
// left of the standard-triangle library this file used to serve: that library,
// `bestTile`, `quantize` and `growOntoSurface` were removed by
// tile-library-todo.md item 3, and the triangles now keep the size they come
// out at instead of snapping to a catalogue.

import { sub, add, mul, dot, cross, norm, len, dist } from './geom.js';
import { Assembly } from './assembly.js';
import { ekey } from './assembly.js';

/**
 * Lay a (cols x rows) grid in the surface's (u,v) domain, push it out to the
 * ease offset, split every cell into two triangles, and register each triangle
 * at the size it actually came out, tagged with the grid cell it came from.
 *
 * The grid wraps in u (a closed tube) unless `wrap` is false, in which case it
 * is an open panel from uLo to uHi -- which is what you want for a front bodice.
 */
export function buildGridShell(surface, {
  u = 2.0, cols = null, rows = null, vLo = 0.02, vHi = 0.98,
  uLo = 0, uHi = 1, wrap = true, ease = 0.6,
} = {}) {
  // Size the grid so cells are about 4u wide by 3u tall, in real centimetres.
  // Mean girth across the band, not the mid slice: a bodice is much wider at
  // the bust than at the waist and a single slice mis-sizes the grid.
  let girth = 0;
  const NS = 7;
  for (let k = 0; k < NS; k++) girth += surface.girthAt(vLo + (vHi - vLo) * (k + 0.5) / NS);
  girth = (girth / NS) * (wrap ? 1 : (uHi - uLo));
  const height = len(sub(surface.point(uLo, vHi), surface.point(uLo, vLo)));
  cols = cols || Math.max(4, Math.round(girth / (4 * u)));
  rows = rows || Math.max(2, Math.round(height / (3 * u)));

  const asm = new Assembly({ u, weldTol: Math.min(0.45, 0.25 * u) });
  // Where on the body each vertex came from. Carried into the pattern as a
  // placement hint, so a pattern can later be offered up to a DIFFERENT body
  // in the right place -- which is what balance marks do on a paper pattern.
  asm.gridUV = [];
  const grid = [];                      // grid[j][i] -> vertex index
  const nU = wrap ? cols : cols + 1;
  for (let j = 0; j <= rows; j++) {
    const row = [];
    const v = vLo + (vHi - vLo) * (j / rows);
    for (let i = 0; i < nU; i++) {
      const uu = uLo + (uHi - uLo) * (i / cols);
      const c = surface.closestOnOffset(surface.point(uu % 1, v), ease);
      const vi = asm.addVertex(c.point);
      asm.gridUV[vi] = [uu % 1, v];
      row.push(vi);
    }
    grid.push(row);
  }

  // Split each cell. Alternate the diagonal so the tiling is not biased, which
  // also keeps vertex degrees near 6.
  const quads = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const i2 = wrap ? (i + 1) % nU : i + 1;
      const a = grid[j][i], b = grid[j][i2], c = grid[j + 1][i], d = grid[j + 1][i2];
      // remember which grid cell each triangle came from: panels.js uses it to
      // cut the shell into vertical strips (gores), which is the only panel
      // shape that flattens without self-overlap on a doubly curved body
      const cell = { i, j };
      if ((i + j) % 2 === 0) quads.push({ tri: [a, b, d], cell }, { tri: [a, d, c], cell });
      else quads.push({ tri: [a, b, c], cell }, { tri: [b, d, c], cell });
    }
  }

  for (const { tri, cell } of quads) {
    if (new Set(tri).size < 3) continue;                 // degenerate after welding
    const P = tri.map((i) => asm.verts[i]);
    const sides = [dist(P[1], P[2]), dist(P[2], P[0]), dist(P[0], P[1])];
    // The triangle keeps the size it actually has, so the grid is born
    // unstrained. It used to snap to the nearest library tile and register that
    // tile's NOMINAL side lengths instead, which is why a freshly built shell
    // read 12.1 % seam strain (tile-library-todo.md item 2).
    const ti = asm.addRawTile(tri, sides, 'grid');
    asm.tiles[ti].cell = cell;
  }
  asm.meta = { cols, rows, wrap, ease, girth, height };
  return asm;
}
