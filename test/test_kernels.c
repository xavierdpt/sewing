/* Bottom-up tests: every leaf kernel against an answer known in advance.
 *
 * The free-fall case is not arbitrary. docs/19-todo.md has carried
 * "validate the time integration against two closed forms" as the open
 * validation item for this project, unanswered, because nothing here ever
 * checked the integrator itself. A solver written from scratch can answer it
 * on its first day. */
#include <stdio.h>
#include <math.h>
#include <string.h>
#include "../src/kernels.h"

static int fails = 0;
static void check(const char *what, double got, double want, double tol)
{
  const double err = fabs(got - want);
  const int ok = err <= tol;
  if (!ok) {
    fails++;
  }
  printf("  %-44s %12.5f  want %12.5f  %s\n", what, got, want, ok ? "ok" : "FAIL");
}

int main(void)
{
  printf("axpy / integrate / accelerate\n");

  float v[4] = {0, 0, 0, 0}, a[4] = {1, 2, 3, 4};
  sc_axpy(v, a, 0.5f, 4);
  check("axpy v[3] after one step", v[3], 2.0, 0.0);

  float x[2] = {0.0f, 0.0f}, vel[2] = {10.0f, 10.0f};
  unsigned char pin[2] = {0, 1};
  sc_integrate(x, vel, pin, 0.1f, 2);
  check("integrate free vertex", x[0], 1.0, 0.0);
  check("integrate pinned vertex stays", x[1], 0.0, 0.0);

  /* FREE FALL against the closed form: after t seconds under g with no
   * damping, a point has fallen g*t*t/2. Stepped exactly as the solver
   * steps, so this measures the integrator, not the formula. */
  const float g = -981.0f; /* cm/s^2 -- this project works in centimetres */
  for (int substeps = 1; substeps <= 64; substeps *= 8) {
    float px = 0.0f, pv = 0.0f;
    unsigned char free_vertex = 0;
    const float total = 1.0f;
    const float dt = total / (float)(60 * substeps);
    for (int i = 0; i < 60 * substeps; i++) {
      sc_accelerate(&pv, &free_vertex, g, dt, 1.0f, 1);
      sc_integrate(&px, &pv, &free_vertex, dt, 1);
    }
    const double want = 0.5 * g * total * total;
    char label[64];
    snprintf(label, sizeof(label), "free fall 1 s, %d substeps", substeps);
    /* Semi-implicit Euler overshoots by exactly g*dt*t/2 -- a known,
     * shrinking bias, not noise. The tolerance follows dt. */
    check(label, px, want, fabs(0.5 * g * dt * total) * 1.05);
  }

  float xs[2] = {0, 3}, ys[2] = {0, 4}, zs[2] = {0, 0};
  check("rest length of a 3-4-5 spring", sc_dist3(xs, ys, zs, 0, 1), 5.0, 1e-6);

  printf("%s\n", fails ? "FAILED" : "all leaf kernels agree with their closed forms");
  return fails ? 1 : 0;
}
