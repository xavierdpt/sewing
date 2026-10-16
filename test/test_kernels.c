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

  printf("\nsprings, against two closed forms\n");
  {
    /* STATIC SAG. One vertex pinned, one hanging from a spring of stiffness
     * k. At rest the spring force balances weight, so the extension is
     * exactly m*g/k -- no simulation detail in that answer at all. */
    const float k = 2000.0f, m = 1.0f, L = 10.0f;
    float px[2] = {0, 0}, py[2] = {0, 0}, pz[2] = {0, -L};
    float qvx[2] = {0, 0}, qvy[2] = {0, 0}, qvz[2] = {0, 0};
    float fx[2], fy[2], fz[2];
    unsigned char pin[2] = {1, 0};
    const int pairs[2] = {0, 1};
    const float rest[1] = {L};
    const float h = 1.0f / 6000.0f;
    for (int i = 0; i < 24000; i++) { /* 4 s, damped so it settles */
      memset(fx, 0, sizeof fx); memset(fy, 0, sizeof fy); memset(fz, 0, sizeof fz);
      sc_spring_forces(fx, fy, fz, px, py, pz, qvx, qvy, qvz, pairs, rest, 1, k, 2.0f);
      sc_accelerate_f(qvz, fz, pin, 1.0f / m, g, h, 0.999f, 2);
      sc_integrate(pz, qvz, pin, h, 2);
    }
    check("hanging spring extension = mg/k", -pz[1] - L, (double)(m * -g / k), 1e-3);
  }
  {
    /* PERIOD. No gravity, no damping: a mass on a spring oscillates at
     * omega = sqrt(k/m), so T = 2*pi*sqrt(m/k). Measured by counting
     * crossings rather than by trusting one sample. */
    const float k = 2000.0f, m = 1.0f, L = 10.0f;
    float px[2] = {0, 0}, py[2] = {0, 0}, pz[2] = {0, -L - 1.0f}; /* stretched 1 cm */
    float qvx[2] = {0, 0}, qvy[2] = {0, 0}, qvz[2] = {0, 0};
    float fx[2], fy[2], fz[2];
    unsigned char pin[2] = {1, 0};
    const int pairs[2] = {0, 1};
    const float rest[1] = {L};
    const float h = 1.0f / 20000.0f;
    const int steps = 40000; /* 2 s */
    /* COUNTING crossings quantises the answer: 2 s holds 14.23 periods, so
     * 28 crossings are counted where 28.47 happen, and the period reads
     * 0.1429 against a true 0.1405 -- a 1.7 % "error" that is entirely the
     * ruler. Interpolating each crossing time instead measures the thing. */
    int crossings = 0;
    double t_first = 0.0, t_last = 0.0;
    float prev = pz[1] + L;
    for (int i = 0; i < steps; i++) {
      memset(fx, 0, sizeof fx); memset(fy, 0, sizeof fy); memset(fz, 0, sizeof fz);
      sc_spring_forces(fx, fy, fz, px, py, pz, qvx, qvy, qvz, pairs, rest, 1, k, 0.0f);
      sc_accelerate_f(qvz, fz, pin, 1.0f / m, 0.0f, h, 1.0f, 2);
      sc_integrate(pz, qvz, pin, h, 2);
      const float cur = pz[1] + L;
      if ((prev < 0.0f) != (cur < 0.0f)) {
        /* linear interpolation between the two samples that straddle zero */
        const double frac = (double)prev / ((double)prev - (double)cur);
        const double t = ((double)i + frac) * (double)h;
        if (crossings == 0) {
          t_first = t;
        }
        t_last = t;
        crossings++;
      }
      prev = cur;
    }
    const double measured = 2.0 * (t_last - t_first) / (double)(crossings - 1);
    const double want = 2.0 * M_PI * sqrt(m / k);
    check("oscillation period = 2pi sqrt(m/k)", measured, want, want * 0.001);
  }

  printf("%s\n", fails ? "FAILED" : "all leaf kernels agree with their closed forms");
  return fails ? 1 : 0;
}
