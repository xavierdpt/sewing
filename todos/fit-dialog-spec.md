# The fit section becomes a dialog on the menubar — SPEC

Paired with [fit-dialog-todo.md](fit-dialog-todo.md), which is its queue
(rule 11). This document holds the requirement and the resolved questions; the
todo holds the work they imply.

## 0. The premise

**From the user, 2026-11-28:** *"move fit (static, no physics) in a modal
dialog in the menu, similar to files or cloth"*.

So the `fit (static, no physics)` folder leaves the single lil-gui panel and
becomes a **single `fit` entry on the menubar** that opens one dialog — the
shape [17-interface.md](../docs/17-interface.md) describes, and the one
`files` and `cloth` already have. The user named those two, so this is not a
menu of sub-dialogs: the body's five-entry `body ▾` menu was the answer to a
folder that held five subfolders, and this folder holds none.

**"Modal" is the user's word for the floating window, not for modality.** A
`dockui.js` `Dialog` is draggable, collapsible, closable and remembered, and
it does **not** block the page behind it — which is the entire point of it
(two sections open beside the garment at once). Nothing here makes the page
modal, and that is the right reading: `files` and `cloth`, the two the request
compares to, are not modal either.

This is the second of the sections named in [19-todo.md](19-todo.md)'s open
item *"Eleven of the fifteen sections are still in the single panel"* to move
by request rather than from the validation queue. That item is not renumbered
or closed by this pair; it keeps its identity and loses one more section
(rule 11), leaving **seven**.

## 1. What is in the folder, and what touches it

Measured, not assumed — `grep -rn 'fFit' app/ tools/ test/ docs/ todos/`,
2026-11-28. The folder was `main.js:2636-2645` before the move, **nine rows
and no subfolders**:

| row | `params` key | kind |
|---|---|---|
| `iters` | `iters` | slider, 1–120 |
| `pull to body` | `attract` | slider, 0–1 |
| `push out of body` | `push` | slider, 0–1 |
| `fall (cm/iter)` | `gravity` | slider, 0–0.2 |
| `allow sliding` | `tangentDrift` | slider, 0–1 step 1 |
| `edgeStiffness` | `edgeStiffness` | slider, 0.1–1 |
| `edgePasses` | `edgePasses` | slider, 1–8 |
| `lift tiles off body` | `faceClearance` | slider, 0–1 |
| `relax [space]` | — | button, `doRelax()` |

**`fFit` appears in exactly one file and nine consecutive lines.** No other
`app/js/*.js`, `tools/*` or `test/*` names it, and nothing reads the folder
object back. The cross-file surface is `relaxOpts()` and `doRelax()`
(`main.js:1753`, `1762`), which read `params` and never the folder, so moving
the container cannot reach them. This is the cleanest of the remaining
sections to move, which is why it is the one that is a straight
`gui.addFolder` → `dialogGUI` substitution with no new affordance needed.

**No persistence and no file format is touched.** The dialog's remembered
position lives in `localStorage` under `sewing.dockui.v1` keyed by its `id`
(a new key, nothing migrated); `params` and the dress-form JSON are untouched,
and so is `tools/viewshot.py --clear-ui-state`.

**Rule 0, step 1:** the tree already answers both halves of this.
`kt_get_node 14` *"The menubar and its floating dialogs"* has the mechanism —
`dialogGUI`, `MenuBar.dialog`, the label/title/hint distinction, the
`localStorage` key, and the `refreshGUI()` trap — and `kt_get_node 21`
*"fit (static, no physics): the relax panel"*, written 2026-11-28, has the
nine rows, what each one does, and what the section is for. Nothing in this
spec's §1 needed the source except to confirm the line numbers and that
`fFit` is unreferenced. Both nodes are corrected by this work (todo item 5):
node 21 opens by calling the folder *"the first section of the one control
panel still fixed to the right of the screen"*, which this change makes false.

**A stale count found on the way, and resolved against the documents rather
than the user:** node 14 says *"Ten sections remain in the panel"* as of
2026-11-27 and lists `shell` and `explicit joining` among them;
`17-interface.md` says **eight**, because those two left the panel on
2026-11-28 by being deleted with the tile library
([tile-library-spec.md](tile-library-spec.md)), which the tree records in its
own node 8. This is not two sources disagreeing about a fact (rule 0's case
for the user) — it is one source written before an event the other records.
The node is corrected with this move, to seven.

## 2. The resolved questions

1. **One dialog, or a menu of dialogs?** *One dialog.* The user named `files`
   and `cloth`, which are single entries, and the folder has no subfolders to
   become entries. The `body ▾` menu exists because that folder held five.
2. **What are the label, the title and the hint?** The label is **`fit`** —
   short, and the bar is flat with seven sections still to come. The title is
   **`fit (static, no physics)`**, the folder's own name, because the
   parenthesis is not decoration: it is the one thing that distinguishes this
   from the drape, and a person reading `fit` alone would reasonably expect
   physics. It is checked against the clip width in the page rather than
   assumed (17-interface.md's *"a title is a name"* section measured four
   titles at 357 px; this one is longer than all four). The hint is what the
   section is *for*, from node 21's opening: a static fit of the mesh in hand
   onto the body, no mass, no velocity, no clock, deterministic in one press.
3. **Where on the bar?** *Second, after `body ▾` and before `files`* — the
   code that builds it stays where the folder was, which is immediately after
   the body section, and that is the same rule `body` was placed by. The bar
   becomes `(unsaved) · body ▾ · fit · files · cloth · tests ▾`.
4. **Does `fit` join a menu with anything?** *No.* [19-todo.md](19-todo.md)
   asks for grouping *as you go*, and names the group it wants: `pattern`,
   `try a pattern on`, `flare and gathers` and `the cutting table`. `fit` is
   in none of them — it acts on whatever mesh is in hand, from any of those
   routes — so it is a bar entry of its own, as `cloth` is.
5. **Does the dialog width stay 430?** *Yes*, the width every other dialog
   and the panel itself use. Nine rows need no more.
6. **Is any of the folder's known code-debt fixed here?** *No*, and this is
   the decision not to. Node 21 names three things measured 2026-11-28: the
   duplicate `gravity` key in the `params` literal, so `fall (cm/iter)` and
   the drape's `gravity` slider write the same field over different ranges;
   `space` hard-coded to 20 sweeps and relaxing in one state out of three; and
   `relax` on an empty page doing nothing and saying nothing. All three are
   real, none is caused by this move, and each is a change to behaviour the
   user did not ask for. They are named here and in the todo, not performed
   (rule 10's second half, rule 3's shape).
7. **Does the panel survive?** *Yes.* Seven sections remain in it, and
   `reserveRight: 450` still holds the right edge clear.

## 3. Acceptance

1. `gui.addFolder('fit (static, no physics)')` is gone; no title in the panel
   reads it, and the panel still carries its other **seven** sections.
2. The bar carries a `fit` entry, in the position §2.3 names, whose dialog is
   draggable, collapsible, closable and remembered across a reload.
3. All **nine** rows are in the dialog, in the order §1 lists them, counted
   off the page and not off the source (rule 9). None lost, none duplicated,
   and no row left behind in the panel.
4. The title is not clipped at the dialog's width, measured in the page
   (`scrollWidth` against `clientWidth` on the title element). If it clips, it
   is shortened and this spec records what it became.
5. `relax` still relaxes from the dialog: pressed with a mesh in hand and no
   simulation, it moves the garment by the figure node 21 records for that
   path, and `iters` set in the dialog is the budget it uses.
6. `refreshGUI()` reaches the new dialog, so a programmatic `params` change
   does not leave it stale — the `fall (cm/iter)` row is the test, since
   `params.gravity` is written from the other slider.
7. Measured on **both** artifacts and the report says which is which: the
   repository copy under `tools/viewshot.py`'s own server, **and** the served
   page under `--url http://127.0.0.1:8777` after a rebuild and restart
   (rule 12, and [served-page-spec.md](served-page-spec.md) §4).
8. `node test/run.mjs` is **298 pass / 0 fail**, the count CLAUDE.md records.
   Before committing (rule 6).
9. [17-interface.md](../docs/17-interface.md), `docs/04-software.md` and
   [19-todo.md](19-todo.md) are corrected in the same turn (rule 10): the bar
   table, the list of what is still in the panel, and the counts. Tree nodes
   14 and 21 are corrected with them (rule 0).

**All nine met, 2026-11-28**, by [fit-dialog-todo.md](fit-dialog-todo.md)
items 2-5. Criteria 1-6 by item 2, driven on the repository copy: the panel
down to seven sections with no `fit` among them, the bar reading
`(unsaved) · body ▾ · fit · files · cloth · tests ▾`, nine rows in order, a
reload restoring a planted position and collapsed state, `relax` from the
dialog at `iters` 120 moving the 296-vertex try-on bodice 3.4469 cm per vertex
and 7.2116 cm at most, and `fall (cm/iter)` going from a stale `0.005` to
`0.02` the moment something called `refreshGUI()`.

On criterion 4 the title was **kept in full**: `fit (static, no physics)`
draws 227.5 px in a 357 px bar, with `scrollWidth === clientWidth`, so it does
not clip and nothing was shortened.

Criterion 7 by item 3: the served container on `:8777`, rebuilt and restarted
first, returned the same bar, the same seven, the same nine rows, the same
227.5 px and the same 3.4469 / 7.2116 cm. Criterion 8 by item 4 at
**298 pass / 0 fail**. Criterion 9 by item 5.
