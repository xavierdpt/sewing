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

# TWO FLAVOURS, because Ubuntu's emscripten is 3.1.6 (2022) and its ES6
# output references __dirname, which does not exist in Node's ES module
# scope. The browser path never takes that branch, so the ESM build is fine
# where it is actually used; the tests load a CommonJS build instead.
echo "== wasm (cjs, for the node tests)"
# ES6 module so three.js can `import` it; MODULARIZE so the page decides when
# to instantiate. ALLOW_MEMORY_GROWTH because a garment's vertex count is the
# caller's business, not ours.
emcc -O3 -msimd128 src/sewcloth.c -o build/sewcloth.cjs \
  -s EXPORTED_FUNCTIONS='["_sc_create","_sc_destroy","_sc_set_springs","_sc_set_pinned","_sc_set_gravity","_sc_set_fabric","_sc_step","_sc_positions","_sc_velocities","_sc_vertex_count","_sc_capabilities","_sc_max_stable_step","_sc_set_implicit","_sc_cg_iterations","_malloc","_free"]' \
  -s EXPORTED_RUNTIME_METHODS='["ccall","cwrap","HEAPF32","HEAP32","HEAPU8"]' \
  -s MODULARIZE=1 -s ENVIRONMENT='node' \
  -s ALLOW_MEMORY_GROWTH=1

echo "== wasm (esm, for three.js)"
emcc -O3 -msimd128 src/sewcloth.c -o build/sewcloth.mjs \
  -s EXPORTED_FUNCTIONS='["_sc_create","_sc_destroy","_sc_set_springs","_sc_set_pinned","_sc_set_gravity","_sc_set_fabric","_sc_step","_sc_positions","_sc_velocities","_sc_vertex_count","_sc_capabilities","_sc_max_stable_step","_sc_set_implicit","_sc_cg_iterations","_malloc","_free"]' \
  -s EXPORTED_RUNTIME_METHODS='["ccall","cwrap","HEAPF32","HEAP32","HEAPU8"]' \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT='web' \
  -s ALLOW_MEMORY_GROWTH=1

ls -la build/sewcloth.wasm build/sewcloth.mjs build/sewcloth.cjs \
  | awk '{print "  "$9": "$5" bytes"}'

echo "== wasm smoke test"
node test/smoke.mjs
