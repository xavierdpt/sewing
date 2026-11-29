/* The constant-rate stitch feed: does it close a seam at the speed it was
 * told, does slack do nothing, and does a seam that cannot close stay open
 * and say so?
 *
 * The last of those is the whole reason this algorithm is the project's own
 * rather than Blender's. A force-limited stitch SATURATES: it pulls as hard
 * as it is allowed and then stops, and the residual gap is the answer to
 * "will this pattern sew". Forcing the seam shut throws that away, and
 * app/js/cloth.js's header says so at length. */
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

/* Two free vertices `gap` apart on x, one stitch between them, nothing else:
 * no springs, no gravity, no damping, so the only thing that can move them is
 * the thread. */
static ScCloth *seam(float gap, float max_gf, float speed)
{
  const float p[6] = {0, 0, 0, gap, 0, 0};
  ScCloth *c = sc_create(2, p);
  const int pair[2] = {0, 1};
  sc_set_stitches(c, 1, pair, NULL);
  sc_set_stitch_params(c, 1e-7f, max_gf, 1.0f);
  sc_set_sew_speed(c, speed, 100.0f);  /* slack high: this test is the feed */
  sc_set_fabric(c, 1.0f, 0.0f, 1.0f);
  sc_set_gravity(c, 0.0f, 0.0f, 0.0f);
  sc_arm_stitches(c, 1);
  return c;
}

static float gap_of(ScCloth *c)
{
  float g = 0.0f;
  sc_stitch_gaps(c, &g);
  return g;
}

int main(void)
{
  printf("the capability is reported\n");
  {
    ScCapabilities caps;
    memset(&caps, 0, sizeof caps);
    sc_capabilities(&caps);
    check("stitches are implemented", caps.stitches, 1, 0);
    check("and so is bending", caps.bending, 1, 0);
  }

  printf("\nan unfed stitch holds the gap it was armed with\n");
  {
    ScCloth *c = seam(10.0f, 250.0f, 0.0f);   /* no feed */
    check("the rest starts at the gap", sc_feed_left(c), 10.0, 1e-5);
    for (int f = 0; f < 60; f++) sc_step(c, 1.0f / 60.0f, 4);
    check("and the gap has not moved", gap_of(c), 10.0, 1e-4);
    check_true("nor is it sewing", !sc_is_sewing(c), "idle");
    sc_destroy(c);
  }

  printf("\nfed at 5 cm/s, a 10 cm seam closes in two seconds\n");
  {
    ScCloth *c = seam(10.0f, 250.0f, 5.0f);
    check_true("it is sewing", sc_is_sewing(c) == 1, "sewing");
    for (int f = 0; f < 60; f++) sc_step(c, 1.0f / 60.0f, 8);
    check("after 1 s the gap is halfway", gap_of(c), 5.0, 0.15);
    for (int f = 0; f < 60; f++) sc_step(c, 1.0f / 60.0f, 8);
    check("after 2 s it is closed", gap_of(c), 0.0, 0.05);
    check("the feed has nothing left", sc_feed_left(c), 0.0, 1e-6);
    check_true("and it stops saying it is sewing", !sc_is_sewing(c), "done");
    sc_destroy(c);
  }

  printf("\nthe feed rate is per second, not per substep\n");
  {
    /* Same second of simulated time, different substep counts: the seam must
     * close by the same amount, or "4 cm/s" means nothing. */
    double closed[2];
    const int substeps[2] = {4, 16};
    for (int i = 0; i < 2; i++) {
      ScCloth *c = seam(10.0f, 250.0f, 5.0f);
      for (int f = 0; f < 60; f++) sc_step(c, 1.0f / 60.0f, substeps[i]);
      closed[i] = gap_of(c);
      sc_destroy(c);
    }
    printf("    4 substeps: %.4f cm left   16 substeps: %.4f cm left\n",
           closed[0], closed[1]);
    check("they agree", closed[0] - closed[1], 0.0, 0.1);
  }

  printf("\na thread pushes nothing\n");
  {
    /* rest longer than the gap: the stitch is slack and must do nothing at
     * all, in either direction. */
    const float p[6] = {0, 0, 0, 4, 0, 0};
    ScCloth *c = sc_create(2, p);
    const int pair[2] = {0, 1};
    const float rest = 10.0f;
    sc_set_stitches(c, 1, pair, &rest);
    sc_set_stitch_params(c, 1e-7f, 250.0f, 1.0f);
    sc_set_sew_speed(c, 0.0f, 100.0f);
    sc_set_fabric(c, 1.0f, 0.0f, 1.0f);
    sc_set_gravity(c, 0.0f, 0.0f, 0.0f);
    sc_arm_stitches(c, 1);
    for (int f = 0; f < 60; f++) sc_step(c, 1.0f / 60.0f, 4);
    check("a slack stitch moved nothing", gap_of(c), 4.0, 1e-5);
    float t = -1.0f;
    sc_stitch_tensions(c, &t);
    check("and pulled with no tension", t, 0.0, 1e-6);
    sc_destroy(c);
  }

  printf("\na seam that cannot close saturates, and stays open\n");
  {
    /* One end pinned and a feed that demands the whole 10 cm, against a force
     * limit of a tenth of a gram: the thread pulls what it is allowed to and
     * the seam stays open by the rest. */
    ScCloth *c = seam(10.0f, 0.1f, 5.0f);
    sc_set_pinned(c, 0, 1);
    for (int f = 0; f < 240; f++) sc_step(c, 1.0f / 60.0f, 8);
    const float g = gap_of(c);
    check_true("the seam is still open", g > 1.0f, g > 1.0f ? "open" : "closed");
    printf("    %.2f cm still open, with %.2f cm of thread fed\n", g, 10.0 - sc_feed_left(c));
    float t = 0.0f;
    sc_stitch_tensions(c, &t);
    check("and the tension sits at the limit, gf", t, 0.1, 0.02);
    sc_destroy(c);
  }

  printf("\nthe tension is reported while it pulls\n");
  {
    ScCloth *c = seam(10.0f, 250.0f, 5.0f);
    sc_set_pinned(c, 0, 1);
    sc_step(c, 1.0f / 60.0f, 8);
    sc_step(c, 1.0f / 60.0f, 8);
    /* The LAST substep's tension is near zero as soon as the cloth has caught
     * up with the feed -- which it has, here, within the first substep of the
     * frame. The number that describes the seam is therefore the peak, which
     * is why sc_stitch_peaks exists and why a seam report is built from it. */
    float t = 0.0f, pk = 0.0f;
    sc_stitch_tensions(c, &t);
    sc_stitch_peaks(c, &pk);
    check_true("the peak records what the thread pulled", pk > 0.0f,
               pk > 0.0f ? "recorded" : "zero");
    printf("    peak %.1f gf, last substep %.1f gf, having taken up %.3f cm\n",
           pk, t, 10.0f - gap_of(c));
    sc_destroy(c);
  }

  printf("\n%s\n", fails ? "STITCH TESTS FAILED" : "the stitch feed behaves as the header promises");
  return fails ? 1 : 0;
}
