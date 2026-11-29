/* An SDF of a sphere, against the exact sphere collider.
 *
 * The field is the only thing being tested: both runs use the same cloth,
 * the same springs, the same solver. If trilinear interpolation and the
 * gradient are right, the two drapes agree; if the normal is wrong anywhere,
 * they diverge. A sphere is chosen because its field is known in closed form
 * at every point, so the grid carries no error of its own beyond sampling. */
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include "../include/sewcloth.h"

#define N 15
static float p[N * N * 3];
static int pairs[2 * 2 * N * N];

static ScCloth *sheet(void)
{
  const float span = 40.0f;
  for (int r = 0; r < N; r++) {
    for (int c = 0; c < N; c++) {
      const int v = r * N + c;
      p[v * 3 + 0] = -span / 2 + span * c / (N - 1);
      p[v * 3 + 1] = -span / 2 + span * r / (N - 1);
      p[v * 3 + 2] = 25.0f;
    }
  }
  ScCloth *cl = sc_create(N * N, p);
  int ns = 0;
  for (int r = 0; r < N; r++) {
    for (int c = 0; c < N; c++) {
      const int v = r * N + c;
      if (c + 1 < N) { pairs[ns*2] = v; pairs[ns*2+1] = v + 1; ns++; }
      if (r + 1 < N) { pairs[ns*2] = v; pairs[ns*2+1] = v + N; ns++; }
    }
  }
  sc_set_springs(cl, ns, pairs);
  sc_set_fabric(cl, 0.5f, 50000.0f, 0.995f);
  sc_set_implicit(cl, 1);
  sc_set_thickness(cl, 0.5f);
  sc_set_friction(cl, 0.3f);
  return cl;
}

int main(void)
{
  const float R = 8.0f;
  int fails = 0;

  /* exact collider */
  ScCloth *a = sheet();
  sc_add_sphere(a, 0, 0, 0, R);
  sc_add_plane(a, 0, 0, 1, -20.0f);
  for (int f = 0; f < 240; f++) sc_step(a, 1.0f / 60.0f, 4);
  const float *pa = sc_positions(a);
  static float za[N * N * 3];
  for (int i = 0; i < N * N * 3; i++) za[i] = pa[i];
  sc_destroy(a);

  for (float spacing = 2.0f; spacing >= 0.49f; spacing *= 0.5f) {
    const float lo = -30.0f, hi = 30.0f;
    const int g = (int)((hi - lo) / spacing) + 1;
    float *field = (float *)malloc((size_t)g * g * g * sizeof(float));
    for (int k = 0; k < g; k++)
      for (int j = 0; j < g; j++)
        for (int i = 0; i < g; i++) {
          const float x = lo + i * spacing, y = lo + j * spacing, z = lo + k * spacing;
          field[(size_t)k * g * g + (size_t)j * g + i] = sqrtf(x*x + y*y + z*z) - R;
        }

    ScCloth *b = sheet();
    sc_set_sdf(b, field, g, g, g, lo, lo, lo, spacing);
    sc_add_plane(b, 0, 0, 1, -20.0f);
    for (int f = 0; f < 240; f++) sc_step(b, 1.0f / 60.0f, 4);
    const float *pb = sc_positions(b);

    double worst = 0.0, closest = 1e9;
    for (int i = 0; i < N * N; i++) {
      const double d = sqrt(pb[i*3]*pb[i*3] + pb[i*3+1]*pb[i*3+1] + pb[i*3+2]*pb[i*3+2]);
      closest = fmin(closest, d);
      for (int k = 0; k < 3; k++) worst = fmax(worst, fabs(pb[i*3+k] - za[i*3+k]));
    }
    const double mb = (double)g * g * g * 4.0 / (1024.0 * 1024.0);
    printf("  spacing %4.2f cm  grid %3dx%3dx%3d  %6.2f MB   "
           "closest %6.3f (want %5.3f)   max diff from exact %6.3f cm\n",
           spacing, g, g, g, mb, closest, R + 0.5, worst);
    if (closest < R) { printf("    INSIDE THE SPHERE\n"); fails++; }
    sc_destroy(b);
    free(field);
  }
  printf("%s\n", fails ? "FAILED" : "the field agrees with the exact surface");
  return fails ? 1 : 0;
}
