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

  /* Bending: dihedral hinges, projected as constraints. `lambda` is the XPBD
   * multiplier, accumulated across a substep's sweeps and reset between
   * substeps -- without that accumulation each sweep re-applies the whole
   * correction and the pass feeds energy in (measured in cloth.js as a
   * cantilever that never stopped moving). */
  int nhinges;
  int *hinges;
  float *hinge_alpha;
  float *hinge_lambda;
  int bend_sweeps;

  /* The strain limit: a ceiling on how far a spring may be stretched, swept
   * until nothing is over it. */
  float max_strain, strain_tol, strain_residual;
  int strain_passes;

  /* Faces, and the one global constraint that needs them: the volume a closed
   * mesh encloses. Nothing else in this file reads `faces`. */
  int nfaces;
  int *faces;
  float volume_target, volume_stiffness, volume_residual;

  /* Stitches: the seams, fed closed at a constant rate. Everything per-stitch
   * is kept so the caller can ask WHICH seam is open and by how much, which is
   * the measurement the whole phase exists to produce. */
  int nstitches;
  int *stitch_pairs;
  float *stitch_rest;
  float *stitch_lambda;
  float *stitch_tension;
  float *stitch_peak;
  unsigned char *stitch_active;
  unsigned char *stitch_feeding;
  unsigned char *stitch_waiting;
  unsigned char *stitch_saturated;
  float stitch_alpha, stitch_max_gf, stitch_strength;
  float sew_speed, sew_slack;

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

  /* DOWN IS -Y, because that is where this project's bodies stand: a skirt's
   * hem is at y = -55 and its waist at y = 0. The default used to be -Z, the
   * convention Blender and most engines use, and the one caller that mattered
   * never overrode it -- so every drape in the viewer pulled the cloth along
   * the body's BACK. Measured on a welded skirt: -12.3 cm of z and +5.9 cm of
   * y against -2.3 cm of y when it is pointed down, which is the difference
   * between a skirt and "flat at the front with a big bump at the back".
   *
   * A library whose default is wrong for its only caller is a trap, so the
   * default moved rather than the caller. */
  c->gx = 0.0f;
  c->gy = -981.0f; /* centimetres, like the rest of this project */
  c->gz = 0.0f;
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
  free(c->faces);
  free(c->hinges);
  free(c->hinge_alpha);
  free(c->hinge_lambda);
  free(c->stitch_pairs);
  free(c->stitch_rest);
  free(c->stitch_lambda);
  free(c->stitch_tension);
  free(c->stitch_peak);
  free(c->stitch_active);
  free(c->stitch_feeding);
  free(c->stitch_waiting);
  free(c->stitch_saturated);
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

/**
 * One sweep of the dihedral hinge constraint over every hinge.
 *
 * A line-for-line counterpart of `_solveHinges` in app/js/cloth.js, down to
 * the sign of the gradient, because the two have to agree: the JS side's test
 * suite checks these gradients against a numerical derivative, and a sign flip
 * here is invisible in the algebra and unmistakable in the cloth -- it drives
 * every fold further open instead of closing it.
 *
 * The rest angle is 0, i.e. flat. `h2` is the substep squared, which is what
 * turns a compliance into a multiplier.
 */
static void solve_hinges(ScCloth *c, float h2)
{
  const float w_free = (c->mass > 0.0f) ? 1.0f / c->mass : 0.0f;
  for (int k = 0; k < c->nhinges; k++) {
    const int ia = c->hinges[k * 4 + 0];
    const int ib = c->hinges[k * 4 + 1];
    const int i1 = c->hinges[k * 4 + 2];
    const int i2 = c->hinges[k * 4 + 3];
    const float wa = c->pinned[ia] ? 0.0f : w_free;
    const float wb = c->pinned[ib] ? 0.0f : w_free;
    const float w1 = c->pinned[i1] ? 0.0f : w_free;
    const float w2 = c->pinned[i2] ? 0.0f : w_free;
    if (wa + wb + w1 + w2 <= 0.0f) {
      continue;
    }

    /* the shared edge */
    const float ex = c->x[i2] - c->x[i1];
    const float ey = c->y[i2] - c->y[i1];
    const float ez = c->z[i2] - c->z[i1];
    const float elen = sqrtf(ex * ex + ey * ey + ez * ez);
    if (elen < 1e-12f) {
      continue;
    }
    const float ux = ex / elen, uy = ey / elen, uz = ez / elen;

    /* face normals, oriented so that a flat pair gives theta = 0 */
    const float a1x = c->x[ia] - c->x[i1];
    const float a1y = c->y[ia] - c->y[i1];
    const float a1z = c->z[ia] - c->z[i1];
    const float b1x = c->x[ib] - c->x[i1];
    const float b1y = c->y[ib] - c->y[i1];
    const float b1z = c->z[ib] - c->z[i1];
    float nax = ey * a1z - ez * a1y;
    float nay = ez * a1x - ex * a1z;
    float naz = ex * a1y - ey * a1x;
    float nbx = b1y * ez - b1z * ey;
    float nby = b1z * ex - b1x * ez;
    float nbz = b1x * ey - b1y * ex;
    const float nalen = sqrtf(nax * nax + nay * nay + naz * naz);
    const float nblen = sqrtf(nbx * nbx + nby * nby + nbz * nbz);
    if (nalen < 1e-12f || nblen < 1e-12f) {
      continue; /* a sliver */
    }
    /* the triangles' heights over the shared edge: what turns a normal into
     * an angle gradient */
    const float hA = nalen / elen;
    const float hB = nblen / elen;
    nax /= nalen; nay /= nalen; naz /= nalen;
    nbx /= nblen; nby /= nblen; nbz /= nblen;

    const float cosT = nax * nbx + nay * nby + naz * nbz;
    /* sin from the component of n_a x n_b along the edge, which carries the
     * SIGN of the fold */
    const float cx = nay * nbz - naz * nby;
    const float cy = naz * nbx - nax * nbz;
    const float cz = nax * nby - nay * nbx;
    const float sinT = cx * ux + cy * uy + cz * uz;
    const float C = atan2f(sinT, cosT); /* rest angle is 0 */
    if (C == 0.0f) {
      continue;
    }

    /* where each apex projects onto the shared edge, 0 at i1 and 1 at i2 */
    const float ta = ((c->x[ia] - c->x[i1]) * ux + (c->y[ia] - c->y[i1]) * uy
                      + (c->z[ia] - c->z[i1]) * uz) / elen;
    const float tb = ((c->x[ib] - c->x[i1]) * ux + (c->y[ib] - c->y[i1]) * uy
                      + (c->z[ib] - c->z[i1]) * uz) / elen;

    const float gax = -nax / hA, gay = -nay / hA, gaz = -naz / hA;
    const float gbx = -nbx / hB, gby = -nby / hB, gbz = -nbz / hB;
    const float g1x = -(1.0f - ta) * gax - (1.0f - tb) * gbx;
    const float g1y = -(1.0f - ta) * gay - (1.0f - tb) * gby;
    const float g1z = -(1.0f - ta) * gaz - (1.0f - tb) * gbz;
    const float g2x = -ta * gax - tb * gbx;
    const float g2y = -ta * gay - tb * gby;
    const float g2z = -ta * gaz - tb * gbz;

    const float sum = wa * (gax * gax + gay * gay + gaz * gaz)
                    + wb * (gbx * gbx + gby * gby + gbz * gbz)
                    + w1 * (g1x * g1x + g1y * g1y + g1z * g1z)
                    + w2 * (g2x * g2x + g2y * g2y + g2z * g2z);
    if (sum < 1e-20f) {
      continue;
    }

    const float a2 = c->hinge_alpha[k] / h2;
    const float dlam = (-C - a2 * c->hinge_lambda[k]) / (sum + a2);
    c->hinge_lambda[k] += dlam;
    c->x[ia] += wa * gax * dlam; c->y[ia] += wa * gay * dlam; c->z[ia] += wa * gaz * dlam;
    c->x[ib] += wb * gbx * dlam; c->y[ib] += wb * gby * dlam; c->z[ib] += wb * gbz * dlam;
    c->x[i1] += w1 * g1x * dlam; c->y[i1] += w1 * g1y * dlam; c->z[i1] += w1 * g1z * dlam;
    c->x[i2] += w2 * g2x * dlam; c->y[i2] += w2 * g2y * dlam; c->z[i2] += w2 * g2z * dlam;
  }
}

/**
 * One sweep of the strain limit: pull back every spring stretched past the
 * fabric's measured limit, and report the worst overshoot left.
 *
 * `_clampStrain` in app/js/cloth.js, line for line. It is a projection, not a
 * force: a woven fabric at its limit does not pull harder, it stops being
 * longer.
 */
static float clamp_strain_once(ScCloth *c)
{
  const float w_free = (c->mass > 0.0f) ? 1.0f / c->mass : 0.0f;
  const float lim = 1.0f + c->max_strain;
  float worst = 0.0f;
  for (int k = 0; k < c->nsprings; k++) {
    const int ia = c->pairs[k * 2], ib = c->pairs[k * 2 + 1];
    const float wa = c->pinned[ia] ? 0.0f : w_free;
    const float wb = c->pinned[ib] ? 0.0f : w_free;
    const float wsum = wa + wb;
    if (wsum <= 0.0f) {
      continue;
    }
    const float dx = c->x[ib] - c->x[ia];
    const float dy = c->y[ib] - c->y[ia];
    const float dz = c->z[ib] - c->z[ia];
    const float L = sqrtf(dx * dx + dy * dy + dz * dz);
    const float max = c->rest[k] * lim;
    if (L <= max || L < 1e-12f) {
      continue;
    }
    const float over = (L - max) / c->rest[k];
    if (over > worst) {
      worst = over;
    }
    const float sc = ((L - max) / L) / wsum;
    c->x[ia] += dx * sc * wa; c->y[ia] += dy * sc * wa; c->z[ia] += dz * sc * wa;
    c->x[ib] -= dx * sc * wb; c->y[ib] -= dy * sc * wb; c->z[ib] -= dz * sc * wb;
  }
  return worst;
}

/** The strain pass for one substep: sweep until nothing is over the limit, or
 *  the budget runs out. A garment that is not straining costs one sweep. */
static void strain_substep(ScCloth *c)
{
  if (c->nsprings <= 0 || c->max_strain <= 0.0f || c->strain_passes <= 0) {
    return;
  }
  float worst = 0.0f;
  for (int k = 0; k < c->strain_passes; k++) {
    worst = clamp_strain_once(c);
    if (worst <= c->strain_tol) {
      break;
    }
  }
  c->strain_residual = worst;
}

void sc_set_strain_limit(ScCloth *c, float max_strain, int passes, float tol)
{
  if (!c) {
    return;
  }
  c->max_strain = (max_strain > 0.0f) ? max_strain : 0.0f;
  c->strain_passes = (passes > 0) ? passes : 0;
  c->strain_tol = (tol > 0.0f) ? tol : 1e-4f;
}

float sc_strain_residual(const ScCloth *c)
{
  return c ? c->strain_residual : 0.0f;
}

/* ------------------------------------------------------------------ */
/* Volume.
 *
 * A garment has none: it is an open sheet, and the divergence theorem needs a
 * closed one. This is for a BODY -- an envelope over a skeleton whose inside
 * has to go somewhere when a joint bends -- and it is deliberately ONE scalar
 * constraint over the whole mesh rather than a per-cell one, because what the
 * body has to conserve is its content, not the shape of any one cell.
 *
 * V = (1/6) sum over faces of a . (b x c), which is the signed volume of the
 * tetrahedron each face makes with the origin. The sum telescopes to the
 * enclosed volume for ANY closed mesh and does not care where the origin is.
 * The gradient with respect to a is (b x c) / 6, by symmetry of the triple
 * product -- which is why this constraint costs one pass over the faces and
 * no linear algebra at all. */

static float volume_of(const ScCloth *c)
{
  double six_v = 0.0;
  for (int f = 0; f < c->nfaces; f++) {
    const int ia = c->faces[f * 3], ib = c->faces[f * 3 + 1], ic = c->faces[f * 3 + 2];
    const double ax = c->x[ia], ay = c->y[ia], az = c->z[ia];
    const double bx = c->x[ib], by = c->y[ib], bz = c->z[ib];
    const double cx = c->x[ic], cy = c->y[ic], cz = c->z[ic];
    /* a . (b x c) */
    six_v += ax * (by * cz - bz * cy)
           + ay * (bz * cx - bx * cz)
           + az * (bx * cy - by * cx);
  }
  return (float)(six_v / 6.0);
}

/** One projection of the global volume constraint.
 *
 * C = V - target, and the correction is the standard scalar-constraint step:
 * dlambda = -C / sum(w_i |grad_i|^2), dx_i = w_i grad_i dlambda. The gradient
 * is accumulated into the force arrays, which are free at this point in the
 * substep -- the integrator has already consumed them. */
static void volume_substep(ScCloth *c)
{
  if (c->nfaces <= 0 || c->volume_stiffness <= 0.0f || c->volume_target <= 0.0f) {
    return;
  }
  const float w_free = (c->mass > 0.0f) ? 1.0f / c->mass : 0.0f;
  if (w_free <= 0.0f) {
    return;
  }
  const size_t fbytes = sizeof(float) * (size_t)c->n;
  memset(c->fx, 0, fbytes);
  memset(c->fy, 0, fbytes);
  memset(c->fz, 0, fbytes);
  for (int f = 0; f < c->nfaces; f++) {
    const int ia = c->faces[f * 3], ib = c->faces[f * 3 + 1], ic = c->faces[f * 3 + 2];
    const float ax = c->x[ia], ay = c->y[ia], az = c->z[ia];
    const float bx = c->x[ib], by = c->y[ib], bz = c->z[ib];
    const float cx = c->x[ic], cy = c->y[ic], cz = c->z[ic];
    /* grad_a = (b x c)/6, grad_b = (c x a)/6, grad_c = (a x b)/6 */
    c->fx[ia] += (by * cz - bz * cy) / 6.0f;
    c->fy[ia] += (bz * cx - bx * cz) / 6.0f;
    c->fz[ia] += (bx * cy - by * cx) / 6.0f;
    c->fx[ib] += (cy * az - cz * ay) / 6.0f;
    c->fy[ib] += (cz * ax - cx * az) / 6.0f;
    c->fz[ib] += (cx * ay - cy * ax) / 6.0f;
    c->fx[ic] += (ay * bz - az * by) / 6.0f;
    c->fy[ic] += (az * bx - ax * bz) / 6.0f;
    c->fz[ic] += (ax * by - ay * bx) / 6.0f;
  }
  double denom = 0.0;
  for (int i = 0; i < c->n; i++) {
    if (c->pinned[i]) {
      continue;
    }
    denom += (double)w_free * ((double)c->fx[i] * c->fx[i]
                             + (double)c->fy[i] * c->fy[i]
                             + (double)c->fz[i] * c->fz[i]);
  }
  /* Every gradient zero means the mesh is degenerate -- flat, or every vertex
   * pinned. There is no direction to move in, so there is nothing to do, and
   * dividing would produce one. */
  if (denom < 1e-12) {
    return;
  }
  const float V = volume_of(c);
  const float dlambda = (float)(-((double)V - c->volume_target) / denom);
  const float s = dlambda * c->volume_stiffness;
  for (int i = 0; i < c->n; i++) {
    if (c->pinned[i]) {
      continue;
    }
    c->x[i] += w_free * c->fx[i] * s;
    c->y[i] += w_free * c->fy[i] * s;
    c->z[i] += w_free * c->fz[i] * s;
  }
  /* The residual is NOT recorded here. This is the middle of a substep: the
   * strain limit and contact still run after it, and both can undo part of
   * what this just did. The first version of this line reported 0.057 where
   * the volume at the end of the step was short by 0.335 -- a number nobody
   * could have acted on, which is the fault sc_strain_residual's comment
   * warns about. sc_step records it once the substeps are done. */
}

/** The volume's shortfall at the end of a step, once everything that runs
 *  after the projection has had its say. */
static void volume_measure(ScCloth *c)
{
  if (c->nfaces <= 0 || c->volume_target <= 0.0f) {
    return;
  }
  c->volume_residual = (volume_of(c) - c->volume_target) / c->volume_target;
}

int sc_set_faces(ScCloth *c, int nfaces, const int *tris)
{
  if (!c || nfaces < 0) {
    return 0;
  }
  free(c->faces);
  c->faces = NULL;
  c->nfaces = 0;
  if (nfaces == 0 || !tris) {
    return 0;
  }
  for (int k = 0; k < nfaces * 3; k++) {
    if (tris[k] < 0 || tris[k] >= c->n) {
      return 0;              /* an index that is not a vertex: refuse the lot */
    }
  }
  c->faces = (int *)malloc((size_t)nfaces * 3 * sizeof(int));
  if (!c->faces) {
    return 0;
  }
  memcpy(c->faces, tris, (size_t)nfaces * 3 * sizeof(int));
  c->nfaces = nfaces;
  return nfaces;
}

int sc_face_count(const ScCloth *c)
{
  return c ? c->nfaces : 0;
}

float sc_volume(const ScCloth *c)
{
  return (c && c->nfaces > 0) ? volume_of(c) : 0.0f;
}

void sc_set_volume(ScCloth *c, float target_cm3, float stiffness)
{
  if (!c) {
    return;
  }
  c->volume_stiffness = (stiffness > 0.0f) ? ((stiffness > 1.0f) ? 1.0f : stiffness) : 0.0f;
  /* Capturing the current volume is what a rest shape wants, and it is the
   * only target a caller can supply without measuring the mesh itself first. */
  c->volume_target = (target_cm3 > 0.0f) ? target_cm3 : sc_volume(c);
  c->volume_residual = 0.0f;
}

float sc_volume_residual(const ScCloth *c)
{
  return c ? c->volume_residual : 0.0f;
}

/* Gram-force to the multiplier units XPBD works in: lambda = force * h^2,
 * and a gram-force is G g*cm/s^2. The same conversion app/js/cloth.js does,
 * and the reason the force limit is a force rather than a tuning number. */
#define SC_G 981.0f

/**
 * One sweep of the stitch constraint: a one-sided, force-limited distance
 * constraint to each stitch's own rest length.
 *
 * The counterpart of `_solveStitches` in app/js/cloth.js, including the two
 * things that are easy to get subtly wrong:
 *   - the saturation test is on the ACCUMULATED multiplier, not on the
 *     increment, or the force limit would scale with the sweep count instead
 *     of being a force;
 *   - `C <= 0` returns immediately, because a thread pushes nothing.
 */
static void solve_stitches(ScCloth *c, float h2)
{
  if (c->nstitches <= 0) {
    return;
  }
  const float w_free = (c->mass > 0.0f) ? 1.0f / c->mass : 0.0f;
  const float k = (c->stitch_strength < 0.0f) ? 0.0f
                : (c->stitch_strength > 1.0f) ? 1.0f : c->stitch_strength;
  const float lam_base = c->stitch_max_gf * SC_G * h2 * k;
  const float aT = c->stitch_alpha / h2;
  for (int s = 0; s < c->nstitches; s++) {
    if (!c->stitch_active[s]) {
      continue;
    }
    if (lam_base <= 0.0f) {
      continue;
    }
    const int ia = c->stitch_pairs[s * 2], ib = c->stitch_pairs[s * 2 + 1];
    const float wa = c->pinned[ia] ? 0.0f : w_free;
    const float wb = c->pinned[ib] ? 0.0f : w_free;
    const float wsum = wa + wb;
    if (wsum <= 0.0f) {
      continue;
    }
    const float dx = c->x[ib] - c->x[ia];
    const float dy = c->y[ib] - c->y[ia];
    const float dz = c->z[ib] - c->z[ia];
    const float L = sqrtf(dx * dx + dy * dy + dz * dz);
    if (L < 1e-12f) {
      continue;
    }
    const float C = L - c->stitch_rest[s];
    if (C <= 0.0f) {
      continue; /* slack: a thread pushes nothing */
    }
    float dl = -C / (wsum + aT);
    if (c->stitch_lambda[s] + dl < -lam_base) {
      dl = -lam_base - c->stitch_lambda[s];
    }
    if (dl >= 0.0f) {
      c->stitch_saturated[s] = 1;
      continue;
    }
    c->stitch_lambda[s] += dl;
    const float sc = dl / L;
    c->x[ia] -= dx * sc * wa; c->y[ia] -= dy * sc * wa; c->z[ia] -= dz * sc * wa;
    c->x[ib] += dx * sc * wb; c->y[ib] += dy * sc * wb; c->z[ib] += dz * sc * wb;
  }
}

/** Read the tension each stitch pulled with this substep, then clear the
 *  multiplier for the next one. The peak is kept because the question "how
 *  hard did this seam ever have to pull" outlives the substep it happened in. */
static void read_stitch_tensions(ScCloth *c, float h2)
{
  const float k = (c->stitch_strength < 0.0f) ? 0.0f
                : (c->stitch_strength > 1.0f) ? 1.0f : c->stitch_strength;
  const float lam_max = c->stitch_max_gf * SC_G * h2 * k;
  for (int s = 0; s < c->nstitches; s++) {
    if (!c->stitch_active[s]) {
      c->stitch_tension[s] = 0.0f;
      c->stitch_lambda[s] = 0.0f;
      c->stitch_saturated[s] = 0;
      continue;
    }
    const float t = fabsf(c->stitch_lambda[s]) / (h2 * SC_G);
    c->stitch_tension[s] = t;
    if (t > c->stitch_peak[s]) {
      c->stitch_peak[s] = t;
    }
    c->stitch_saturated[s] = (lam_max > 0.0f
                              && fabsf(c->stitch_lambda[s]) >= lam_max * 0.995f);
    c->stitch_lambda[s] = 0.0f;
  }
}

/** The stitch pass for one substep. */
static void stitch_substep(ScCloth *c, float h)
{
  if (c->nstitches <= 0) {
    return;
  }
  const float h2 = h * h;
  memset(c->stitch_lambda, 0, (size_t)c->nstitches * sizeof(float));
  solve_stitches(c, h2);
  read_stitch_tensions(c, h2);
}

/**
 * Feed the rest lengths down, once per FRAME rather than once per substep --
 * the feed is a rate in cm of thread per second, not per solver iteration.
 *
 * A stitch whose cloth has not kept up waits rather than demanding more. That
 * is what makes the gap a measurement: the feed never runs away from the
 * fabric and then reports a number that is really about the thread.
 */
static void feed_stitches(ScCloth *c, float dt)
{
  if (c->nstitches <= 0 || c->sew_speed <= 0.0f) {
    return;
  }
  const float step = c->sew_speed * dt;
  for (int s = 0; s < c->nstitches; s++) {
    if (!c->stitch_active[s] || !c->stitch_feeding[s]) {
      continue;
    }
    if (c->stitch_rest[s] <= 0.0f) {
      c->stitch_rest[s] = 0.0f;
      c->stitch_feeding[s] = 0;
      continue;
    }
    const int ia = c->stitch_pairs[s * 2], ib = c->stitch_pairs[s * 2 + 1];
    const float gap = sc_dist3(c->x, c->y, c->z, ia, ib);
    if (gap - c->stitch_rest[s] > c->sew_slack) {
      c->stitch_waiting[s] = 1;
      continue;
    }
    c->stitch_waiting[s] = 0;
    c->stitch_rest[s] -= step;
    /* Snap, rather than crawl: 120 subtractions of 0.0833 leave 2e-6 cm of
     * float residue, and a rest length that never quite reaches zero is a
     * stitch that never stops feeding and a pass that never ends. A ten
     * thousandth of a centimetre is four orders below the weld tolerance. */
    if (c->stitch_rest[s] < 1e-4f) {
      c->stitch_rest[s] = 0.0f;
      c->stitch_feeding[s] = 0;
    }
  }
}

int sc_set_stitches(ScCloth *c, int nstitches, const int *pairs, const float *rest)
{
  if (!c || nstitches < 0) {
    return 0;
  }
  free(c->stitch_pairs); free(c->stitch_rest); free(c->stitch_lambda);
  free(c->stitch_tension); free(c->stitch_peak); free(c->stitch_active);
  free(c->stitch_feeding); free(c->stitch_waiting); free(c->stitch_saturated);
  c->stitch_pairs = NULL; c->stitch_rest = NULL; c->stitch_lambda = NULL;
  c->stitch_tension = NULL; c->stitch_peak = NULL; c->stitch_active = NULL;
  c->stitch_feeding = NULL; c->stitch_waiting = NULL; c->stitch_saturated = NULL;
  c->nstitches = 0;
  if (nstitches == 0) {
    return 0;
  }
  c->stitch_pairs = (int *)malloc((size_t)nstitches * 2 * sizeof(int));
  c->stitch_rest = (float *)malloc((size_t)nstitches * sizeof(float));
  c->stitch_lambda = (float *)calloc((size_t)nstitches, sizeof(float));
  c->stitch_tension = (float *)calloc((size_t)nstitches, sizeof(float));
  c->stitch_peak = (float *)calloc((size_t)nstitches, sizeof(float));
  c->stitch_active = (unsigned char *)calloc((size_t)nstitches, 1);
  c->stitch_feeding = (unsigned char *)calloc((size_t)nstitches, 1);
  c->stitch_waiting = (unsigned char *)calloc((size_t)nstitches, 1);
  c->stitch_saturated = (unsigned char *)calloc((size_t)nstitches, 1);
  if (!c->stitch_pairs || !c->stitch_rest || !c->stitch_lambda || !c->stitch_tension
      || !c->stitch_peak || !c->stitch_active || !c->stitch_feeding
      || !c->stitch_waiting || !c->stitch_saturated) {
    return 0;
  }
  memcpy(c->stitch_pairs, pairs, (size_t)nstitches * 2 * sizeof(int));
  for (int s = 0; s < nstitches; s++) {
    /* The gap it has, unless the caller says otherwise: a stitch's rest is
     * where the sewing starts from, and that is the garment as arranged. */
    c->stitch_rest[s] = rest ? rest[s]
      : sc_dist3(c->x, c->y, c->z, pairs[s * 2], pairs[s * 2 + 1]);
  }
  c->nstitches = nstitches;
  if (c->stitch_max_gf <= 0.0f) {
    c->stitch_max_gf = 250.0f;   /* a sewing thread's order, not a free parameter */
  }
  if (c->stitch_strength <= 0.0f) {
    c->stitch_strength = 1.0f;
  }
  if (c->stitch_alpha <= 0.0f) {
    c->stitch_alpha = 1e-7f;
  }
  if (c->sew_slack <= 0.0f) {
    c->sew_slack = 0.5f;
  }
  return nstitches;
}

void sc_set_stitch_params(ScCloth *c, float alpha, float max_gf, float strength)
{
  if (!c) {
    return;
  }
  c->stitch_alpha = (alpha > 0.0f) ? alpha : 1e-9f;
  c->stitch_max_gf = (max_gf >= 0.0f) ? max_gf : 0.0f;
  c->stitch_strength = (strength < 0.0f) ? 0.0f : (strength > 1.0f) ? 1.0f : strength;
}

void sc_set_sew_speed(ScCloth *c, float cm_per_sec, float slack_cm)
{
  if (!c) {
    return;
  }
  c->sew_speed = (cm_per_sec > 0.0f) ? cm_per_sec : 0.0f;
  c->sew_slack = (slack_cm > 0.0f) ? slack_cm : 0.5f;
}

void sc_arm_stitches(ScCloth *c, int on)
{
  if (!c) {
    return;
  }
  for (int s = 0; s < c->nstitches; s++) {
    c->stitch_active[s] = on ? 1 : 0;
    c->stitch_feeding[s] = on ? 1 : 0;
  }
}

int sc_stitch_gaps(const ScCloth *c, float *out)
{
  if (!c || !out) {
    return 0;
  }
  for (int s = 0; s < c->nstitches; s++) {
    out[s] = sc_dist3(c->x, c->y, c->z,
                      c->stitch_pairs[s * 2], c->stitch_pairs[s * 2 + 1]);
  }
  return c->nstitches;
}

int sc_stitch_tensions(const ScCloth *c, float *out)
{
  if (!c || !out) {
    return 0;
  }
  memcpy(out, c->stitch_tension, (size_t)c->nstitches * sizeof(float));
  return c->nstitches;
}

int sc_stitch_rests(const ScCloth *c, float *out)
{
  if (!c || !out) {
    return 0;
  }
  memcpy(out, c->stitch_rest, (size_t)c->nstitches * sizeof(float));
  return c->nstitches;
}

int sc_stitch_peaks(const ScCloth *c, float *out)
{
  if (!c || !out) {
    return 0;
  }
  memcpy(out, c->stitch_peak, (size_t)c->nstitches * sizeof(float));
  return c->nstitches;
}

int sc_stitch_count(const ScCloth *c)
{
  return c ? c->nstitches : 0;
}

float sc_feed_left(const ScCloth *c)
{
  float m = 0.0f;
  if (!c) {
    return 0.0f;
  }
  for (int s = 0; s < c->nstitches; s++) {
    if (c->stitch_active[s] && c->stitch_rest[s] > m) {
      m = c->stitch_rest[s];
    }
  }
  return m;
}

int sc_is_sewing(const ScCloth *c)
{
  /* Thread still to take up AND a rate to take it up with. The second half
   * matters: app/js/cloth.js answers this from the remaining feed alone, so a
   * pass with the speed turned down to nothing still called itself sewing and
   * the caller waited for something that was never going to happen. Here a
   * stopped feed is not sewing, which is also what makes a stalled pass
   * visible without a detector watching it from outside. */
  if (!c || c->sew_speed <= 0.0f) {
    return 0;
  }
  for (int s = 0; s < c->nstitches; s++) {
    if (c->stitch_active[s] && c->stitch_feeding[s] && c->stitch_rest[s] > 0.0f) {
      return 1;
    }
  }
  return 0;
}

/** The hinge pass for one substep: lambdas start at zero, then `bend_sweeps`
 *  sweeps accumulate into them. */
static void bend_substep(ScCloth *c, float h)
{
  if (c->nhinges <= 0 || c->bend_sweeps <= 0) {
    return;
  }
  memset(c->hinge_lambda, 0, (size_t)c->nhinges * sizeof(float));
  const float h2 = h * h;
  for (int sweep = 0; sweep < c->bend_sweeps; sweep++) {
    solve_hinges(c, h2);
  }
}

int sc_set_hinges(ScCloth *c, int nhinges, const int *quads, const float *alphas)
{
  if (!c || nhinges < 0) {
    return 0;
  }
  free(c->hinges);
  free(c->hinge_alpha);
  free(c->hinge_lambda);
  c->hinges = NULL;
  c->hinge_alpha = NULL;
  c->hinge_lambda = NULL;
  c->nhinges = 0;
  if (nhinges == 0) {
    return 0;
  }
  c->hinges = (int *)malloc((size_t)nhinges * 4 * sizeof(int));
  c->hinge_alpha = (float *)malloc((size_t)nhinges * sizeof(float));
  c->hinge_lambda = (float *)calloc((size_t)nhinges, sizeof(float));
  if (!c->hinges || !c->hinge_alpha || !c->hinge_lambda) {
    return 0;
  }
  memcpy(c->hinges, quads, (size_t)nhinges * 4 * sizeof(int));
  for (int k = 0; k < nhinges; k++) {
    /* A compliance of exactly zero is an infinitely stiff hinge, which in
     * XPBD divides by nothing and in cloth behaves like sheet metal. The
     * caller is expected to pass a real one; this only refuses to divide. */
    const float a = alphas ? alphas[k] : 0.0f;
    c->hinge_alpha[k] = (a > 0.0f) ? a : 1e-9f;
  }
  c->nhinges = nhinges;
  if (c->bend_sweeps <= 0) {
    c->bend_sweeps = 8;
  }
  return nhinges;
}

int sc_hinge_count(const ScCloth *c)
{
  return c ? c->nhinges : 0;
}

void sc_set_bend_sweeps(ScCloth *c, int sweeps)
{
  if (c) {
    c->bend_sweeps = (sweeps < 0) ? 0 : sweeps;
  }
}

void sc_step(ScCloth *c, float dt, int substeps)
{
  if (!c || substeps < 1) {
    return;
  }
  const float h = dt / (float)substeps;
  const float inv_mass = (c->mass > 0.0f) ? 1.0f / c->mass : 0.0f;
  const size_t fbytes = sizeof(float) * (size_t)c->n;

  /* The thread is fed once per FRAME: it is cm of thread per second, not per
   * solver iteration. Feeding per substep would multiply the sewing speed by
   * the substep count and make "4 cm/s" mean nothing. */
  feed_stitches(c, dt);

  if (c->implicit && c->nsprings > 0) {
    if (!cg_alloc(c)) {
      return;
    }
    for (int s = 0; s < substeps; s++) {
      implicit_substep(c, h);
      /* Bending projects positions AFTER they are integrated and BEFORE
       * contact, the same order app/js/cloth.js uses: a fold resolved after
       * the body has pushed the cloth out would push it back in. */
      bend_substep(c, h);
      stitch_substep(c, h);
      /* Volume before the limit, so the limit keeps the last word it already
       * had. See sc_set_volume: where the two disagree the fabric's ceiling
       * wins and sc_volume_residual says by how much. */
      volume_substep(c);
      /* The limit gets the last word before contact: a seam that closed by
       * stretching the cloth is pulled back here, which is what makes the
       * residual gap the measurement rather than the fabric's length. */
      strain_substep(c);
      resolve_colliders(c);
    }
    volume_measure(c);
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
    bend_substep(c, h);
    stitch_substep(c, h);
    volume_substep(c);
    strain_substep(c);
    resolve_colliders(c);
  }
  volume_measure(c);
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
  /* Honest about the holes, which is what this function is for: nothing in
   * this file bends cloth or sews it. See the header. */
  out->bending = 1;  /* sc_set_hinges, 2026-10-17 */
  out->stitches = 1; /* sc_set_stitches, 2026-10-17 */
  out->strain_limit = 1; /* sc_set_strain_limit, 2026-10-17 */
  out->volume = 1; /* sc_set_volume, 2026-11-29 */
}
