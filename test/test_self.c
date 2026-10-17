/* Self-collision: a sheet draped over a small ball folds against itself.
 *
 * The measurement is the closest NON-ADJACENT pair of vertices. Vertices
 * joined by a spring are meant to be close; everything else being close
 * means two layers of cloth are in the same place. Run with the feature off
 * and on, so the number has something to be compared against. */
#include <stdio.h>
#include <math.h>
#include "../include/sewcloth.h"

#define N 15
static float p[N * N * 3];
static int pairs[2 * 2 * N * N];
static int ns;

static ScCloth *sheet(void)
{
  const float span = 40.0f;
  for (int r = 0; r < N; r++)
    for (int c = 0; c < N; c++) {
      const int v = r * N + c;
      p[v*3+0] = -span/2 + span*c/(N-1);
      p[v*3+1] = -span/2 + span*r/(N-1);
      p[v*3+2] = 14.0f;
    }
  ScCloth *cl = sc_create(N * N, p);
  ns = 0;
  for (int r = 0; r < N; r++)
    for (int c = 0; c < N; c++) {
      const int v = r * N + c;
      if (c + 1 < N) { pairs[ns*2] = v; pairs[ns*2+1] = v + 1; ns++; }
      if (r + 1 < N) { pairs[ns*2] = v; pairs[ns*2+1] = v + N; ns++; }
    }
  sc_set_springs(cl, ns, pairs);
  sc_set_fabric(cl, 0.5f, 30000.0f, 0.995f);
  sc_set_implicit(cl, 1);
  sc_set_thickness(cl, 0.3f);
  sc_set_friction(cl, 0.3f);
  /* Drops along -z onto z-facing colliders, which stopped being the default
   * when gravity was pointed at the project's own down (-y). */
  sc_set_gravity(cl, 0.0f, 0.0f, -981.0f);
  sc_add_sphere(cl, 0, 0, 0, 4.0f);     /* small, so the sides fold down past it */
  sc_add_plane(cl, 0, 0, 1, -8.0f);     /* and land in a heap on the floor */
  return cl;
}

/* closest pair that is NOT joined by a spring */
static double closest_unjoined(const float *q)
{
  static unsigned char joined[N*N][N*N];
  for (int i = 0; i < N*N; i++) for (int j = 0; j < N*N; j++) joined[i][j] = 0;
  for (int s = 0; s < ns; s++) {
    joined[pairs[s*2]][pairs[s*2+1]] = 1;
    joined[pairs[s*2+1]][pairs[s*2]] = 1;
  }
  double best = 1e9;
  for (int i = 0; i < N*N; i++)
    for (int j = i + 1; j < N*N; j++) {
      if (joined[i][j]) continue;
      const double dx = q[i*3]-q[j*3], dy = q[i*3+1]-q[j*3+1], dz = q[i*3+2]-q[j*3+2];
      const double d = sqrt(dx*dx + dy*dy + dz*dz);
      if (d < best) best = d;
    }
  return best;
}

int main(void)
{
  const float D = 1.7f;   /* about 0.6 of the 2.86 cm edge */
  int fails = 0;

  ScCloth *off = sheet();
  for (int f = 0; f < 240; f++) sc_step(off, 1.0f/60.0f, 8);
  const double d_off = closest_unjoined(sc_positions(off));
  printf("  self-collision off:  closest unjoined pair %7.4f cm\n", d_off);
  sc_destroy(off);

  ScCloth *on = sheet();
  sc_set_self_collision(on, 1, D);
  for (int f = 0; f < 240; f++) sc_step(on, 1.0f/60.0f, 8);
  const double d_on = closest_unjoined(sc_positions(on));
  printf("  self-collision on:   closest unjoined pair %7.4f cm  (asked for %.2f)\n",
         d_on, D);
  printf("  pairs pushed apart on the last step: %d\n", sc_self_contacts(on));

  if (d_on < D * 0.9) {
    printf("  FAIL: layers are still inside each other\n");
    fails++;
  }
  if (d_off >= D * 0.9) {
    printf("  INCONCLUSIVE: nothing was overlapping to begin with, so this\n"
           "  test proves nothing. Make the ball smaller or the sheet wider.\n");
    fails++;
  }
  printf("%s\n", fails ? "FAILED" : "the cloth stays off itself");
  return fails ? 1 : 0;
}
