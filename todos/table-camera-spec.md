# The cutting table puts the camera back — SPEC

Paired with [table-camera-todo.md](table-camera-todo.md) (rule 11).

## 0. The premise

**From the user, 2026-11-28:** *"fix the unfixed defects"*. This is the second
of the two.

Found by looking at a screenshot while driving the served page
([tile-library-todo.md](tile-library-todo.md) item 8): after **T** and then
**J**, the HUD reported a correctly sewn and draped garment — 4 of 4 seams, 10
folds in the hem, 0 cm inside the body — while the viewport showed **empty
grid**. The camera was still pointed straight down at where the cutting table
had been, and the garment was off-screen.

## 1. Why it happened

`openTable` calls `table.topDown()`, which moves the camera and the orbit
target to look straight down at the table (`app/js/table.js`). `table.hide()`
set `this.group.visible = false` and nothing else. There was no counterpart to
`topDown()` anywhere, so the camera stayed where the table had put it for the
rest of the session, or until the person orbited by hand or pressed `reframe
the view`.

This is the fault `docs/17-interface.md` already records for the Cusick drape
test, which "was wired up, measured correctly, and dropped its specimen off
the edge of the screen". Same shape: a control that measures correctly and
shows the person nothing.

## 2. The rule

**Whatever moves the camera puts it back.** `topDown()` records the camera
position and the orbit target before its first move; `hide()` restores them and
forgets the record.

Only the **first** move is remembered. Pressing `look down at the table` twice,
or orbiting at the table and pressing it again, must not overwrite the saved
body view with another table view.

## 3. Acceptance

1. Driving **K**, **T**, **J** on the page leaves the camera exactly where
   **K** left it, measured as a position rather than judged from a picture.
2. The garment is visible in the screenshot after **J**.
3. `node test/run.mjs` stays green. The suite does not import `table.js`
   through a browser, so this cannot move the count — a prediction the run
   confirms rather than an assumption.
