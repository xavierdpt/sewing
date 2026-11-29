#!/usr/bin/env bash
# Two targets from one source: native for the tests and the oracle
# comparison, wasm for three.js.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE"
mkdir -p build

echo "== native tests"
gcc -O2 -Wall -Wextra -o build/test_kernels test/test_kernels.c -lm
./build/test_kernels
gcc -O2 -Wall -Wextra -o build/test_implicit test/test_implicit.c src/sewcloth.c -lm
./build/test_implicit
gcc -O2 -Wall -Wextra -o build/test_collide test/test_collide.c src/sewcloth.c -lm
./build/test_collide
gcc -O2 -Wall -Wextra -o build/test_sdf test/test_sdf.c src/sewcloth.c -lm
./build/test_sdf
gcc -O2 -Wall -Wextra -o build/test_self test/test_self.c src/sewcloth.c -lm
./build/test_self
gcc -O2 -Wall -Wextra -o build/test_hinge test/test_hinge.c src/sewcloth.c -lm
./build/test_hinge
gcc -O2 -Wall -Wextra -o build/test_stitch test/test_stitch.c src/sewcloth.c -lm
./build/test_stitch
gcc -O2 -Wall -Wextra -o build/test_strain test/test_strain.c src/sewcloth.c -lm
./build/test_strain
gcc -O2 -Wall -Wextra -o build/test_volume test/test_volume.c src/sewcloth.c -lm
./build/test_volume

# NOT in the EXPORTED_FUNCTIONS lists below, on purpose: sc_set_faces,
# sc_set_volume, sc_volume and sc_volume_residual exist in the library and
# reach no page. Exporting them is the wiring, and the wiring is its own step
# -- a capability is not a feature (the sewing repository's CLAUDE.md rule 9).

# TWO FLAVOURS, because Ubuntu's emscripten is 3.1.6 (2022) and its ES6
# output references __dirname, which does not exist in Node's ES module
# scope. The browser path never takes that branch, so the ESM build is fine
# where it is actually used; the tests load a CommonJS build instead.
echo "== wasm (cjs, for the node tests)"
# ES6 module so three.js can `import` it; MODULARIZE so the page decides when
# to instantiate. ALLOW_MEMORY_GROWTH because a garment's vertex count is the
# caller's business, not ours.
emcc -O3 -msimd128 src/sewcloth.c -o build/sewcloth.cjs \
  -s EXPORTED_FUNCTIONS='["_sc_create","_sc_destroy","_sc_set_springs","_sc_set_pinned","_sc_set_gravity","_sc_set_fabric","_sc_step","_sc_positions","_sc_velocities","_sc_vertex_count","_sc_capabilities","_sc_max_stable_step","_sc_set_implicit","_sc_cg_iterations","_sc_set_sdf","_sc_set_sample_edges","_sc_deepest","_sc_add_plane","_sc_add_sphere","_sc_clear_colliders","_sc_set_thickness","_sc_set_friction","_sc_contacts","_sc_set_self_collision","_sc_self_contacts","_sc_set_hinges","_sc_hinge_count","_sc_set_bend_sweeps","_sc_set_stitches","_sc_set_stitch_params","_sc_set_sew_speed","_sc_arm_stitches","_sc_stitch_gaps","_sc_stitch_tensions","_sc_stitch_peaks","_sc_stitch_rests","_sc_stitch_count","_sc_feed_left","_sc_is_sewing","_sc_set_strain_limit","_sc_strain_residual","_malloc","_free"]' \
  -s EXPORTED_RUNTIME_METHODS='["ccall","cwrap","HEAPF32","HEAP32","HEAPU8"]' \
  -s MODULARIZE=1 -s ENVIRONMENT='node' \
  -s ALLOW_MEMORY_GROWTH=1

echo "== wasm (esm, for three.js)"
emcc -O3 -msimd128 src/sewcloth.c -o build/sewcloth.mjs \
  -s EXPORTED_FUNCTIONS='["_sc_create","_sc_destroy","_sc_set_springs","_sc_set_pinned","_sc_set_gravity","_sc_set_fabric","_sc_step","_sc_positions","_sc_velocities","_sc_vertex_count","_sc_capabilities","_sc_max_stable_step","_sc_set_implicit","_sc_cg_iterations","_sc_set_sdf","_sc_set_sample_edges","_sc_deepest","_sc_add_plane","_sc_add_sphere","_sc_clear_colliders","_sc_set_thickness","_sc_set_friction","_sc_contacts","_sc_set_self_collision","_sc_self_contacts","_sc_set_hinges","_sc_hinge_count","_sc_set_bend_sweeps","_sc_set_stitches","_sc_set_stitch_params","_sc_set_sew_speed","_sc_arm_stitches","_sc_stitch_gaps","_sc_stitch_tensions","_sc_stitch_peaks","_sc_stitch_rests","_sc_stitch_count","_sc_feed_left","_sc_is_sewing","_sc_set_strain_limit","_sc_strain_residual","_malloc","_free"]' \
  -s EXPORTED_RUNTIME_METHODS='["ccall","cwrap","HEAPF32","HEAP32","HEAPU8"]' \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT='web' \
  -s ALLOW_MEMORY_GROWTH=1

# THE PAGE'S COPY IS WRITTEN HERE, NOT MAINTAINED BESIDE THIS ONE.
#
# app/js/wasmcloth.js loads ../wasm/sewcloth.mjs, so the artifact has to sit in
# app/ for `cd app && python3 -m http.server` and for tools/viewshot.py's
# default path, which serves app/ straight from the repository. It used to be
# committed and updated by hand, which meant two files that were only equal
# until somebody forgot: on 2026-11-29 the committed pair was six weeks older
# than the source and nobody could tell by looking. Now every build overwrites
# it, so they cannot drift apart.
#
# The guard is for the docker build image, whose context is src/sewcloth/ alone
# and which has no app/ to write to; Dockerfile.run copies out of build/ there.
APP_WASM="$HERE/../../app/wasm"
if [ -d "$APP_WASM" ]; then
  cp build/sewcloth.mjs build/sewcloth.wasm "$APP_WASM/"
  echo "== copied into app/wasm/ (the page's copy is derived, never edited)"
fi

ls -la build/sewcloth.wasm build/sewcloth.mjs build/sewcloth.cjs \
  | awk '{print "  "$9": "$5" bytes"}'

echo "== wasm smoke test"
node test/smoke.mjs
