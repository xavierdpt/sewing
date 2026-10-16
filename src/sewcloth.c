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
  free(c);
}

int sc_set_springs(ScCloth *c, int nsprings, const int *pairs)
{
  if (!c || nsprings < 0) {
    return 0;
  }
  free(c->pairs);
  free(c->rest);
  c->pairs = (int *)malloc((size_t)nsprings * 2 * sizeof(int));
  c->rest = (float *)malloc((size_t)nsprings * sizeof(float));
  if (!c->pairs || !c->rest) {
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

void sc_step(ScCloth *c, float dt, int substeps)
{
  if (!c || substeps < 1) {
    return;
  }
  const float h = dt / (float)substeps;
  const float inv_mass = (c->mass > 0.0f) ? 1.0f / c->mass : 0.0f;
  const size_t fbytes = sizeof(float) * (size_t)c->n;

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
  out->implicit = 0;
  out->collision = 0;
  out->self_collision = 0;
}
