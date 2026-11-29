/* The volume of a closed mesh, and holding it there.
 *
 * A garment is an open sheet and has no volume. This stage exists for a BODY:
 * an envelope of extensible material over a skeleton, whose interior has to
 * redistribute rather than vanish when a joint bends
 * (`todos/arms-spec.md` section 7a in the sewing repository).
 *
 * It is built and tested BEFORE anything calls it, on purpose. The question
 * worth answering cheaply is not "does a volume constraint exist" but "does
 * it fight the strain limiter", and the last section here is that measurement
 * rather than an assertion -- nobody can say in advance what the right
 * residual is when a fabric ceiling and an interior pressure disagree. */
#include <stdio.h>
#include <math.h>
#include <string.h>
#include "../include/sewcloth.h"

static int fails = 0;
static void check(const char *what, double got, double want, double tol)
{
  const int ok = fabs(got - want) <= tol;
  if (!ok) fails++;
  printf("  %-46s %12.6f  want %12.6f  %s\n", what, got, want, ok ? "ok" : "FAIL");
}
static void check_true(const char *what, int ok)
{
  if (!ok) fails++;
  printf("  %-46s %12s               %s\n", what, ok ? "" : "", ok ? "ok" : "FAIL");
}

/* A cube of side `a`, corner at the origin. Eight vertices, twelve triangles,
 * every one wound counter-clockwise seen from OUTSIDE -- which is what makes
 * the volume come out positive, and is the convention the header states. */
#define CUBE_FACES 12
static const int CUBE_TRIS[CUBE_FACES * 3] = {
  0, 2, 1,  1, 2, 3,          /* z = 0, seen from below */
  4, 5, 6,  5, 7, 6,          /* z = a, seen from above */
  0, 1, 4,  1, 5, 4,          /* y = 0 */
  2, 6, 3,  3, 6, 7,          /* y = a */
  0, 4, 2,  2, 4, 6,          /* x = 0 */
  1, 3, 5,  3, 7, 5,          /* x = a */
};

static void cube_positions(float *p, float a)
{
  for (int i = 0; i < 8; i++) {
    p[i * 3 + 0] = (i & 1) ? a : 0.0f;
    p[i * 3 + 1] = (i & 2) ? a : 0.0f;
    p[i * 3 + 2] = (i & 4) ? a : 0.0f;
  }
}

/* The twelve cube edges, as springs, so the mesh has something to resist
 * with and so the strain limiter has something to limit. */
#define CUBE_EDGES 12
static const int CUBE_PAIRS[CUBE_EDGES * 2] = {
  0, 1,  2, 3,  4, 5,  6, 7,
  0, 2,  1, 3,  4, 6,  5, 7,
  0, 4,  1, 5,  2, 6,  3, 7,
};

static ScCloth *cube(float a)
{
  float p[24];
  cube_positions(p, a);
  ScCloth *c = sc_create(8, p);
  sc_set_faces(c, CUBE_FACES, CUBE_TRIS);
  sc_set_springs(c, CUBE_EDGES, CUBE_PAIRS);
  sc_set_fabric(c, 1.0f, 50.0f, 0.9f);
  sc_set_implicit(c, 1);
  sc_set_gravity(c, 0.0f, 0.0f, 0.0f);     /* the volume alone, no falling */
  return c;
}

int main(void)
{
  printf("the volume of a closed mesh is its volume\n");
  {
    ScCloth *c = cube(10.0f);
    check("a 10 cm cube encloses 1000 cm3", sc_volume(c), 1000.0, 1e-3);
    check("twelve faces accepted", sc_face_count(c), 12, 0);
    sc_destroy(c);

    /* Scale is cubic, which is the one property a surface-area bug would not
     * reproduce: a 2 cm cube is 8 cm3, not 4. */
    ScCloth *s = cube(2.0f);
    check("a 2 cm cube encloses 8 cm3", sc_volume(s), 8.0, 1e-4);
    sc_destroy(s);
  }

  printf("\nthe sign is the winding, and the origin does not matter\n");
  {
    /* Reverse every triangle: the same shape, read inside out. */
    int flipped[CUBE_FACES * 3];
    for (int f = 0; f < CUBE_FACES; f++) {
      flipped[f * 3 + 0] = CUBE_TRIS[f * 3 + 0];
      flipped[f * 3 + 1] = CUBE_TRIS[f * 3 + 2];
      flipped[f * 3 + 2] = CUBE_TRIS[f * 3 + 1];
    }
    float p[24];
    cube_positions(p, 10.0f);
    ScCloth *c = sc_create(8, p);
    sc_set_faces(c, CUBE_FACES, flipped);
    check("reversed winding gives -1000 cm3", sc_volume(c), -1000.0, 1e-3);
    sc_destroy(c);

    /* Move the cube away from the origin. The divergence sum telescopes, so
     * the answer cannot depend on where the origin sits -- and if it did, a
     * body sitting 100 cm above the floor would have a different volume from
     * the same body at the origin. */
    float q[24];
    cube_positions(q, 10.0f);
    for (int i = 0; i < 8; i++) {
      q[i * 3 + 0] += 137.0f; q[i * 3 + 1] -= 42.0f; q[i * 3 + 2] += 999.0f;
    }
    ScCloth *d = sc_create(8, q);
    sc_set_faces(d, CUBE_FACES, CUBE_TRIS);
    check("the same cube, far from the origin", sc_volume(d), 1000.0, 2e-1);
    sc_destroy(d);
  }

  printf("\nno faces means no volume and no constraint\n");
  {
    float p[24];
    cube_positions(p, 10.0f);
    ScCloth *c = sc_create(8, p);
    check("volume of a mesh with no faces", sc_volume(c), 0.0, 0.0);
    check("faces refused when an index is not a vertex",
          sc_set_faces(c, 1, (const int[]){0, 1, 99}), 0, 0);
    check("and none were kept", sc_face_count(c), 0, 0);
    sc_destroy(c);
  }

  printf("\nthe default is off: a cloth that sets no volume is unchanged\n");
  {
    /* The regression that matters. Everything already in this solver has to
     * behave as it did, so the test is not "is the volume held" but "are the
     * positions identical" -- bit for bit, with the faces set and the
     * constraint left alone. */
    ScCloth *with = cube(10.0f);
    ScCloth *without = cube(10.0f);
    sc_set_faces(without, 0, NULL);
    sc_set_gravity(with, 0.0f, 0.0f, -981.0f);
    sc_set_gravity(without, 0.0f, 0.0f, -981.0f);
    sc_set_pinned(with, 0, 1);
    sc_set_pinned(without, 0, 1);
    for (int f = 0; f < 30; f++) {
      sc_step(with, 1.0f / 60.0f, 4);
      sc_step(without, 1.0f / 60.0f, 4);
    }
    const float *a = sc_positions(with), *b = sc_positions(without);
    int same = 1;
    for (int k = 0; k < 24; k++) {
      if (a[k] != b[k]) same = 0;
    }
    check_true("faces set but no target: identical, bit for bit", same);
    sc_destroy(with);
    sc_destroy(without);
  }

  printf("\na squashed mesh gets its content back\n");
  {
    ScCloth *c = cube(10.0f);
    sc_set_volume(c, 0.0f, 1.0f);         /* 0 = hold whatever it has now */
    check("the captured target", sc_volume(c), 1000.0, 1e-3);

    /* Squash it: push the top face down by 4 cm, which costs 40 % of the
     * volume. The four bottom vertices are pinned so the mesh cannot simply
     * translate out of the way. */
    for (int i = 0; i < 4; i++) {
      sc_set_pinned(c, i, 1);
    }
    float p[24];
    cube_positions(p, 10.0f);
    for (int i = 4; i < 8; i++) {
      p[i * 3 + 2] = 6.0f;
    }
    ScCloth *d = sc_create(8, p);
    sc_set_faces(d, CUBE_FACES, CUBE_TRIS);
    check("squashed to 6 cm it holds 600 cm3", sc_volume(d), 600.0, 1e-3);
    sc_destroy(d);

    /* Now the real run: same squash, but with the constraint on. */
    ScCloth *e = sc_create(8, p);
    sc_set_faces(e, CUBE_FACES, CUBE_TRIS);
    sc_set_springs(e, CUBE_EDGES, CUBE_PAIRS);
    sc_set_fabric(e, 1.0f, 50.0f, 0.9f);
    sc_set_implicit(e, 1);
    sc_set_gravity(e, 0.0f, 0.0f, 0.0f);
    for (int i = 0; i < 4; i++) {
      sc_set_pinned(e, i, 1);
    }
    sc_set_volume(e, 1000.0f, 1.0f);      /* the volume it had unsquashed */
    const double before = sc_volume(e);
    for (int f = 0; f < 120; f++) {
      sc_step(e, 1.0f / 60.0f, 4);
    }
    const double after = sc_volume(e);
    printf("  %-46s %12.3f -> %9.3f cm3\n", "squashed, then 2 s of constraint",
           before, after);
    check_true("it recovers most of the lost volume", after > 900.0);
    check("and the residual says so", sc_volume_residual(e), 0.0, 0.01);
    sc_destroy(e);
    sc_destroy(c);
  }

  printf("\nWHAT HAPPENS WHEN THE STRAIN LIMIT DISAGREES -- measured, not asserted\n");
  {
    /* The question this whole stage was built early to answer. The cube is
     * squashed, the volume constraint wants it inflated, and the strain limit
     * forbids the edges from growing by more than a few per cent. They cannot
     * both be satisfied. The header says the limit wins and the volume
     * residual records the shortfall; this prints it. */
    printf("  %-14s %12s %14s %14s\n", "strain limit", "volume", "vol residual", "strain resid");
    const float limits[] = {0.0f, 0.30f, 0.10f, 0.061f, 0.02f};
    for (unsigned k = 0; k < sizeof limits / sizeof limits[0]; k++) {
      float p[24];
      cube_positions(p, 10.0f);
      for (int i = 4; i < 8; i++) {
        p[i * 3 + 2] = 6.0f;
      }
      ScCloth *c = sc_create(8, p);
      sc_set_faces(c, CUBE_FACES, CUBE_TRIS);
      sc_set_springs(c, CUBE_EDGES, CUBE_PAIRS);
      sc_set_fabric(c, 1.0f, 50.0f, 0.9f);
      sc_set_implicit(c, 1);
      sc_set_gravity(c, 0.0f, 0.0f, 0.0f);
      for (int i = 0; i < 4; i++) {
        sc_set_pinned(c, i, 1);
      }
      sc_set_volume(c, 1000.0f, 1.0f);
      if (limits[k] > 0.0f) {
        sc_set_strain_limit(c, limits[k], 200, 1e-4f);
      }
      for (int f = 0; f < 120; f++) {
        sc_step(c, 1.0f / 60.0f, 4);
      }
      if (limits[k] > 0.0f) {
        printf("  %13.3f %12.2f %13.3f %14.5f\n", limits[k], sc_volume(c),
               sc_volume_residual(c), sc_strain_residual(c));
      }
      else {
        printf("  %13s %12.2f %13.3f %14s\n", "none", sc_volume(c),
               sc_volume_residual(c), "-");
      }
      /* Whatever the two agree on, the fabric's ceiling must still hold: that
       * is the invariant the ordering in sc_step exists to protect, and the
       * only thing asserted in this section. */
      if (limits[k] > 0.0f) {
        check_true("the strain limit still held", sc_strain_residual(c) <= 1e-3f);
      }
      sc_destroy(c);
    }
  }

  printf("\nthe capability is reported\n");
  {
    ScCapabilities caps;
    memset(&caps, 0, sizeof caps);
    sc_capabilities(&caps);
    check("volume", caps.volume, 1, 0);
  }

  printf("\n%s\n", fails ? "VOLUME TESTS FAILED"
                         : "the volume constraint behaves as the header promises");
  return fails ? 1 : 0;
}
