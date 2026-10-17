/* Backward Euler, against the same closed form and against the thing it
 * exists for: stiffness that explicit integration cannot survive. */
#include <stdio.h>
#include <math.h>
#include "../include/sewcloth.h"

static int fails = 0;
static void check(const char *what, double got, double want, double tol)
{
  const int ok = fabs(got - want) <= tol;
  if (!ok) fails++;
  printf("  %-46s %12.6f  want %12.6f  %s\n", what, got, want, ok ? "ok" : "FAIL");
}

static ScCloth *hanging(float L, float mass, float k, int implicit)
{
  const float p[6] = {0, 0, 0, 0, 0, -L};
  ScCloth *c = sc_create(2, p);
  const int pairs[2] = {0, 1};
  sc_set_springs(c, 1, pairs);
  sc_set_fabric(c, mass, k, 0.99f);
  sc_set_pinned(c, 0, 1);
  sc_set_implicit(c, implicit);
  /* These hang their mass along -z, which stopped being the default when
   * sewcloth's gravity was pointed at the project's own down (-y). Stated
   * here rather than inherited: a test that depends on a default is a test
   * that breaks when the default is corrected. */
  sc_set_gravity(c, 0.0f, 0.0f, -981.0f);
  return c;
}

int main(void)
{
  const double g = 981.0;

  printf("implicit: the same equilibrium as the closed form\n");
  {
    const float k = 2000.0f, m = 1.0f, L = 10.0f;
    ScCloth *c = hanging(L, m, k, 1);
    for (int f = 0; f < 400; f++) sc_step(c, 1.0f / 60.0f, 1);
    const float *p = sc_positions(c);
    check("extension = mg/k, implicit, 1 substep", -p[5] - L, (m * g) / k, 1e-3);
    printf("    (the last solve took %d CG iterations)\n", sc_cg_iterations(c));
    sc_destroy(c);
  }

  printf("\nstiffness that explicit integration cannot survive\n");
  {
    /* h_max for explicit here is 2/sqrt(k/m) = 2e-3 s; a 1/60 s step is
     * eight times past it, so the explicit path must diverge and the
     * implicit one must not. That gap is the whole argument for backward
     * Euler, stated as a test rather than as a claim. */
    const float k = 1000000.0f, m = 1.0f, L = 10.0f;
    ScCloth *e = hanging(L, m, k, 0);
    for (int f = 0; f < 120; f++) sc_step(e, 1.0f / 60.0f, 1);
    const float *pe = sc_positions(e);
    const int exploded = !isfinite(pe[5]) || fabsf(pe[5]) > 1e6f;
    printf("  %-46s %12s  %s\n", "explicit at k=1e6, 1 substep",
           exploded ? "diverged" : "survived", exploded ? "as expected" : "UNEXPECTED");
    if (!exploded) fails++;
    sc_destroy(e);

    ScCloth *c = hanging(L, m, k, 1);
    for (int f = 0; f < 400; f++) sc_step(c, 1.0f / 60.0f, 1);
    const float *p = sc_positions(c);
    check("implicit at k=1e6: extension = mg/k", -p[5] - L, (m * g) / k, 1e-4);
    check("implicit at k=1e6: still finite", isfinite(p[5]) ? 1 : 0, 1, 0);
    printf("    (the last solve took %d CG iterations)\n", sc_cg_iterations(c));
    sc_destroy(c);
  }

  printf("\nstability limit is no longer the step size\n");
  {
    /* Same fabric, one substep against sixteen: if the integrator is truly
     * unconditionally stable both settle to the same place, and substeps
     * buy accuracy rather than survival. */
    const float k = 100000.0f, m = 1.0f, L = 10.0f;
    double at[2];
    const int subs[2] = {1, 16};
    for (int w = 0; w < 2; w++) {
      ScCloth *c = hanging(L, m, k, 1);
      for (int f = 0; f < 400; f++) sc_step(c, 1.0f / 60.0f, subs[w]);
      at[w] = -sc_positions(c)[5] - L;
      sc_destroy(c);
    }
    check("1 substep settles where 16 does", at[0], at[1], 1e-5);
  }

  printf("%s\n", fails ? "FAILED" : "backward Euler behaves as advertised");
  return fails ? 1 : 0;
}
