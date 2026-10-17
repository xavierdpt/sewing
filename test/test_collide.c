/* Colliders, against the one thing that is exactly checkable: nothing may
 * end up inside. This project's history is the argument for testing it that
 * way -- a solver that keeps every vertex outside a body while letting the
 * surface between them dip inside is the failure that sent it to Blender in
 * the first place. These colliders are analytic, so the vertex test IS the
 * surface test for a convex shape, and the edge-midpoint check below says so
 * rather than assuming it. */
#include <stdio.h>
#include <math.h>
#include <stdlib.h>
#include "../include/sewcloth.h"

static int fails = 0;
static void check(const char *what, double got, double want, double tol)
{
  const int ok = fabs(got - want) <= tol;
  if (!ok) fails++;
  printf("  %-46s %12.5f  want %12.5f  %s\n", what, got, want, ok ? "ok" : "FAIL");
}

#define N 15   /* 15x15 grid */

static ScCloth *sheet(float z0, float span)
{
  static float p[N * N * 3];
  for (int r = 0; r < N; r++) {
    for (int col = 0; col < N; col++) {
      const int v = r * N + col;
      p[v * 3 + 0] = -span / 2 + span * col / (N - 1);
      p[v * 3 + 1] = -span / 2 + span * r / (N - 1);
      p[v * 3 + 2] = z0;
    }
  }
  ScCloth *c = sc_create(N * N, p);

  static int pairs[2 * 2 * N * N];
  int ns = 0;
  for (int r = 0; r < N; r++) {
    for (int col = 0; col < N; col++) {
      const int v = r * N + col;
      if (col + 1 < N) { pairs[ns * 2] = v; pairs[ns * 2 + 1] = v + 1; ns++; }
      if (r + 1 < N)   { pairs[ns * 2] = v; pairs[ns * 2 + 1] = v + N; ns++; }
    }
  }
  sc_set_springs(c, ns, pairs);
  sc_set_fabric(c, 0.5f, 50000.0f, 0.995f);  /* stiff: only implicit survives */
  sc_set_implicit(c, 1);
  sc_set_thickness(c, 0.5f);
  sc_set_friction(c, 0.3f);
  /* This file drops things along -z onto z-facing colliders, which stopped
   * being the default when gravity was pointed at the project's own down.
   * Said out loud rather than inherited. */
  sc_set_gravity(c, 0.0f, 0.0f, -981.0f);
  return c;
}

int main(void)
{
  printf("a sheet dropped on a plane\n");
  {
    ScCloth *c = sheet(30.0f, 40.0f);
    sc_add_plane(c, 0, 0, 1, 0);            /* z >= 0 */
    for (int f = 0; f < 180; f++) sc_step(c, 1.0f / 60.0f, 4);
    const float *p = sc_positions(c);
    double lowest = 1e9;
    for (int i = 0; i < sc_vertex_count(c); i++) lowest = fmin(lowest, p[i * 3 + 2]);
    check("lowest vertex is at the thickness", lowest, 0.5, 0.02);
    printf("    (%d contacts on the last substep)\n", sc_contacts(c));
    sc_destroy(c);
  }

  printf("\na sheet dropped on a sphere\n");
  {
    const float R = 8.0f, T = 0.5f;
    ScCloth *c = sheet(25.0f, 40.0f);
    sc_add_sphere(c, 0, 0, 0, R);
    sc_add_plane(c, 0, 0, 1, -20.0f);       /* a floor, so it cannot fall for ever */
    for (int f = 0; f < 240; f++) sc_step(c, 1.0f / 60.0f, 4);
    const float *p = sc_positions(c);

    double closest = 1e9;
    for (int i = 0; i < sc_vertex_count(c); i++) {
      const double d = sqrt(p[i*3]*p[i*3] + p[i*3+1]*p[i*3+1] + p[i*3+2]*p[i*3+2]);
      closest = fmin(closest, d);
    }
    check("closest vertex to the sphere centre", closest, R + T, 0.05);

    /* And the check a vertex-only test cannot make: the MIDPOINT of every
     * edge, which is where a facet spanning a bulge would dip inside. */
    double worst_mid = 1e9;
    for (int r = 0; r < N; r++) {
      for (int col = 0; col + 1 < N; col++) {
        const int a = r * N + col, b = a + 1;
        const double mx = 0.5 * (p[a*3] + p[b*3]);
        const double my = 0.5 * (p[a*3+1] + p[b*3+1]);
        const double mz = 0.5 * (p[a*3+2] + p[b*3+2]);
        worst_mid = fmin(worst_mid, sqrt(mx*mx + my*my + mz*mz));
      }
    }
    printf("  %-46s %12.5f  (vertices: %.5f)\n",
           "closest EDGE MIDPOINT to the centre", worst_mid, closest);
    if (worst_mid < R) {
      printf("    the surface is inside the sphere by %.3f cm "
             "while every vertex is outside\n", R - worst_mid);
      fails++;
    }
    sc_destroy(c);
  }

  printf("%s\n", fails ? "FAILED" : "nothing ended up inside anything");
  return fails ? 1 : 0;
}
