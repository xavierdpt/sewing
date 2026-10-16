/* SPDX-License-Identifier: GPL-2.0-or-later
 *
 * sewcloth -- a cloth solver that three.js can call directly.
 *
 * THE TOP OF A TOP-DOWN/BOTTOM-UP BUILD. This header is the contract: it is
 * written before the solver behind it exists, so that the JS side and the
 * kernels underneath can both be built and tested against something fixed.
 * What is missing in between is listed in README.md and is missing on
 * purpose.
 *
 * ZERO-COPY BY DESIGN. sc_positions() returns a pointer into the module's
 * own memory. On the JS side that becomes a Float32Array view over
 * HEAPF32 and goes straight into a BufferGeometry attribute -- no marshalling
 * per frame, which is the whole reason to put a solver in wasm rather than
 * write one in JS.
 *
 * UNITS. Centimetres and seconds, matching the rest of this project
 * (docs/01-geometry.md). Gravity is therefore -981 cm/s^2, not -9.81.
 */

#ifndef SEWCLOTH_H
#define SEWCLOTH_H

#ifdef __cplusplus
extern "C" {
#endif

typedef struct ScCloth ScCloth;

/** A cloth of `nverts` vertices at `positions` (3 floats each, cm). */
ScCloth *sc_create(int nverts, const float *positions);
void sc_destroy(ScCloth *c);

/** Springs: `nsprings` index pairs, rest lengths computed from `positions`. */
int sc_set_springs(ScCloth *c, int nsprings, const int *pairs);

/** Hold a vertex in place. A pinned vertex is the waistband of a skirt. */
void sc_set_pinned(ScCloth *c, int index, int pinned);

void sc_set_gravity(ScCloth *c, float gx, float gy, float gz);
/** `mass` per vertex (g), `tension` spring stiffness, `damping` 0..1. */
void sc_set_fabric(ScCloth *c, float mass, float tension, float damping);

/** Advance by `dt` seconds in `substeps` equal steps. */
void sc_step(ScCloth *c, float dt, int substeps);

/** Live pointer to 3*nverts floats. Valid until sc_destroy. */
const float *sc_positions(const ScCloth *c);
const float *sc_velocities(const ScCloth *c);
int sc_vertex_count(const ScCloth *c);

/** Backward Euler instead of explicit stepping. Unconditionally stable, so
 *  `dt` is chosen for accuracy and contact rather than for survival. */
void sc_set_implicit(ScCloth *c, int on);
/** Iterations the last solve took — a solver that will not say how hard it
 *  worked cannot be trusted when it says it converged. */
int sc_cg_iterations(const ScCloth *c);

/** Largest stable `dt` for one substep at the current stiffness and mass.
 *  Explicit integration diverges above it; choose substeps from this rather
 *  than from a number that happened to work. */
float sc_max_stable_step(const ScCloth *c);

/** What is actually implemented, so a caller can refuse to guess. */
typedef struct ScCapabilities {
  int gravity;    /* integrator and external forces */
  int springs;    /* linear springs */
  int implicit;   /* implicit solve rather than explicit stepping */
  int collision;  /* contact against a collider */
  int self_collision;
} ScCapabilities;
void sc_capabilities(ScCapabilities *out);

#ifdef __cplusplus
}
#endif
#endif /* SEWCLOTH_H */
