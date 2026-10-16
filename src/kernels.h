/* SPDX-License-Identifier: GPL-2.0-or-later
 *
 * The bottom of the build: leaf operations small enough to be checked
 * exactly, with nothing above them to hide a mistake.
 *
 * All of them take structure-of-arrays input -- x[], y[], z[] rather than
 * an array of float[3]. That is the layout the Blender fork could not have,
 * because its block struct is shared with the rest of the program, and the
 * measurement that made it worth changing is in docs/20-fork.md section 7:
 * 31 % of every cache line fetched there is fields this arithmetic never
 * reads. Here nothing is shared, so the layout follows the arithmetic.
 *
 * SIMD comes later and goes BEHIND these names, so the scalar versions stay
 * as the reference a vector version is diffed against.
 */

#ifndef SEWCLOTH_KERNELS_H
#define SEWCLOTH_KERNELS_H

#include <stddef.h>

/* v += a * s, over n elements. The integrator's inner step. */
static inline void sc_axpy(float *restrict v, const float *restrict a, float s, int n)
{
  for (int i = 0; i < n; i++) {
    v[i] += a[i] * s;
  }
}

/* x += v * dt, with pinned entries left alone. Pins are a mask rather than a
 * branch so that a vector version needs no shuffling later. */
static inline void sc_integrate(float *restrict x,
                                const float *restrict v,
                                const unsigned char *restrict pinned,
                                float dt,
                                int n)
{
  for (int i = 0; i < n; i++) {
    const float keep = pinned[i] ? 0.0f : 1.0f;
    x[i] += v[i] * dt * keep;
  }
}

/* v = (v + g*dt) * damp, pinned entries forced to rest. */
static inline void sc_accelerate(float *restrict v,
                                 const unsigned char *restrict pinned,
                                 float g,
                                 float dt,
                                 float damp,
                                 int n)
{
  for (int i = 0; i < n; i++) {
    if (pinned[i]) {
      v[i] = 0.0f;
    }
    else {
      v[i] = (v[i] + g * dt) * damp;
    }
  }
}

/* Rest lengths from positions: the one place a spring's natural length is
 * decided, so a spring can never disagree with the cloth it was cut from. */
static inline float sc_dist3(const float *x, const float *y, const float *z, int a, int b)
{
  const float dx = x[a] - x[b], dy = y[a] - y[b], dz = z[a] - z[b];
  return __builtin_sqrtf(dx * dx + dy * dy + dz * dz);
}

#endif /* SEWCLOTH_KERNELS_H */
