# sewcloth — the cloth solver without Blender around it

**A standalone library, and still one, though it is no longer kept in a
repository of its own.** It depends on nothing from this project: no Blender
headers, no viewer, no side-car. The whole of it is a C99 source file, a header
of leaf kernels, a public header and a build script. Anything that can call C
or load wasm can use it, and it can be lifted out of `src/` and moved anywhere
without carrying a tail.

**It lives in the `sewing` repository, as of 2026-11-29.** It had its own git
repository until then, which meant the code the page actually runs was the one
part of this project with no backup and no remote: `src/` is where rule 8 puts
unpacked upstream source and is ignored wholesale, so nothing here was ever
pushed anywhere. The `.gitignore` now excludes `src/*` with an exception for
this directory, and the five commits of the old repository came across with
their history. Independence is a property of the code, not of where it is
stored.

A second fork, with a different contract from the first.

| | `src/blender-fork` | `src/sewcloth` (this) |
|---|---|---|
| contract | **bit-identical to stock Blender** | **as fast as the hardware allows** |
| role | the oracle | the product |
| target | x86-64, inside Blender | x86-64 **and wasm32**, standalone |
| validated by | checksum against stock | checksum against the oracle, within a stated tolerance |

## Why a second one

The first fork's value is provable equivalence: every change so far is
verifiable because stock Blender is sitting next to it in the same binary
computing the same bits. That discipline is also a cage. Measured in this
session, Blender's own build imposes:

* `-msse -msse2` and nothing higher (`WITH_CPU_SIMD` tests for SSE2 and
  stops), so the compiler cannot emit a single AVX2 instruction and five
  kernels had to be written by hand to reach the machine's real ceiling;
* `-ffp-contract=off`, so no FMA -- which is both faster *and* more accurate
  than separate multiply and add;
* a 64-byte block struct of which the matrix-vector product reads 44, so
  31 % of every cache line fetched is waste;
* DNA, Depsgraph and Object plumbing that a three.js page has no use for and
  that a wasm build would have to drag along.

None of those can be fixed inside the first fork without breaking the thing
that makes it trustworthy.

## The deal this one makes instead

Not bit-identity -- **bounded divergence against a reference that exists**.
The Blender fork runs the same scene and the trajectories are compared. That
is only possible because the first fork was built first; a standalone solver
with nothing to check it against would be exactly the position this project
was in when `docs/11-cloth.md` was written.

## Licence

Derived from Blender's cloth solver, so GPL-2.0-or-later. A `.wasm` served
from a page is distribution: the source has to be offered with it.
