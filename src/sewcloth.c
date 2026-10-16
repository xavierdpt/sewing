/* SPDX-License-Identifier: GPL-2.0-or-later
 *
 * The top of the build: everything the public header promises, implemented
 * as far as the middle currently goes.
 *
 * WHAT IS HERE: storage, the integrator, gravity, pinning, and the zero-copy
 * boundary to JS.
 * WHAT IS NOT: springs, the implicit solve, collision. sc_capabilities()
 * reports that honestly rather than letting a caller discover it by watching
 * cloth fall through a body -- which is how this project learned the lesson
 * the first time (docs/11-cloth.md).
 */

#include <stdlib.h>
#include <string.h>
#include "../include/sewcloth.h"
#include <math.h>
#include "kernels.h"

struct ScCloth {
  int n;
  /* Structure of arrays, because the arithmetic wants it that way and
   * nothing here is shared with another program's struct. */
  float *x, *y, *z;
  float *vx, *vy, *vz;
  unsigned char *pinned;

  float gx, gy, gz;
  float mass, tension, damping;

  int nsprings;
  int *pairs;
  float *rest;
  float *fx, *fy, *fz; /* force accumulator, one substep's worth */

  /* Implicit integration. `blocks` is one symmetric 3x3 per spring; the
   * system matrix is never assembled (see kernels.h). The rest are the
   * conjugate gradient's working vectors, allocated once rather than per
   * substep -- a solve happens 60+ times a second. */
  int implicit;
  int cg_iters;      /* iterations the last solve took, for honesty */
  float cg_residual;
  float *blocks;
  float *bx, *by, *bz;
  float *dvx, *dvy, *dvz;
  float *rx, *ry, *rz;
  float *px, *py, *pz;
  float *qx, *qy, *qz;

  /* Colliders, analytic. See the header for what that costs us against the
   * reference. */
  struct ScCollider {
    int kind; /* 0 = plane, 1 = sphere */
    float a, b, c, d;
  } *colliders;
  int ncolliders, ncolliders_cap;
  float thickness, friction;
  int contacts;
  float deepest;

  /* A sampled signed distance field, owned here. */
  float *sdf;
  int sx, sy, sz;
  float sox, soy, soz, sspacing;
  int sample_edges;

  /* Self-collision: a spatial hash rebuilt each substep, plus the adjacency
   * that says which pairs are allowed to be close. */
  int self_on;
  float self_dist;
  int self_hits;
  int *cell_of, *sorted, *cell_start;  /* counting sort, as in the hash below */
  int table;
  int *adj_start, *adj;                /* neighbours of each vertex, from the springs */

  /* Interleaved xyz for the JS side. three.js wants xyzxyz in a
   * BufferGeometry attribute; the solver wants x[] y[] z[]. One pass per
   * read reconciles them, and the POINTER never moves, so the Float32Array
   * view on the JS side is built once and stays valid. */
  float *packed;
};

ScCloth *sc_create(int nverts, const float *positions)
{
  if (nverts <= 0) {
    return NULL;
  }
  ScCloth *c = (ScCloth *)calloc(1, sizeof(ScCloth));
  if (!c) {
    return NULL;
  }
  c->n = nverts;
  c->x = (float *)calloc((size_t)nverts * 9 + 1, sizeof(float));
  if (!c->x) {
    free(c);
    return NULL;
  }
  c->y = c->x + nverts;
  c->z = c->y + nverts;
  c->vx = c->z + nverts;
  c->vy = c->vx + nverts;
  c->vz = c->vy + nverts;
  c->fx = c->vz + nverts;
  c->fy = c->fx + nverts;
  c->fz = c->fy + nverts;
  c->packed = (float *)calloc((size_t)nverts * 3, sizeof(float));
  c->pinned = (unsigned char *)calloc((size_t)nverts, 1);
  if (!c->packed || !c->pinned) {
    sc_destroy(c);
    return NULL;
  }

  for (int i = 0; i < nverts; i++) {
    c->x[i] = positions[i * 3 + 0];
    c->y[i] = positions[i * 3 + 1];
    c->z[i] = positions[i * 3 + 2];
  }

  c->gx = 0.0f;
  c->gy = 0.0f;
  c->gz = -981.0f; /* centimetres, like the rest of this project */
  c->mass = 1.0f;
  c->tension = 15.0f;
  c->damping = 0.999f;
  c->thickness = 0.2f;
  c->friction = 0.2f;
  return c;
}

void sc_destroy(ScCloth *c)
{
  if (!c) {
    return;
  }
  free(c->x);
  free(c->packed);
  free(c->pinned);
  free(c->pairs);
  free(c->rest);
  free(c->blocks);
  free(c->bx);
  free(c->colliders);
  free(c->sdf);
  free(c->cell_of);
  free(c->sorted);
  free(c->cell_start);
  free(c->adj_start);
  free(c->adj);
  free(c);
}

int sc_set_springs(ScCloth *c, int nsprings, const int *pairs)
{
  if (!c || nsprings < 0) {
    return 0;
  }
  free(c->pairs);
  free(c->rest);
  free(c->blocks);
  c->pairs = (int *)malloc((size_t)nsprings * 2 * sizeof(int));
  c->rest = (float *)malloc((size_t)nsprings * sizeof(float));
  c->blocks = (float *)calloc((size_t)(nsprings ? nsprings : 1) * 9, sizeof(float));
  if (!c->pairs || !c->rest || !c->blocks) {
    c->nsprings = 0;
    return 0;
  }
  memcpy(c->pairs, pairs, (size_t)nsprings * 2 * sizeof(int));
  for (int s = 0; s < nsprings; s++) {
    /* Rest length from the cloth as cut, never from a parameter: a spring
     * that disagrees with its own geometry is a pre-stressed garment. */
    c->rest[s] = sc_dist3(c->x, c->y, c->z, pairs[s * 2], pairs[s * 2 + 1]);
  }
  c->nsprings = nsprings;
  return nsprings;
}

void sc_set_pinned(ScCloth *c, int index, int pinned)
{
  if (c && index >= 0 && index < c->n) {
    c->pinned[index] = pinned ? 1 : 0;
  }
}

void sc_set_gravity(ScCloth *c, float gx, float gy, float gz)
{
  if (c) {
    c->gx = gx;
    c->gy = gy;
    c->gz = gz;
  }
}

void sc_set_fabric(ScCloth *c, float mass, float tension, float damping)
{
  if (c) {
    c->mass = mass;
    c->tension = tension;
    c->damping = damping;
  }
}

/* Allocate the conjugate gradient's workspace, once. */
static int cg_alloc(ScCloth *c)
{
  if (c->bx) {
    return 1;
  }
  const size_t n = (size_t)c->n;
  float *pool = (float *)calloc(n * 15, sizeof(float));
  if (!pool) {
    return 0;
  }
  c->bx = pool;        c->by = pool + n;      c->bz = pool + n * 2;
  c->dvx = pool + n * 3;  c->dvy = pool + n * 4;  c->dvz = pool + n * 5;
  c->rx = pool + n * 6;   c->ry = pool + n * 7;   c->rz = pool + n * 8;
  c->px = pool + n * 9;   c->py = pool + n * 10;  c->pz = pool + n * 11;
  c->qx = pool + n * 12;  c->qy = pool + n * 13;  c->qz = pool + n * 14;
  return 1;
}

/* One backward-Euler substep.
 *
 * Builds the right-hand side and the per-spring blocks in a single pass --
 * both need the same u, the same length and the same stiffness, and walking
 * the spring list twice to compute them separately would cost a second pass
 * over memory for nothing. */
static void implicit_substep(ScCloth *c, float h)
{
  const int n = c->n;
  const float k = c->tension;
  const float cdamp = c->tension * 0.02f;
  const size_t fb = sizeof(float) * (size_t)n;

  memset(c->fx, 0, fb); memset(c->fy, 0, fb); memset(c->fz, 0, fb);
  memset(c->bx, 0, fb); memset(c->by, 0, fb); memset(c->bz, 0, fb);

  for (int s = 0; s < c->nsprings; s++) {
    const int i = c->pairs[s * 2], j = c->pairs[s * 2 + 1];
    const float d[3] = {c->x[i] - c->x[j], c->y[i] - c->y[j], c->z[i] - c->z[j]};
    const float len2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    if (len2 < SC_TINY) {
      memset(c->blocks + s * 9, 0, sizeof(float) * 9);
      continue;
    }
    const float len = __builtin_sqrtf(len2);
    const float inv = 1.0f / len;
    const float ux = d[0] * inv, uy = d[1] * inv, uz = d[2] * inv;

    /* the force itself, as the explicit path computes it */
    const float dvx = c->vx[i] - c->vx[j];
    const float dvy = c->vy[i] - c->vy[j];
    const float dvz = c->vz[i] - c->vz[j];
    const float along = dvx * ux + dvy * uy + dvz * uz;
    const float f = -k * (len - c->rest[s]) - cdamp * along;
    c->fx[i] += f * ux; c->fy[i] += f * uy; c->fz[i] += f * uz;
    c->fx[j] -= f * ux; c->fy[j] -= f * uy; c->fz[j] -= f * uz;

    sc_spring_block(c->blocks + s * 9, d, len, c->rest[s], k, cdamp, h);

    /* b += h^2 dF/dx v, the term that distinguishes backward Euler from a
     * merely stiffer explicit step. dF/dx v = -k[g(v - (v.u)u) + (v.u)u]. */
    float g = 1.0f - c->rest[s] * inv;
    if (g < 0.0f) {
      g = 0.0f;
    }
    const float h2k = h * h * k;
    const float cx = -h2k * (g * (dvx - along * ux) + along * ux);
    const float cy = -h2k * (g * (dvy - along * uy) + along * uy);
    const float cz = -h2k * (g * (dvz - along * uz) + along * uz);
    c->bx[i] += cx; c->by[i] += cy; c->bz[i] += cz;
    c->bx[j] -= cx; c->by[j] -= cy; c->bz[j] -= cz;
  }

  for (int i = 0; i < n; i++) {
    c->bx[i] += h * (c->fx[i] + c->mass * c->gx);
    c->by[i] += h * (c->fy[i] + c->mass * c->gy);
    c->bz[i] += h * (c->fz[i] + c->mass * c->gz);
    c->dvx[i] = 0.0f; c->dvy[i] = 0.0f; c->dvz[i] = 0.0f;
  }
  sc_filter(c->bx, c->by, c->bz, c->pinned, n);

  /* Filtered conjugate gradient. The filter is applied to the residual and
   * to every matrix-vector product, not to the answer at the end: a pin
   * zeroed afterwards would mean every other vertex had solved against a
   * constraint that moved. */
  memcpy(c->rx, c->bx, fb); memcpy(c->ry, c->by, fb); memcpy(c->rz, c->bz, fb);
  memcpy(c->px, c->rx, fb); memcpy(c->py, c->ry, fb); memcpy(c->pz, c->rz, fb);
  double delta = sc_dot(c->rx, c->ry, c->rz, c->rx, c->ry, c->rz, n);
  const double delta0 = delta;
  const double tol = 1e-8;
  int it = 0;
  const int max_it = 100;

  while (it < max_it && delta > tol * delta0 && delta > 1e-30) {
    sc_matvec(c->qx, c->qy, c->qz, c->px, c->py, c->pz,
              c->blocks, c->pairs, c->nsprings, c->mass, n);
    sc_filter(c->qx, c->qy, c->qz, c->pinned, n);
    const double pq = sc_dot(c->px, c->py, c->pz, c->qx, c->qy, c->qz, n);
    if (pq <= 0.0) {
      break; /* not positive definite: stop rather than step backwards */
    }
    const float alpha = (float)(delta / pq);
    for (int i = 0; i < n; i++) {
      c->dvx[i] += alpha * c->px[i];
      c->dvy[i] += alpha * c->py[i];
      c->dvz[i] += alpha * c->pz[i];
      c->rx[i] -= alpha * c->qx[i];
      c->ry[i] -= alpha * c->qy[i];
      c->rz[i] -= alpha * c->qz[i];
    }
    const double dnew = sc_dot(c->rx, c->ry, c->rz, c->rx, c->ry, c->rz, n);
    const float beta = (float)(dnew / delta);
    for (int i = 0; i < n; i++) {
      c->px[i] = c->rx[i] + beta * c->px[i];
      c->py[i] = c->ry[i] + beta * c->py[i];
      c->pz[i] = c->rz[i] + beta * c->pz[i];
    }
    delta = dnew;
    it++;
  }
  c->cg_iters = it;
  c->cg_residual = (float)(delta0 > 0.0 ? delta / delta0 : 0.0);

  sc_filter(c->dvx, c->dvy, c->dvz, c->pinned, n);
  for (int i = 0; i < n; i++) {
    if (c->pinned[i]) {
      c->vx[i] = 0.0f; c->vy[i] = 0.0f; c->vz[i] = 0.0f;
      continue;
    }
    c->vx[i] = (c->vx[i] + c->dvx[i]) * c->damping;
    c->vy[i] = (c->vy[i] + c->dvy[i]) * c->damping;
    c->vz[i] = (c->vz[i] + c->dvz[i]) * c->damping;
  }
  sc_integrate(c->x, c->vx, c->pinned, h, n);
  sc_integrate(c->y, c->vy, c->pinned, h, n);
  sc_integrate(c->z, c->vz, c->pinned, h, n);
}

/* Push vertices out of the colliders and take away the velocity that drove
 * them in.
 *
 * Applied AFTER the step rather than as a force inside it. That is the
 * honest simplification here: Blender resolves contact inside the solve, so
 * a vertex it pushes out is a vertex the next iteration knows about. Doing
 * it afterwards can leave a vertex that the springs will pull straight back
 * in -- which is exactly what more substeps are for, and why sc_contacts()
 * exists to say how many were touched.
 */
/* Trilinear sample of the field, with the gradient by central difference.
 *
 * The gradient is taken from the INTERPOLATED field rather than from the
 * nearest sample, so it turns smoothly as a vertex slides along a surface.
 * A normal that hops from sample to sample makes a time-stepped solver
 * cancel the wrong component of velocity and the drape buzzes instead of
 * settling.
 *
 * Returns 0 if the point is outside the grid, where nothing can be said. */
static int sdf_sample(const ScCloth *c, float px, float py, float pz,
                      float *dist, float n[3])
{
  const float inv = 1.0f / c->sspacing;
  const float gx = (px - c->sox) * inv;
  const float gy = (py - c->soy) * inv;
  const float gz = (pz - c->soz) * inv;
  const int i = (int)gx, j = (int)gy, k = (int)gz;
  if (i < 1 || j < 1 || k < 1 || i >= c->sx - 2 || j >= c->sy - 2 || k >= c->sz - 2) {
    return 0;
  }
  const float fx = gx - (float)i, fy = gy - (float)j, fz = gz - (float)k;

  #define SC_AT(a, b, cc) c->sdf[(size_t)(cc) * c->sy * c->sx + (size_t)(b) * c->sx + (a)]
  #define SC_LERP8(ii, jj, kk, ffx, ffy, ffz) ( \
      SC_AT(ii, jj, kk) * (1 - (ffx)) * (1 - (ffy)) * (1 - (ffz)) + \
      SC_AT((ii) + 1, jj, kk) * (ffx) * (1 - (ffy)) * (1 - (ffz)) + \
      SC_AT(ii, (jj) + 1, kk) * (1 - (ffx)) * (ffy) * (1 - (ffz)) + \
      SC_AT((ii) + 1, (jj) + 1, kk) * (ffx) * (ffy) * (1 - (ffz)) + \
      SC_AT(ii, jj, (kk) + 1) * (1 - (ffx)) * (1 - (ffy)) * (ffz) + \
      SC_AT((ii) + 1, jj, (kk) + 1) * (ffx) * (1 - (ffy)) * (ffz) + \
      SC_AT(ii, (jj) + 1, (kk) + 1) * (1 - (ffx)) * (ffy) * (ffz) + \
      SC_AT((ii) + 1, (jj) + 1, (kk) + 1) * (ffx) * (ffy) * (ffz))

  *dist = SC_LERP8(i, j, k, fx, fy, fz);

  /* central difference on the interpolated field, half a cell either way */
  const float hstep = 0.5f;
  float dxp = SC_LERP8(i, j, k, fx + hstep > 1.0f ? 1.0f : fx + hstep, fy, fz);
  float dxm = SC_LERP8(i, j, k, fx - hstep < 0.0f ? 0.0f : fx - hstep, fy, fz);
  float dyp = SC_LERP8(i, j, k, fx, fy + hstep > 1.0f ? 1.0f : fy + hstep, fz);
  float dym = SC_LERP8(i, j, k, fx, fy - hstep < 0.0f ? 0.0f : fy - hstep, fz);
  float dzp = SC_LERP8(i, j, k, fx, fy, fz + hstep > 1.0f ? 1.0f : fz + hstep);
  float dzm = SC_LERP8(i, j, k, fx, fy, fz - hstep < 0.0f ? 0.0f : fz - hstep);
  #undef SC_LERP8
  #undef SC_AT

  n[0] = dxp - dxm;
  n[1] = dyp - dym;
  n[2] = dzp - dzm;
  const float len = __builtin_sqrtf(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
  if (len < SC_TINY) {
    return 0;
  }
  const float ninv = 1.0f / len;
  n[0] *= ninv; n[1] *= ninv; n[2] *= ninv;
  return 1;
}

int sc_set_sdf(ScCloth *c, const float *d, int nx, int ny, int nz,
               float ox, float oy, float oz, float spacing)
{
  if (!c || !d || nx < 4 || ny < 4 || nz < 4 || spacing <= 0.0f) {
    return 0;
  }
  const size_t n = (size_t)nx * ny * nz;
  float *copy = (float *)malloc(n * sizeof(float));
  if (!copy) {
    return 0;
  }
  memcpy(copy, d, n * sizeof(float));
  free(c->sdf);
  c->sdf = copy;
  c->sx = nx; c->sy = ny; c->sz = nz;
  c->sox = ox; c->soy = oy; c->soz = oz;
  c->sspacing = spacing;
  return 1;
}

void sc_set_sample_edges(ScCloth *c, int on)
{
  if (c) {
    c->sample_edges = on ? 1 : 0;
  }
}

float sc_deepest(const ScCloth *c)
{
  return c ? c->deepest : 0.0f;
}

/* Who is allowed to be close: everyone joined by a spring.
 *
 * Built once per spring list by counting sort -- count the degree of every
 * vertex, prefix-sum it, then place. The same shape as the row grouping the
 * Blender fork needed for its matrix-vector product (docs/20-fork.md step
 * 13), and for the same reason: a list grouped by owner beats a list you
 * have to search. */
static int build_adjacency(ScCloth *c)
{
  free(c->adj_start);
  free(c->adj);
  c->adj_start = (int *)calloc((size_t)c->n + 1, sizeof(int));
  c->adj = (int *)malloc((size_t)(c->nsprings ? c->nsprings : 1) * 2 * sizeof(int));
  if (!c->adj_start || !c->adj) {
    return 0;
  }
  for (int s = 0; s < c->nsprings; s++) {
    c->adj_start[c->pairs[s * 2] + 1]++;
    c->adj_start[c->pairs[s * 2 + 1] + 1]++;
  }
  for (int i = 0; i < c->n; i++) {
    c->adj_start[i + 1] += c->adj_start[i];
  }
  int *cur = (int *)malloc((size_t)c->n * sizeof(int));
  if (!cur) {
    return 0;
  }
  memcpy(cur, c->adj_start, (size_t)c->n * sizeof(int));
  for (int s = 0; s < c->nsprings; s++) {
    const int a = c->pairs[s * 2], b = c->pairs[s * 2 + 1];
    c->adj[cur[a]++] = b;
    c->adj[cur[b]++] = a;
  }
  free(cur);
  return 1;
}

static int is_adjacent(const ScCloth *c, int a, int b)
{
  for (int k = c->adj_start[a]; k < c->adj_start[a + 1]; k++) {
    if (c->adj[k] == b) {
      return 1;
    }
  }
  return 0;
}

/* The classic three-prime spatial hash. A grid would need a bounding box and
 * would waste memory on the empty space a draped garment mostly is; a hash
 * costs one table of fixed size however far the cloth spreads. */
static inline int hash_cell(int ix, int iy, int iz, int table)
{
  unsigned int h = (unsigned int)(ix * 73856093) ^ (unsigned int)(iy * 19349663) ^
                   (unsigned int)(iz * 83492791);
  return (int)(h & (unsigned int)(table - 1));
}

static void resolve_self(ScCloth *c)
{
  const float d = c->self_dist;
  if (d <= 0.0f || c->n < 2) {
    return;
  }
  const float inv = 1.0f / d;

  /* bucket every vertex, by counting sort into a hash table */
  memset(c->cell_start, 0, sizeof(int) * (size_t)(c->table + 1));
  for (int i = 0; i < c->n; i++) {
    const int cell = hash_cell((int)floorf(c->x[i] * inv),
                               (int)floorf(c->y[i] * inv),
                               (int)floorf(c->z[i] * inv), c->table);
    c->cell_of[i] = cell;
    c->cell_start[cell + 1]++;
  }
  for (int t = 0; t < c->table; t++) {
    c->cell_start[t + 1] += c->cell_start[t];
  }
  for (int i = 0; i < c->n; i++) {
    c->sorted[c->cell_start[c->cell_of[i]]++] = i;
  }
  /* undo the cursor advance: start[t] must point at t's first entry again */
  for (int t = c->table; t > 0; t--) {
    c->cell_start[t] = c->cell_start[t - 1];
  }
  c->cell_start[0] = 0;

  int hits = 0;
  for (int i = 0; i < c->n; i++) {
    const int bx = (int)floorf(c->x[i] * inv);
    const int by = (int)floorf(c->y[i] * inv);
    const int bz = (int)floorf(c->z[i] * inv);

    for (int ox = -1; ox <= 1; ox++) {
      for (int oy = -1; oy <= 1; oy++) {
        for (int oz = -1; oz <= 1; oz++) {
          const int cell = hash_cell(bx + ox, by + oy, bz + oz, c->table);
          for (int k = c->cell_start[cell]; k < c->cell_start[cell + 1]; k++) {
            const int j = c->sorted[k];
            /* j > i only: every pair once, and never a vertex with itself.
             * A hash collision can put strangers in the same bucket, which
             * is harmless -- the distance test rejects them. */
            if (j <= i || is_adjacent(c, i, j)) {
              continue;
            }
            float dx = c->x[i] - c->x[j];
            float dy = c->y[i] - c->y[j];
            float dz = c->z[i] - c->z[j];
            const float len2 = dx * dx + dy * dy + dz * dz;
            if (len2 >= d * d || len2 < SC_TINY) {
              continue;
            }
            const float len = __builtin_sqrtf(len2);
            const float nx = dx / len, ny = dy / len, nz = dz / len;
            const float push = d - len;

            /* Split by who can move. Two free vertices take half each; if
             * one is pinned the other takes all of it, because a pinned
             * vertex that drifts is no longer a pin. */
            const int fa = !c->pinned[i], fb = !c->pinned[j];
            if (!fa && !fb) {
              continue;
            }
            const float sa = fa ? (fb ? 0.5f : 1.0f) : 0.0f;
            const float sb = fb ? (fa ? 0.5f : 1.0f) : 0.0f;
            c->x[i] += nx * push * sa; c->y[i] += ny * push * sa; c->z[i] += nz * push * sa;
            c->x[j] -= nx * push * sb; c->y[j] -= ny * push * sb; c->z[j] -= nz * push * sb;

            /* take away the approach, leave the slide */
            const float rv = (c->vx[i] - c->vx[j]) * nx + (c->vy[i] - c->vy[j]) * ny +
                             (c->vz[i] - c->vz[j]) * nz;
            if (rv < 0.0f) {
              c->vx[i] -= rv * nx * sa; c->vy[i] -= rv * ny * sa; c->vz[i] -= rv * nz * sa;
              c->vx[j] += rv * nx * sb; c->vy[j] += rv * ny * sb; c->vz[j] += rv * nz * sb;
            }
            hits++;
          }
        }
      }
    }
  }
  c->self_hits = hits;
}

void sc_set_self_collision(ScCloth *c, int on, float distance)
{
  if (!c) {
    return;
  }
  c->self_on = on ? 1 : 0;
  c->self_dist = distance > 0.0f ? distance : 0.0f;
  if (!c->self_on) {
    return;
  }
  if (!c->cell_of) {
    int t = 16;
    while (t < c->n * 2) {
      t <<= 1;
    }
    c->table = t;
    c->cell_of = (int *)malloc((size_t)c->n * sizeof(int));
    c->sorted = (int *)malloc((size_t)c->n * sizeof(int));
    c->cell_start = (int *)malloc((size_t)(t + 1) * sizeof(int));
    if (!c->cell_of || !c->sorted || !c->cell_start) {
      c->self_on = 0;
      return;
    }
  }
  if (!c->adj_start && !build_adjacency(c)) {
    c->self_on = 0;
  }
}

int sc_self_contacts(const ScCloth *c)
{
  return c ? c->self_hits : 0;
}

static void resolve_sdf(ScCloth *c)
{
  float n[3], dist;
  for (int i = 0; i < c->n; i++) {
    if (c->pinned[i] || !sdf_sample(c, c->x[i], c->y[i], c->z[i], &dist, n)) {
      continue;
    }
    const float depth = c->thickness - dist;
    if (depth <= 0.0f) {
      continue;
    }
    if (depth > c->deepest) {
      c->deepest = depth;
    }
    c->x[i] += n[0] * depth;
    c->y[i] += n[1] * depth;
    c->z[i] += n[2] * depth;
    const float vn = c->vx[i] * n[0] + c->vy[i] * n[1] + c->vz[i] * n[2];
    if (vn < 0.0f) {
      const float keep = 1.0f - c->friction;
      c->vx[i] = (c->vx[i] - vn * n[0]) * keep;
      c->vy[i] = (c->vy[i] - vn * n[1]) * keep;
      c->vz[i] = (c->vz[i] - vn * n[2]) * keep;
    }
    c->contacts++;
  }

  if (!c->sample_edges) {
    return;
  }
  /* The midpoints too: a facet spanning a bulge dips below the surface
   * between its vertices, and testing only vertices cannot see it. Half the
   * correction goes to each end, which is what a massless midpoint means. */
  for (int s = 0; s < c->nsprings; s++) {
    const int a = c->pairs[s * 2], b = c->pairs[s * 2 + 1];
    const float mx = 0.5f * (c->x[a] + c->x[b]);
    const float my = 0.5f * (c->y[a] + c->y[b]);
    const float mz = 0.5f * (c->z[a] + c->z[b]);
    if (!sdf_sample(c, mx, my, mz, &dist, n)) {
      continue;
    }
    const float depth = c->thickness - dist;
    if (depth <= 0.0f) {
      continue;
    }
    if (depth > c->deepest) {
      c->deepest = depth;
    }
    for (int e = 0; e < 2; e++) {
      const int v = e ? b : a;
      if (c->pinned[v]) {
        continue;
      }
      c->x[v] += n[0] * depth;
      c->y[v] += n[1] * depth;
      c->z[v] += n[2] * depth;
    }
    c->contacts++;
  }
}

static void resolve_colliders(ScCloth *c)
{
  c->deepest = 0.0f;
  c->contacts = 0;
  c->self_hits = 0;
  if (c->self_on) {
    resolve_self(c);
  }
  if (c->sdf) {
    resolve_sdf(c);
  }
  if (c->ncolliders == 0) {
    return;
  }
  const float eps = c->thickness;
  int touched = 0;

  for (int i = 0; i < c->n; i++) {
    if (c->pinned[i]) {
      continue;
    }
    for (int k = 0; k < c->ncolliders; k++) {
      const struct ScCollider *col = &c->colliders[k];
      float nx, ny, nz, depth;

      if (col->kind == 0) { /* plane: keep dot(n,x) >= d + eps */
        nx = col->a; ny = col->b; nz = col->c;
        const float sd = nx * c->x[i] + ny * c->y[i] + nz * c->z[i] - col->d;
        depth = (eps - sd);
        if (depth <= 0.0f) {
          continue;
        }
      }
      else { /* sphere: keep |x - centre| >= r + eps */
        float dx = c->x[i] - col->a, dy = c->y[i] - col->b, dz = c->z[i] - col->c;
        const float len2 = dx * dx + dy * dy + dz * dz;
        const float want = col->d + eps;
        if (len2 >= want * want) {
          continue;
        }
        float len = __builtin_sqrtf(len2);
        if (len < SC_TINY) {
          /* dead centre: no direction to push along, so pick one rather
           * than divide by zero and produce a NaN that spreads */
          dx = 0.0f; dy = 0.0f; dz = 1.0f; len = 0.0f;
          nx = 0.0f; ny = 0.0f; nz = 1.0f;
        }
        else {
          const float inv = 1.0f / len;
          nx = dx * inv; ny = dy * inv; nz = dz * inv;
        }
        depth = want - len;
      }

      if (depth > c->deepest) {
        c->deepest = depth;
      }
      c->x[i] += nx * depth;
      c->y[i] += ny * depth;
      c->z[i] += nz * depth;

      /* Split the velocity: the part heading into the surface goes, the
       * part along it is scaled by friction. */
      const float vn = c->vx[i] * nx + c->vy[i] * ny + c->vz[i] * nz;
      if (vn < 0.0f) {
        float tx = c->vx[i] - vn * nx;
        float ty = c->vy[i] - vn * ny;
        float tz = c->vz[i] - vn * nz;
        const float keep = 1.0f - c->friction;
        c->vx[i] = tx * keep;
        c->vy[i] = ty * keep;
        c->vz[i] = tz * keep;
      }
      touched++;
    }
  }
  c->contacts += touched;
}

static int collider_push(ScCloth *c, int kind, float a, float b, float cc, float d)
{
  if (!c) {
    return 0;
  }
  if (c->ncolliders == c->ncolliders_cap) {
    const int cap = c->ncolliders_cap ? c->ncolliders_cap * 2 : 4;
    void *grown = realloc(c->colliders, (size_t)cap * sizeof(*c->colliders));
    if (!grown) {
      return 0;
    }
    c->colliders = (struct ScCollider *)grown;
    c->ncolliders_cap = cap;
  }
  c->colliders[c->ncolliders].kind = kind;
  c->colliders[c->ncolliders].a = a;
  c->colliders[c->ncolliders].b = b;
  c->colliders[c->ncolliders].c = cc;
  c->colliders[c->ncolliders].d = d;
  return ++c->ncolliders;
}

int sc_add_plane(ScCloth *c, float nx, float ny, float nz, float d)
{
  const float len = __builtin_sqrtf(nx * nx + ny * ny + nz * nz);
  if (len < SC_TINY) {
    return 0; /* a plane with no normal is not a plane */
  }
  const float inv = 1.0f / len;
  return collider_push(c, 0, nx * inv, ny * inv, nz * inv, d * inv);
}

int sc_add_sphere(ScCloth *c, float cx, float cy, float cz, float radius)
{
  return (radius > 0.0f) ? collider_push(c, 1, cx, cy, cz, radius) : 0;
}

void sc_clear_colliders(ScCloth *c)
{
  if (c) {
    c->ncolliders = 0;
  }
}

void sc_set_thickness(ScCloth *c, float cm)
{
  if (c) {
    c->thickness = cm > 0.0f ? cm : 0.0f;
  }
}

void sc_set_friction(ScCloth *c, float f)
{
  if (c) {
    c->friction = f < 0.0f ? 0.0f : (f > 1.0f ? 1.0f : f);
  }
}

int sc_contacts(const ScCloth *c)
{
  return c ? c->contacts : 0;
}

void sc_set_implicit(ScCloth *c, int on)
{
  if (!c) {
    return;
  }
  c->implicit = on ? 1 : 0;
}

int sc_cg_iterations(const ScCloth *c)
{
  return c ? c->cg_iters : 0;
}

void sc_step(ScCloth *c, float dt, int substeps)
{
  if (!c || substeps < 1) {
    return;
  }
  const float h = dt / (float)substeps;
  const float inv_mass = (c->mass > 0.0f) ? 1.0f / c->mass : 0.0f;
  const size_t fbytes = sizeof(float) * (size_t)c->n;

  if (c->implicit && c->nsprings > 0) {
    if (!cg_alloc(c)) {
      return;
    }
    for (int s = 0; s < substeps; s++) {
      implicit_substep(c, h);
      resolve_colliders(c);
    }
    return;
  }

  for (int s = 0; s < substeps; s++) {
    if (c->nsprings > 0) {
      memset(c->fx, 0, fbytes);
      memset(c->fy, 0, fbytes);
      memset(c->fz, 0, fbytes);
      /* Spring damping is proportional to stiffness. Tying them means a
       * stiffer fabric is not also a more oscillatory one, which is what
       * happens when a single damping constant is shared across fabrics. */
      sc_spring_forces(c->fx, c->fy, c->fz,
                       c->x, c->y, c->z,
                       c->vx, c->vy, c->vz,
                       c->pairs, c->rest, c->nsprings,
                       c->tension, c->tension * 0.02f);
      sc_accelerate_f(c->vx, c->fx, c->pinned, inv_mass, c->gx, h, c->damping, c->n);
      sc_accelerate_f(c->vy, c->fy, c->pinned, inv_mass, c->gy, h, c->damping, c->n);
      sc_accelerate_f(c->vz, c->fz, c->pinned, inv_mass, c->gz, h, c->damping, c->n);
    }
    else {
      sc_accelerate(c->vx, c->pinned, c->gx, h, c->damping, c->n);
      sc_accelerate(c->vy, c->pinned, c->gy, h, c->damping, c->n);
      sc_accelerate(c->vz, c->pinned, c->gz, h, c->damping, c->n);
    }

    /* STILL MISSING: the implicit solve. Explicit stepping is stable only
     * while h < 2/sqrt(tension/mass) -- at tension 15 and mass 1 that is
     * about 0.5 s, but a real fabric's stiffness is thousands and the limit
     * falls below a frame. sc_capabilities() reports implicit = 0 for that
     * reason, and the caller is expected to keep substeps honest until it
     * reports otherwise. */
    sc_integrate(c->x, c->vx, c->pinned, h, c->n);
    sc_integrate(c->y, c->vy, c->pinned, h, c->n);
    sc_integrate(c->z, c->vz, c->pinned, h, c->n);
    resolve_colliders(c);
  }
}

/** Largest stable step for explicit integration at the current stiffness:
 *  h < 2/omega, omega = sqrt(k/m). Published so a caller can choose substeps
 *  from the fabric rather than from superstition. */
float sc_max_stable_step(const ScCloth *c)
{
  if (!c || c->tension <= 0.0f || c->mass <= 0.0f) {
    return 1.0f;
  }
  const float omega = __builtin_sqrtf(c->tension / c->mass);
  return 2.0f / omega;
}

const float *sc_positions(const ScCloth *c)
{
  if (!c) {
    return NULL;
  }
  for (int i = 0; i < c->n; i++) {
    c->packed[i * 3 + 0] = c->x[i];
    c->packed[i * 3 + 1] = c->y[i];
    c->packed[i * 3 + 2] = c->z[i];
  }
  return c->packed;
}

const float *sc_velocities(const ScCloth *c)
{
  return c ? c->vx : NULL;
}

int sc_vertex_count(const ScCloth *c)
{
  return c ? c->n : 0;
}

void sc_capabilities(ScCapabilities *out)
{
  if (!out) {
    return;
  }
  out->gravity = 1;
  out->springs = 1;
  out->implicit = 1;
  out->collision = 1; /* analytic only -- see the header */
  out->self_collision = 1;
}
