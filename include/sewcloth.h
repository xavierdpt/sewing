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

/* ------------------------------------------------------------------ */
/* Colliders.
 *
 * ANALYTIC ONLY, for now, and the difference from the reference is worth
 * stating rather than discovering: Blender tests triangle against triangle
 * through a BVH and distributes the response by barycentric coordinates.
 * These are exact surfaces with the response applied per vertex, which is
 * cheaper and has no broad phase at all -- but it cannot collide against an
 * arbitrary mesh, and it cannot see a facet passing between two vertices.
 * A mesh collider needs the BVH; that is the next increment, not this one.
 */

/** Half-space: the cloth stays where dot(n, x) >= d. */
int sc_add_plane(ScCloth *c, float nx, float ny, float nz, float d);
/** Sphere the cloth stays outside of. */
int sc_add_sphere(ScCloth *c, float cx, float cy, float cz, float radius);
void sc_clear_colliders(ScCloth *c);

/** A sampled signed distance field: the body, or anything else.
 *
 * `d` is nx*ny*nz samples of signed distance, negative inside, in the order
 * x fastest. The field is COPIED, so the caller may free its own.
 *
 * Why a grid rather than triangles: an SDF answers inside / how far / which
 * way out in constant time with a continuous gradient, which is what a
 * time-stepped solver needs. A nearest-sample-and-tangent-plane query is NOT
 * that, and gives a normal that jumps from sample to sample.
 *
 * WHAT IT CANNOT DO, and the number that bounds it: this tests points. A
 * facet spanning a bulge dips below the surface between its vertices by
 * about L^2/8R -- 0.18 cm for 5 cm edges over a 17 cm radius. Keep the
 * thickness above that, or pass edge midpoints too (sc_set_sample_edges).
 */
int sc_set_sdf(ScCloth *c,
               const float *d,
               int nx, int ny, int nz,
               float ox, float oy, float oz,
               float spacing);

/** Also push out edge midpoints, not only vertices. Costs one extra sample
 *  per spring and removes the assumption above. */
void sc_set_sample_edges(ScCloth *c, int on);

/** Deepest penetration the last step had to correct, cm. Zero means the
 *  cloth was never inside anything. */
float sc_deepest(const ScCloth *c);

/** Separation held between cloth and collider, cm. Blender keeps the sum of
 *  two epsilons, one on each surface; this is that distance directly. */
void sc_set_thickness(ScCloth *c, float cm);
/** 0 slides freely, 1 stops dead tangentially. */
void sc_set_friction(ScCloth *c, float f);

/** Keep the cloth off itself.
 *
 * Vertex against vertex through a spatial hash, not triangle against
 * triangle: a pair closer than `distance` is pushed apart, and vertices
 * joined by a spring are skipped because being close is their job.
 *
 * What that means in practice: a fold is held open by `distance`, so the
 * cloth behaves as though it had that thickness. It does NOT stop a
 * triangle passing through a triangle between their vertices, which is what
 * Blender's version does. Set `distance` to about the mesh's edge length —
 * below that, two layers can slide past each other between samples. */
void sc_set_self_collision(ScCloth *c, int on, float distance);

/** Pairs pushed apart on the last step. */
int sc_self_contacts(const ScCloth *c);

/** Vertices the last step had to push out — zero means nothing touched. */
int sc_contacts(const ScCloth *c);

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
