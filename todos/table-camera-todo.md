# The cutting table puts the camera back — TODO

The working queue for its spec, [table-camera-spec.md](table-camera-spec.md).
The cycle is read the spec, pick the next item, add it on top here with an
identifier, do it, mark it done here, and reference it from the spec. An
identifier is never reused or renumbered.

---

## Open

**Opened and closed 2026-11-28**, from the user: *"fix the unfixed defects"*.

- [x] **1. Remember the view, and restore it. DONE 2026-11-28.**
      `topDown()` in `app/js/table.js` now saves `camera.position` and
      `controls.target` before its first move, guarded so a second press does
      not overwrite the body view with a table view. `hide()` copies them back,
      calls `controls.update()` and clears the record. Both callers of `hide()`
      — `startAssembly`, which is **J**, and the `clear the table` button —
      want the body view back, so the restore belongs in `hide()` rather than
      at either call site.

- [x] **2. Measure it, do not look at it. DONE 2026-11-28.** Driven headlessly,
      reading `camera.position` as three numbers at each step rather than
      judging a picture:

      | step | camera |
      |---|---|
      | after **K** | `65.19, 19.91, 152.46` |
      | after **T** | `146.54, 183.08, 0.01` — over the table |
      | after **J** | `65.19, 19.91, 152.46` — restored exactly |

      *Acceptance:* the spec's §3 criteria 1 and 2.

## Done

Both items, 2026-11-28, marked above rather than moved here (rule 11).
