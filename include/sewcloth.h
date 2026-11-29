/* SPDX-License-Identifier: GPL-2.0-or-later
 *
 * sewcloth -- a cloth solver that three.js can call directly.
 *
 * IT SEWS AS OF 2026-10-17, and did not before. The name is this PROJECT's --
 * the project is about sewing garments, and this is its solver -- and before
 * that date it had misled a reader into assuming a sewing implementation was
 * started here and abandoned. Nothing had been. What is here now is the
 * dihedral hinge (sc_set_hinges) and the constant-rate stitch feed
 * (sc_set_stitches), both taken from app/js/cloth.js, which is the
 * implementation they are checked against. sc_capabilities() reports both.
 *
 * WHAT STILL CALLS THE OLD ONE. The viewer's W key sews through cloth.js
 * until docs/19-todo.md item 1 step 5 wires it here; a library capability is
 * not a feature until something a person presses calls it. What sews is the constant-rate feed in
 * app/js/cloth.js, which measurably beats Blender's own sewing springs
 * (0.024 cm against 9.2 cm) and is queued to move here -- as a constraint
 * projection stage, not as springs. docs/19-todo.md has the design.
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

/** Bending, as a dihedral hinge over each pair of triangles sharing an edge.
 *
 * NOT A SPRING, and that is the whole point. Blender's bending is a spring
 * across the two apexes, which docs/20-fork.md section 9 measures allowing
 * 26.6 % strain at p95; this is the constraint app/js/cloth.js uses -- the
 * dihedral angle driven to zero with an XPBD compliance, the multiplier
 * accumulated across a substep's sweeps so the pass cannot feed energy in.
 *
 * `quads` is 4 indices per hinge in the order (apex A, apex B, edge, edge),
 * matching `cloth.js`'s own hinge tuples so the two can be compared tuple by
 * tuple. `alphas` is the compliance per hinge, in the same units: the caller
 * computes it from the fabric's bending length and the stencil's geometry,
 * because that decision belongs in one place and that place already exists.
 *
 * Returns the number of hinges accepted, 0 on failure.
 *
 * Wired to nothing yet: W still sews through cloth.js. docs/19-todo.md item 1
 * step 5 is the step that changes that, and until it lands this is a library
 * capability with no caller -- which is why sc_capabilities() reports what it
 * reports and the smoke test checks the two agree. */
int sc_set_hinges(ScCloth *c, int nhinges, const int *quads, const float *alphas);

/** The strain limit: how far the cloth may be pulled before it stops yielding.
 *
 * A HARD CEILING, not a stiffness. Springs -- including this solver's, and
 * Blender's -- let a loaded fabric stretch as far as the load demands; woven
 * cloth does not, and docs/20-fork.md section 9 measures Blender's own
 * defaults allowing 26.6 % strain at p95. `max_strain` is the fabric's
 * measured limit (a 6.1 % floor across the wovens in app/js/cloth.js's
 * FABRICS, 25 % for jersey), applied by sweeping every spring and pulling
 * back only those past it.
 *
 * `passes` is the sweep budget: the pass stops early as soon as no spring is
 * over by more than `tol` of its rest length, so a garment that is not
 * straining costs one sweep.
 *
 * WHY IT MATTERS HERE, measured: sewing the four-panel skirt through this
 * solver without it left 34.5 % peak strain where app/js/cloth.js leaves
 * 1.9 %, and the drape afterwards put 0.38 % of the cloth inside the body
 * instead of 0.11 %. A seam closed by stretching the cloth to it is not a
 * seam that will sew. */
void sc_set_strain_limit(ScCloth *c, float max_strain, int passes, float tol);

/** The worst overshoot the last step could not pull back, as a fraction of
 *  rest length: 0 means the limit held everywhere. Reported rather than
 *  asserted, because a limit that silently fails to converge is a number
 *  nobody can act on. */
float sc_strain_residual(const ScCloth *c);

/** Faces: a closed triangle mesh over the same vertices, `nfaces` index
 *  triples. NOTHING in the solver needs them except the volume constraint
 *  below -- springs, hinges and stitches all work from edges -- so they are
 *  set separately rather than being part of `sc_create`.
 *
 *  The winding decides the sign of the volume: counter-clockwise seen from
 *  outside gives a positive one. Returns the number of faces accepted. */
int sc_set_faces(ScCloth *c, int nfaces, const int *tris);
int sc_face_count(const ScCloth *c);

/** The volume the closed mesh encloses, cm^3, by the divergence theorem over
 *  the faces. 0 when no faces are set -- this cannot distinguish that from a
 *  genuinely flat mesh, and does not try to. */
float sc_volume(const ScCloth *c);

/** Hold the enclosed volume at `target_cm3`: ONE global constraint over every
 *  vertex of the faces, projected once per substep.
 *
 *  WHAT IT IS FOR. A garment is an open sheet and has no volume. This exists
 *  for a BODY: an envelope of extensible material over a skeleton, whose
 *  interior has to redistribute rather than disappear when a joint bends.
 *  `todos/arms-spec.md` section 7a in the sewing repository is the proposal
 *  it was built for, and it is built BEFORE any caller on purpose -- a
 *  constraint that fights the strain limiter is worth discovering against the
 *  drop test rather than after a body has been built on it.
 *
 *  `target_cm3` of 0 or less captures whatever volume the mesh has at the
 *  moment of the call, which is what a rest shape wants. `stiffness` is 0..1
 *  and 0 disables the constraint, which is the default: a cloth that sets no
 *  faces and no target behaves exactly as it did before this existed.
 *
 *  ORDER. It projects BEFORE the strain limit, not after, so the limit keeps
 *  the last word it already had: nothing leaves a substep stretched past the
 *  fabric's ceiling. The cost is that the volume is then NOT met exactly
 *  wherever the limit binds, and `sc_volume_residual` is how much. That
 *  competition is a property of the pair, not a bug in either. */
void sc_set_volume(ScCloth *c, float target_cm3, float stiffness);

/** Signed fraction of the target the last step could not recover:
 *  (volume - target) / target, measured at the END of the step rather than
 *  inside the projection -- the strain limit and contact both run afterwards
 *  and both can undo part of it. Reported rather than asserted, for the same
 *  reason as `sc_strain_residual`: negative means the volume is short, which
 *  is what it will be whenever the fabric's ceiling binds. */
float sc_volume_residual(const ScCloth *c);

/** Stitches: the seams, drawn closed at a constant rate.
 *
 * THIS IS THE ALGORITHM THE PROJECT KEEPS, and the reason it is here rather
 * than Blender's. Blender's sewing springs leave this project's four-panel
 * skirt 9.2 cm open where this feed closes it to 0.024 cm (docs/16-solvers.md
 * section 2), so what moved into wasm is this, not that.
 *
 * A stitch is a pair of vertices that are the same point of the garment, cut
 * on different pieces. The constraint is to the stitch's own REST length, not
 * to zero, and the rest is fed down at `sc_set_sew_speed` -- pulling straight
 * to zero applies a constant force over the whole 20-40 cm of travel and
 * accelerates the pieces the entire way, a catapult rather than a seam.
 *
 * Two properties carry the measurement, and both are the point:
 *   ONE-SIDED. A thread pushes nothing: slack does nothing at all.
 *   FORCE-LIMITED. The accumulated multiplier clamps at `max_gf` gram-force,
 *   so a seam that cannot close SATURATES and stays open by however much it
 *   stays open. That residual is the answer to "will this pattern sew", and
 *   forcing the seam shut is exactly what throws it away.
 *
 * `rest` may be NULL, in which case each stitch starts at the gap it has.
 * Returns the number of stitches accepted. */
int sc_set_stitches(ScCloth *c, int nstitches, const int *pairs, const float *rest);

/** Compliance, force limit in gram-force, and a 0..1 scale on the limit.
 *  The compliance wants to be SOFTER than the cloth's own, so that when seam
 *  and fabric disagree the seam yields and the fabric keeps its shape. */
void sc_set_stitch_params(ScCloth *c, float alpha, float max_gf, float strength);

/** Feed rate in cm/s, and how far the cloth may lag before the feed waits for
 *  it rather than demanding more. Zero stops the feed where it is. */
void sc_set_sew_speed(ScCloth *c, float cm_per_sec, float slack_cm);

/** Put the thread in, or take it out: an unarmed stitch is one nobody has
 *  started sewing, and it has no gap to speak of. */
void sc_arm_stitches(ScCloth *c, int on);

/** Per stitch, into a caller-provided array of at least sc_stitch_count():
 *  the current gap in cm, and the tension in gram-force. A scalar worst case
 *  over these is NOT a substitute -- which seam, and by how much, is the
 *  question a fitting asks. Each returns how many were written. */
int sc_stitch_gaps(const ScCloth *c, float *out);
int sc_stitch_tensions(const ScCloth *c, float *out);
/** The hardest each stitch ever had to pull, gram-force. This is the one a
 *  seam report is built from: `sc_stitch_tensions` is the LAST substep's
 *  pull, which is near zero whenever the cloth has caught up with the feed,
 *  and reading that as "the tension in this seam" understates it by the whole
 *  of the work the thread did. */
int sc_stitch_peaks(const ScCloth *c, float *out);
/** The rest length each stitch is currently held at, cm: what the feed has
 *  taken up so far. A caller keeping its own stitch records in step with the
 *  solver's needs this, not just the maximum. */
int sc_stitch_rests(const ScCloth *c, float *out);
int sc_stitch_count(const ScCloth *c);

/** The largest rest length still to be taken up, cm: 0 when the feed is done.
 *  `sc_is_sewing` is that, as a question. */
float sc_feed_left(const ScCloth *c);
int sc_is_sewing(const ScCloth *c);

/** How many hinges are set, and how many sweeps each substep gives them. */
int sc_hinge_count(const ScCloth *c);
void sc_set_bend_sweeps(ScCloth *c, int sweeps);

/** What is actually implemented, so a caller can refuse to guess. */
typedef struct ScCapabilities {
  int gravity;    /* integrator and external forces */
  int springs;    /* linear springs */
  int implicit;   /* implicit solve rather than explicit stepping */
  int collision;  /* contact against a collider */
  int self_collision;
  /* The two that are NOT here yet, reported rather than left to be inferred
   * from the function list or guessed at from the name. A caller that needs
   * either of these needs app/js/cloth.js, and the day they land here is the
   * day these read 1. Appended at the end on purpose: a reader of the first
   * five fields is unaffected. */
  int bending;    /* dihedral hinges: 1 since 2026-10-17 */
  int stitches;   /* seams drawn closed at a constant rate: 1 since 2026-10-17 */
  int strain_limit; /* the fabric's measured ceiling on stretch: 1 since 2026-10-17 */
  int volume;     /* a closed mesh held at a target volume: 1 since 2026-11-29 */
} ScCapabilities;
void sc_capabilities(ScCapabilities *out);

#ifdef __cplusplus
}
#endif
#endif /* SEWCLOTH_H */
