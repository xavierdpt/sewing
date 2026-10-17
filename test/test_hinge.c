/* The dihedral hinge: does it flatten a fold, and is its gradient the
 * derivative it claims to be?
 *
 * The gradient is checked against a numerical derivative because a sign flip
 * in it is invisible in the algebra and unmistakable in the cloth -- it drives
 * every fold further open instead of closing it. app/js/cloth.js's test suite
 * checks the same thing about the same formula, which is the point: the two
 * implementations have to agree, and the way to know is to hold both to the
 * same measurement. */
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
static void check_true(const char *what, int ok, const char *saw)
{
  if (!ok) fails++;
  printf("  %-46s %12s  %s\n", what, saw, ok ? "ok" : "FAIL");
}

/* Two triangles sharing the edge (2, 3), folded about it by `deg`.
 *   0 = apex A, 1 = apex B, 2 and 3 = the shared edge. */
static void fold_positions(float *p, double deg)
{
  const double t = deg * M_PI / 180.0;
  p[0] = -10.0f; p[1] = 0.0f; p[2] = 0.0f;              /* apex A */
  p[3] = (float)(10.0 * cos(t)); p[4] = 0.0f; p[5] = (float)(10.0 * sin(t));
  p[6] = 0.0f; p[7] = -5.0f; p[8] = 0.0f;               /* edge */
  p[9] = 0.0f; p[10] = 5.0f; p[11] = 0.0f;
}

/* theta, computed independently of the solver: the angle between the two face
 * normals, signed along the shared edge. */
static double theta_of(const float *p)
{
  const double ex = p[9] - p[6], ey = p[10] - p[7], ez = p[11] - p[8];
  const double el = sqrt(ex * ex + ey * ey + ez * ez);
  const double ux = ex / el, uy = ey / el, uz = ez / el;
  const double ax = p[0] - p[6], ay = p[1] - p[7], az = p[2] - p[8];
  const double bx = p[3] - p[6], by = p[4] - p[7], bz = p[5] - p[8];
  double nax = ey * az - ez * ay, nay = ez * ax - ex * az, naz = ex * ay - ey * ax;
  double nbx = by * ez - bz * ey, nby = bz * ex - bx * ez, nbz = bx * ey - by * ex;
  const double na = sqrt(nax * nax + nay * nay + naz * naz);
  const double nb = sqrt(nbx * nbx + nby * nby + nbz * nbz);
  nax /= na; nay /= na; naz /= na;
  nbx /= nb; nby /= nb; nbz /= nb;
  const double cosT = nax * nbx + nay * nby + naz * nbz;
  const double cx = nay * nbz - naz * nby;
  const double cy = naz * nbx - nax * nbz;
  const double cz = nax * nby - nay * nbx;
  return atan2(cx * ux + cy * uy + cz * uz, cosT);
}

static ScCloth *hinged(double deg, float alpha, int sweeps)
{
  float p[12];
  fold_positions(p, deg);
  ScCloth *c = sc_create(4, p);
  const int quad[4] = {0, 1, 2, 3};
  sc_set_hinges(c, 1, quad, &alpha);
  sc_set_bend_sweeps(c, sweeps);
  sc_set_fabric(c, 1.0f, 0.0f, 1.0f);  /* no springs, no damping: bending alone */
  sc_set_gravity(c, 0.0f, 0.0f, 0.0f); /* nothing but the hinge may move it */
  return c;
}

int main(void)
{
  printf("the capability is reported\n");
  {
    ScCapabilities caps;
    memset(&caps, 0, sizeof caps);
    sc_capabilities(&caps);
    check("bending is implemented", caps.bending, 1, 0);
    check("and the stitch feed, which landed with it", caps.stitches, 1, 0);
  }

  printf("\nflat cloth is left alone\n");
  {
    ScCloth *c = hinged(0.0, 1e-7f, 8);   /* 0 deg of fold: the flat strip */
    float before[12];
    memcpy(before, sc_positions(c), sizeof before);
    for (int f = 0; f < 60; f++) sc_step(c, 1.0f / 60.0f, 4);
    const float *p = sc_positions(c);
    double moved = 0.0;
    for (int i = 0; i < 12; i++) moved = fmax(moved, fabs(p[i] - before[i]));
    check("nothing moved, cm", moved, 0.0, 1e-4);
    check("and theta is still zero", theta_of(p), 0.0, 1e-5);
    sc_destroy(c);
  }

  printf("\na fold is driven flat, and only towards flat\n");
  {
    ScCloth *c = hinged(90.0, 1e-7f, 8);
    double prev = fabs(theta_of(sc_positions(c)));
    check("the fold starts at 90 deg", prev * 180.0 / M_PI, 90.0, 1e-3);
    int monotone = 1;
    for (int f = 0; f < 120; f++) {
      sc_step(c, 1.0f / 60.0f, 4);
      const double now = fabs(theta_of(sc_positions(c)));
      if (now > prev + 1e-6) monotone = 0;
      prev = now;
    }
    check_true("it never folded further", monotone, monotone ? "monotone" : "went up");
    check("and it ends flat, deg", prev * 180.0 / M_PI, 0.0, 1.0);
    sc_destroy(c);
  }

  printf("\nthe fold goes the other way too -- the sign is carried\n");
  {
    ScCloth *c = hinged(-90.0, 1e-7f, 8);
    for (int f = 0; f < 120; f++) sc_step(c, 1.0f / 60.0f, 4);
    check("ends flat from the other side, deg",
          fabs(theta_of(sc_positions(c))) * 180.0 / M_PI, 0.0, 1.0);
    sc_destroy(c);
  }

  printf("\na stiffer hinge flattens faster than a softer one\n");
  {
    double left[2];
    const float alphas[2] = {1e-5f, 1e-8f};   /* soft, stiff */
    for (int i = 0; i < 2; i++) {
      ScCloth *c = hinged(90.0, alphas[i], 8);
      for (int f = 0; f < 10; f++) sc_step(c, 1.0f / 60.0f, 4);
      left[i] = fabs(theta_of(sc_positions(c))) * 180.0 / M_PI;
      sc_destroy(c);
    }
    printf("    after 10 frames: soft %.2f deg, stiff %.2f deg left\n", left[0], left[1]);
    check_true("the stiff one is further along", left[1] < left[0],
               left[1] < left[0] ? "yes" : "no");
  }

  printf("\nthe gradient is the derivative it claims to be\n");
  {
    /* One sweep's correction is lambda * w * grad, so the direction each
     * vertex moves IS its gradient direction. Perturb along that and check
     * theta changes the way the analytic gradient predicts: dtheta/ds > 0
     * towards flat, for every one of the four vertices. */
    float p0[12];
    fold_positions(p0, 90.0);
    const double t0 = theta_of(p0);
    ScCloth *c = hinged(90.0, 1e-9f, 1);
    sc_step(c, 1.0f / 60.0f, 1);
    const float *p1 = sc_positions(c);
    int all_towards = 1;
    double worst = 0.0;
    for (int v = 0; v < 4; v++) {
      double d[3];
      double len = 0.0;
      for (int i = 0; i < 3; i++) {
        d[i] = p1[v * 3 + i] - p0[v * 3 + i];
        len += d[i] * d[i];
      }
      len = sqrt(len);
      if (len < 1e-9) continue;              /* this vertex did not move */
      float probe[12];
      memcpy(probe, p0, sizeof probe);
      const double eps = 1e-3;
      for (int i = 0; i < 3; i++) probe[v * 3 + i] += (float)(eps * d[i] / len);
      const double t1 = theta_of(probe);
      printf("    vertex %d: |theta| %.6f -> %.6f rad\n", v, fabs(t0), fabs(t1));
      /* Towards flat means |theta| smaller -- and the sign of theta itself is
       * the fold's direction, which at 90 deg of this fold is NEGATIVE. The
       * first version of this test asserted t1 < t0 and failed on a correct
       * gradient, which is the same mistake as rule 2's: a comparison that is
       * right about the wrong quantity. The magnitude is the directional
       * derivative, which must be non-zero or the gradient points nowhere. */
      if (!(fabs(t1) < fabs(t0))) all_towards = 0;
      worst = fmax(worst, fabs(t1 - t0) / eps);
    }
    check_true("every vertex moved towards flat", all_towards,
               all_towards ? "all four" : "one went the wrong way");
    check_true("and the derivative is not zero", worst > 1e-3, worst > 1e-3 ? "finite" : "flat");
    sc_destroy(c);
  }

  printf("\n%s\n", fails ? "HINGE TESTS FAILED" : "hinge behaves as the header promises");
  return fails ? 1 : 0;
}
