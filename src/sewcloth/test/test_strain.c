/* The strain limit: a ceiling the cloth cannot be pulled past, however hard
 * it is pulled.
 *
 * This is the stage sewcloth was missing, and the omission was visible on a
 * garment before it was visible here: sewing the four-panel skirt left 34.5 %
 * peak strain where app/js/cloth.js left 1.9 %. A spring cannot do this job --
 * it yields further the harder it is loaded, which is what a spring is for --
 * so the limit is a projection applied after the forces have had their say. */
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

/* One spring, hung from a pinned vertex under gravity: the softer it is, the
 * further it stretches -- until the limit stops it. */
static ScCloth *hanging(float L, float k, float max_strain)
{
  const float p[6] = {0, 0, 0, 0, 0, -L};
  ScCloth *c = sc_create(2, p);
  const int pair[2] = {0, 1};
  sc_set_springs(c, 1, pair);
  sc_set_fabric(c, 1.0f, k, 0.98f);
  sc_set_pinned(c, 0, 1);
  sc_set_implicit(c, 1);
  /* These hang their mass along -z, which stopped being the default when
   * sewcloth's gravity was pointed at the project's own down (-y). Stated
   * here rather than inherited: a test that depends on a default is a test
   * that breaks when the default is corrected. */
  sc_set_gravity(c, 0.0f, 0.0f, -981.0f);
  if (max_strain > 0.0f) sc_set_strain_limit(c, max_strain, 200, 1e-4f);
  return c;
}

static double extension_of(ScCloth *c, float L)
{
  const float *p = sc_positions(c);
  return (-p[5] - L) / L;
}

int main(void)
{
  printf("without a limit, a soft spring stretches as far as the load says\n");
  {
    const float L = 10.0f, k = 200.0f;   /* mg/k = 981/200 = 4.9 cm on 10 */
    ScCloth *c = hanging(L, k, 0.0f);
    for (int f = 0; f < 400; f++) sc_step(c, 1.0f / 60.0f, 4);
    check("strain is mg/kL, unbounded", extension_of(c, L), 0.4905, 0.01);
    check("and the residual is not reported", sc_strain_residual(c), 0.0, 1e-9);
    sc_destroy(c);
  }

  printf("\nwith a 6.1 %% limit -- the measured woven floor -- it stops there\n");
  {
    const float L = 10.0f, k = 200.0f;
    ScCloth *c = hanging(L, k, 0.061f);
    for (int f = 0; f < 400; f++) sc_step(c, 1.0f / 60.0f, 4);
    check("strain held at the limit", extension_of(c, L), 0.061, 0.002);
    check("with nothing left over the limit", sc_strain_residual(c), 0.0, 1e-3);
    sc_destroy(c);
  }

  printf("\nthe limit is the fabric's, not a constant\n");
  {
    const float L = 10.0f, k = 200.0f;
    const float limits[2] = {0.061f, 0.25f};   /* woven, jersey */
    for (int i = 0; i < 2; i++) {
      ScCloth *c = hanging(L, k, limits[i]);
      for (int f = 0; f < 400; f++) sc_step(c, 1.0f / 60.0f, 4);
      char name[64];
      snprintf(name, sizeof name, "a %.0f %% fabric stretches %.0f %%",
               limits[i] * 100.0, limits[i] * 100.0);
      check(name, extension_of(c, L), limits[i], 0.004);
      sc_destroy(c);
    }
  }

  printf("\nslack cloth is untouched: the limit is a ceiling, not a rod\n");
  {
    /* A spring well inside its limit must not be moved at all -- a clamp that
     * also pushes is a rod, and a garment made of rods does not drape. */
    const float L = 10.0f;
    const float p[6] = {0, 0, 0, 0, 0, -5};   /* half its rest length */
    ScCloth *c = sc_create(2, p);
    const int pair[2] = {0, 1};
    sc_set_springs(c, 1, pair);
    sc_set_fabric(c, 1.0f, 200.0f, 0.98f);
    sc_set_pinned(c, 0, 1);
    sc_set_pinned(c, 1, 1);                   /* hold it compressed */
    sc_set_gravity(c, 0.0f, 0.0f, 0.0f);
    sc_set_strain_limit(c, 0.061f, 200, 1e-4f);
    for (int f = 0; f < 60; f++) sc_step(c, 1.0f / 60.0f, 4);
    const float *q = sc_positions(c);
    check("a slack spring was not stretched to its limit", -q[5], 5.0, 1e-5);
    sc_destroy(c);
    (void)L;
  }

  printf("\nthe capability is reported\n");
  {
    ScCapabilities caps;
    memset(&caps, 0, sizeof caps);
    sc_capabilities(&caps);
    check("strain limiting", caps.strain_limit, 1, 0);
  }

  printf("\n%s\n", fails ? "STRAIN TESTS FAILED" : "the strain limit behaves as the header promises");
  return fails ? 1 : 0;
}
