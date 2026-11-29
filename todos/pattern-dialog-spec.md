# the band drafter joins the patterns menu — SPEC

Paired with [pattern-dialog-todo.md](pattern-dialog-todo.md), which is its
queue (rule 11). This document holds the requirement and the resolved
questions; the todo holds the work they imply.

## 0. The premise

**From the user, 2026-11-29**, on reading
[patterns-menu-spec.md](patterns-menu-spec.md) §5, which named the `pattern`
folder as the second producer the new menu was shaped for and left its move to
a pair of its own: *"Then do the other one, as you suggested."*

So the shape is settled before this starts: a second submenu on `patterns`, the
settings in a dialog grouped by section, and a button that validates. What was
**not** settled is the one thing that spec said this pair would have to answer
— *"its `re-draft for this body` button changes nothing on screen, so its
validate press is not `startAssembly` and the dialog is not this dialog with
different sliders. Deciding what that button should do is its own question."*
§2 answers it out of the code rather than by taste.

## 1. What the `pattern` folder is, and the orphan beside it

Read out of `app/js/main.js`, `app/js/panels.js` and `app/js/patternsvg.js`,
2026-11-29, by following what each row is read *by* (rule 9).

The producer is **`patternJSON`** (`main.js`): it builds a grid shell over the
band of the body between `vLo` and `vHi`, offset by `ease`, cuts it into
vertical strips — gores — and flattens them into a pattern. `covers` is five
named pairs of landmarks that write `vLo` and `vHi`, and nothing else; the
five, what each spans and why `dress` and `full` are the same band are already
measured in the tree (`covers: which band of the body a pattern is drafted
over`, node 22) and are not re-derived here.

**Nine rows, and only seven are the producer's:**

| row | `params` | read by |
|---|---|---|
| `covers` | `garment` | `torso.band()`, which writes the two below; then thrown away |
| `ease (cm)` | `ease` | the draft (`buildGridShell`) — **and the fit dialog's relax** |
| `vLo` | `vLo` | the draft |
| `vHi` | `vHi` | the draft |
| `gores (panels)` | `gores` | the draft |
| `vertical resolution` | `patternRows` | the draft |
| `seam allowance cm` | `seamAllowanceCm` | **the SVG export alone** — `nest` (`panels.js:692`), `patternsvg.js:52` |
| `fabric width cm` | `fabricWidthCm` | the same |
| `re-draft for this body` | — | drafts into hand; changes nothing on screen |

And **`try a pattern on` is a two-row folder that is not a section at all**:
`gravity` and `drape iterations`, which are read by `drapePattern`
(`main.js:1851`) — that is, by `try the current pattern on`. The folder has
been named after an action on another menu since 2026-11-28, and
[action-menus-spec.md](action-menus-spec.md) §5 named it as code that no longer
fits *"for whoever moves this folder to the bar"*. **This pair is that
whoever**, and it is the last of the three orphans that spec left: `sewing by
hand` ended with the arranging window, `the cutting table` became a toolbar,
`flare and gathers` became a dialog, and this is the fourth and last.

## 2. The validate press is `try the current pattern on`

**The code answers the question, and the answer is not a new function.**
`tryOnCurrent` is one line — `drapePattern(currentPattern())` — and both
halves are what this dialog needs: `currentPattern()` drafts from these rows
when nothing is in hand, and `drapePattern` sews the result and settles it onto
the body geometrically, no mass and no clock, finished in one press.

The decisive evidence is **which rows that press reads**: `params.drapeIters`
and `params.gravity`, which are the entire contents of the orphan folder beside
this one. A press and its arguments were in two different sections of the
panel. Grouping them is [patterns-menu-spec.md](patterns-menu-spec.md) §3's
criterion applied unchanged — *does the press read it* — and it is why the
answer is `try the current pattern on` rather than `[J]` or a draft-only
button: it is the only press whose arguments are sitting here waiting for it.

- The button is **`tryOnCurrent`**, the same function the `actions` entry runs.
  One path, not two (rule 9).
- It is labelled **`try the current pattern on`**, the entry's own words, and
  it is **last** in the window, for the reason the flared skirt's button is:
  the values are set, then the press is made.
- **`try the current pattern on` stays on the `actions` menu**, unchanged and
  first, exactly as `[J]` and `[K]` stayed
  ([patterns-menu-spec.md](patterns-menu-spec.md) §4). It is not a duplicate:
  the entry tries on *whatever is in hand*, including an imported pattern or
  one edited on the cutting table, and only falls back to drafting a band when
  nothing is.
- **`re-draft for this body` keeps its row**, immediately above the button, and
  is the only control in the dialog that is a verb and not a setting. It is the
  draft-only route — the pattern goes into hand and the screen does not change
  — and it is what `T` wants pressed first if the pieces on the cutting table
  are to be gores rather than the flared skirt (measured in node 22: `T` alone
  gave 4 skirt pieces for every setting of `covers`, `T` after this button gave
  8 gores). Two buttons in one window is right when one shows the result and
  the other deliberately does not.

## 3. The dialog, and its rows grouped by section

`dialogGUI({ id: 'pattern', label: 'band and gores', title: 'band and gores',
menu: patternsMenu })`, after `flare and gathers` on the menu, holding three
lil-gui subfolders and then the two buttons.

**The label is not `pattern`.** On a menu called `patterns`, an entry called
`pattern` says nothing — the menu already said that word, and the thing this
one makes is the band drafter, against the flared skirt beside it. `band and
gores` is what distinguishes them: which part of the figure, cut into how many
strips.

- **`the band`** — `covers`, `vLo`, `vHi`, `ease (cm)`. Which part of the
  figure the cloth is for, and how far off the skin it is drafted. `covers` is
  first because choosing one writes the two below it.
- **`the mesh`** — `gores (panels)`, `vertical resolution`. How the band is cut
  up and how finely, which is the pattern's resolution rather than its shape.
- **`trying it on`** — `gravity`, `drape iterations`, out of the orphan folder.
  The two numbers the button reads.
- **`re-draft for this body`**, then **`try the current pattern on`**.

**Two rows stay in the panel**: `seam allowance cm` and `fabric width cm`. They
are read by **nothing this dialog does** — only by `export the pattern as SVG
[P]` on the `import / export` menu, through `nest` and `patternsvg.js`. By the
criterion they do not move, and they join the four already there in
`loose ends -- waistband, sewing time, asym darts`, which is renamed again for
what it now holds: **`loose ends -- waistband, sewing time, cutting out`**.
§6 names the dialog they actually want.

## 4. What the panel is left with

**Three sections**: `loose ends` (6 rows), `the drape -- how the cloth falls`,
and `view`. `pattern` and `try a pattern on` both stop existing — the first
emptied but for two rows that moved to `loose ends`, the second emptied
outright, and an empty folder is not a section
([17-interface.md](../docs/17-interface.md)).

That is the end of the migration's garment-making half: **not one section the
person uses to make a garment is left in the panel.** What remains is the fall
of the cloth, the view, and a folder of rows whose dialogs do not exist yet.
Measured on the served container: **3 sections, 12 rows**, against 21 before
this pair and 76 before the sew dialog that morning
([pattern-dialog-todo.md](pattern-dialog-todo.md) item 1).

## 5. The same stale-pattern trap, with one row exempt

`currentPattern()` is `if (!loadedPattern) { loadedPattern = patternJSON(); }`
— the same shortcut as `currentSkirtPattern`'s, and therefore the same defect
[patterns-menu-spec.md](patterns-menu-spec.md) §6 measured on the flared
skirt: change a slider, press again, get the old pattern.

**One row is exempt, and only one.** `covers`'s `onChange` ends with
`if (loadedPattern) loadedPattern = null`, so changing the band *does* force
the next press to draft. `gores`, `vertical resolution`, `ease`, `vLo` and
`vHi` have no such handler, so changing any of them and pressing the button
tries on the pattern drafted before the change. `re-draft for this body` is the
way out, since its whole body is `loadedPattern = null` and a draft — which
makes it, in this window, not only the draft-only route but **the fix for the
button beside it**.

**Measured, and both halves hold** ([pattern-dialog-todo.md](pattern-dialog-todo.md)
item 2, on the served page, read off the brand cell, which carries the drafted
name): `re-draft for this body` at `bodice`/8 gave `bodice-8gore`; `gores` set
to 12 and the try-on pressed gave `bodice-8gore` **again**; `covers` set to
`skirt` wrote `vLo`/`vHi` 0.0120/0.3213 and the try-on then gave
`bodice-12gore` — a fresh draft, at 12 gores. Named rather than changed, for
the reason that pair gave: the shortcut is
what lets a pattern survive being edited on the cutting table, and clearing it
on every slider change is a behaviour change to the `actions` entry and to `T`
as well, neither of which was in the request.

## 6. Code that no longer fits, named rather than changed (rule 10)

- **`seam allowance cm` and `fabric width cm` are the SVG export's
  arguments**, in a producer's folder. `export the pattern as SVG [P]` is a
  command on `import / export`, and the dialog they belong on does not exist —
  the same shape as the two waistband rows belonging to `[X]`
  ([patterns-menu-spec.md](patterns-menu-spec.md) §6). Three of `loose ends`'s
  six rows are now a press's arguments waiting for that press to grow a window.
- **`ease` is read by two dialogs on two menus.** The draft takes the band off
  the body's offset surface at `params.ease`, and the fit dialog's relax
  measures against the same number (node 22, `fit (static, no physics): the
  relax dialog`). After this pair a person sets the fit's reference inside a
  producer's window, which is the shape `stepCm` and `stepDeg` have in the
  arranging window ([arrange-dialog-spec.md](arrange-dialog-spec.md) §6). Not
  duplicated, not moved, named.
- **`full` is a name without a behaviour**: `band()` gives `dress` and `full`
  the same pair of landmarks, so two of the five choices are indistinguishable
  in the page. Measured and named in node 22 on 2026-11-28, repeated here
  because this pair puts the select in a new window and does not fix it.
- **`params.garment` is the field's name and `covers` is its label**, and the
  field is called the garment while deciding no such thing — it is a band of
  the body. The label was corrected on 2026-11-28; the name was not.
- **`loadedName` is `bodice-${gores}gore` whatever the band is.** Measured in
  item 2: with `covers` set to `skirt`, the press drafted and the bar's brand
  cell read **`bodice-12gore`**. It is the last hard-coded `bodice` in the
  program, after the one the brand cell itself stopped claiming in 2026-10-17
  and the panel's own title.

## 7. The documents this contradicts, corrected in the same turn (rule 10)

- `docs/17-interface.md`: the bar's entry count and the `patterns ▾` row in the
  entry table gain the second dialog; the panel's section list and row count;
  and the sentence that says six sections have moved.
- `docs/09-pattern.md`: wherever it says where the band, gore and allowance
  controls are.
- `docs/04-software.md`: the key list's preamble, which names the buttons that
  duplicate keys.
- `todos/action-menus-spec.md` §5: its `try a pattern on` row is **answered**
  by this pair, and that closes the section — all four orphans named there are
  resolved. Marked, not rewritten.
- `todos/patterns-menu-spec.md` §5: its open question is answered by §2 above.
- `todos/19-todo.md`'s migration item: the section count, and the fact that the
  garment-making half is finished.
- The tree: node **37** (`The patterns menu` — a second entry, and the panel
  figures), node **22** (`covers`, whose every sentence about *"the `pattern`
  folder"* is now about a dialog), node **14** (the bar entries, the dialog
  count, the panel's sections), node **21** (`fit (static, no physics)`, if it
  says where `ease` is set), and a new node for this dialog as a child of 37.

## 8. Acceptance

**Items 1, 2 and 3 of [pattern-dialog-todo.md](pattern-dialog-todo.md) are
done (2026-11-29):** the dialog, its three sections, both buttons, the two
folders closed, `loose ends` retitled with the two rows it took, §5's
exemption measured both ways, and the documents and the tree. Item 4, the gate
and the commit, is what is left.

- The entry, the three sections, both buttons and the renamed `loose ends`
  **driven on the served page** with
  `python3 tools/viewshot.py out.png --url http://127.0.0.1:8777` after a
  rebuild and restart (rule 12).
- The press measured, not asserted: the console line `re-draft for this body`
  prints (`drafted N panels for the current body`) and whatever the try-on
  reports, read back off the served page, at the default `covers` and at one
  other.
- §5's exemption measured both ways: `gores` changed and the button pressed,
  then `covers` changed and the button pressed.
- The panel's sections and rows re-measured the same way.
- `node test/run.mjs` before the commit (rule 6), on `master` (rule 14).
