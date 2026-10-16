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

/* Linear springs, accumulated into a force array.
 *
 * f = -k (|d| - rest) * dhat  -  damp * (relative velocity along dhat) * dhat
 *
 * Each spring writes to both its ends with equal and opposite force, so
 * momentum is conserved exactly however the loop is ordered -- which is what
 * lets this be parallelised later by partitioning springs rather than
 * vertices, the same trick the Blender fork needed for its matrix-vector
 * product (docs/20-fork.md step 13).
 *
 * A spring shorter than SC_TINY is skipped rather than normalised: dividing
 * by a near-zero length turns a coincident pair into an infinite force, and
 * one NaN in a cloth is every vertex in that cloth a few frames later.
 */
#define SC_TINY 1e-8f

static inline void sc_spring_forces(float *restrict fx,
                                    float *restrict fy,
                                    float *restrict fz,
                                    const float *restrict x,
                                    const float *restrict y,
                                    const float *restrict z,
                                    const float *restrict vx,
                                    const float *restrict vy,
                                    const float *restrict vz,
                                    const int *restrict pairs,
                                    const float *restrict rest,
                                    int nsprings,
                                    float k,
                                    float damp)
{
  for (int s = 0; s < nsprings; s++) {
    const int i = pairs[s * 2], j = pairs[s * 2 + 1];
    const float dx = x[i] - x[j], dy = y[i] - y[j], dz = z[i] - z[j];
    const float len2 = dx * dx + dy * dy + dz * dz;
    if (len2 < SC_TINY) {
      continue;
    }
    const float len = __builtin_sqrtf(len2);
    const float inv = 1.0f / len;
    const float ux = dx * inv, uy = dy * inv, uz = dz * inv;

    const float ext = len - rest[s];
    const float dv = (vx[i] - vx[j]) * ux + (vy[i] - vy[j]) * uy + (vz[i] - vz[j]) * uz;
    const float f = -k * ext - damp * dv;

    fx[i] += f * ux;
    fy[i] += f * uy;
    fz[i] += f * uz;
    fx[j] -= f * ux;
    fy[j] -= f * uy;
    fz[j] -= f * uz;
  }
}

/* v = (v + (f/m + g) dt) * drag, pinned entries forced to rest. */
static inline void sc_accelerate_f(float *restrict v,
                                   const float *restrict f,
                                   const unsigned char *restrict pinned,
                                   float inv_mass,
                                   float g,
                                   float dt,
                                   float drag,
                                   int n)
{
  for (int i = 0; i < n; i++) {
    if (pinned[i]) {
      v[i] = 0.0f;
    }
    else {
      v[i] = (v[i] + (f[i] * inv_mass + g) * dt) * drag;
    }
  }
}

/* -------------------------------------------------------------------- */
/* Implicit integration: the Jacobians, and the matrix that never exists.
 *
 * Backward Euler needs (M - h dF/dv - h^2 dF/dx) dv = h (f + h dF/dx v).
 * For a linear spring between i and j, with d = x_i - x_j and u = d/|d|:
 *
 *   dF_i/dx_i = -k [ (1 - L/|d|) (I - u u^T) + u u^T ]
 *   dF_i/dv_i = -c u u^T
 *
 * and the j-side entries are the negatives of those, which is why the whole
 * system can be applied WITHOUT ASSEMBLING A MATRIX: per spring, one 3x3
 * block B, and y_i += B (x_i - x_j), y_j -= B (x_i - x_j). The Blender fork
 * stores the same thing as an array of blocks with row and column indices
 * (docs/20-fork.md section 6); here the springs already are that list.
 *
 * ONE CLAMP, AND IT MATTERS. When |d| < L the spring is compressed and
 * (1 - L/|d|) goes negative, which makes the block indefinite and the
 * conjugate gradient meaningless -- CG assumes positive definite. Dropping
 * that term under compression is the standard remedy; the spring still
 * resists compression along u, it just stops trying to buckle sideways.
 */
static inline void sc_spring_block(float B[9],
                                   const float d[3],
                                   float len,
                                   float rest,
                                   float k,
                                   float c,
                                   float h)
{
  const float inv = 1.0f / len;
  const float ux = d[0] * inv, uy = d[1] * inv, uz = d[2] * inv;

  /* outer product u u^T */
  const float oxx = ux * ux, oxy = ux * uy, oxz = ux * uz;
  const float oyy = uy * uy, oyz = uy * uz, ozz = uz * uz;

  /* (1 - L/|d|), clamped at zero under compression */
  float g = 1.0f - rest * inv;
  if (g < 0.0f) {
    g = 0.0f;
  }

  /* dF/dx = -k [ g (I - uu^T) + uu^T ] ; dF/dv = -c uu^T
   * B = -(h^2 dF/dx + h dF/dv) = h^2 k [ g I + (1-g) uu^T ] + h c uu^T  */
  const float a = h * h * k * g;              /* the isotropic part */
  const float b = h * h * k * (1.0f - g) + h * c; /* along the spring */

  B[0] = a + b * oxx;  B[1] = b * oxy;      B[2] = b * oxz;
  B[3] = b * oxy;      B[4] = a + b * oyy;  B[5] = b * oyz;
  B[6] = b * oxz;      B[7] = b * oyz;      B[8] = a + b * ozz;
}

/* y = A x, with A never built: mass on the diagonal, one 3x3 per spring. */
static inline void sc_matvec(float *restrict yx, float *restrict yy, float *restrict yz,
                             const float *restrict xx, const float *restrict xy,
                             const float *restrict xz,
                             const float *restrict blocks,
                             const int *restrict pairs,
                             int nsprings,
                             float mass,
                             int n)
{
  for (int i = 0; i < n; i++) {
    yx[i] = mass * xx[i];
    yy[i] = mass * xy[i];
    yz[i] = mass * xz[i];
  }
  for (int s = 0; s < nsprings; s++) {
    const int i = pairs[s * 2], j = pairs[s * 2 + 1];
    const float *B = blocks + s * 9;
    const float dx = xx[i] - xx[j], dy = xy[i] - xy[j], dz = xz[i] - xz[j];
    const float px = B[0] * dx + B[1] * dy + B[2] * dz;
    const float py = B[3] * dx + B[4] * dy + B[5] * dz;
    const float pz = B[6] * dx + B[7] * dy + B[8] * dz;
    yx[i] += px; yy[i] += py; yz[i] += pz;
    yx[j] -= px; yy[j] -= py; yz[j] -= pz;
  }
}

/* Constraint filter: a pinned vertex's velocity change is zero, enforced
 * inside the solve rather than afterwards. Zeroing dv after CG would leave
 * the other vertices having solved against a pin that moved. */
static inline void sc_filter(float *restrict ax, float *restrict ay, float *restrict az,
                             const unsigned char *restrict pinned, int n)
{
  for (int i = 0; i < n; i++) {
    if (pinned[i]) {
      ax[i] = 0.0f; ay[i] = 0.0f; az[i] = 0.0f;
    }
  }
}

static inline double sc_dot(const float *ax, const float *ay, const float *az,
                            const float *bx, const float *by, const float *bz, int n)
{
  double acc = 0.0;
  for (int i = 0; i < n; i++) {
    acc += (double)ax[i] * bx[i] + (double)ay[i] * by[i] + (double)az[i] * bz[i];
  }
  return acc;
}

#endif /* SEWCLOTH_KERNELS_H */
