# Two menus on the bar: the actions, and import/export — TODO

The queue for [action-menus-spec.md](action-menus-spec.md). Newest on top; an
item is marked done, never deleted, and the spec references it back (rule 11).

- [x] **7. `draft, sew and hang it [K]` and `put the pieces on the table [T]`
      onto the actions menu** — done 2026-11-29, asked for by the user:
      *"'draft, sew and hang it' is also an action so it must be moved to the
      action menu. Same for 'put the pieces on the table'. And these two
      actions, as other actions, must be documented in the user guide."*

      Two `actionsMenu.command` entries in `main.js`, between `try the current
      pattern on` and `1. lay the pieces out`, running `startSkirt` and
      `openTable`; the two panel rows removed (`fSkirt`'s `k`, `fTable`'s
      `t`), which is spec §2 applied to them.

      **Driven on the served page** after a rebuild (rule 12), `python3
      tools/viewshot.py --url http://127.0.0.1:8777`, every figure read off
      `:8777`. The menu reads six entries: `try the current pattern on | draft,
      sew and hang it [K] | put the pieces on the table [T] | 1. lay the pieces
      out [J] | 2. sew / stop the seams [W] | 3. weld what closed, and drop
      [X]`. Both new entries picked by a real click:

      | picked | what the page did |
      |---|---|
      | `draft, sew and hang it [K]` | *4 panels, waist ring 78.3 cm, hem 160 cm (flare 2.044x, gather 1x); each panel is a 21.28 deg sector* |
      | `put the pieces on the table [T]` | *4 pieces on the table. Pick a tool, then drag from an apex outwards. U undoes. J lifts them onto the body.* |

      Each pick closed its menu (0 pops open after), **no bar entry lit and no
      entry carried a dot** — §3's requirement, measured again now that the
      menu is six entries. Frames were pumped between the picks, for the reason
      item 3 records. The panel: **7 sections, 76 rows** (78 before), and
      neither removed label found anywhere in it.

      `node test/run.mjs` (rule 6): **304 PASS**, `ALL CHECKS PASSED`, exit 0
      -- the count CLAUDE.md records, unchanged, as item 4 expected: moving a
      button is page wiring and the gate covers none of it.

      Documents and the tree corrected in the same turn (rule 10):
      `17-interface.md` — the bar reads *ten commands*, the `actions ▾` row
      lists all six, the migration count says *fourteen buttons on 2026-11-28
      and two more on 2026-11-29*, and *"A menu of commands"* gains the
      2026-11-29 paragraph with the 78 → 76 reading; `04-software.md` — the key
      list's preamble names `K` and `T` as entries too, and says which keys are
      left with only a panel row (`space`, `U`, `D`, `A`, `C`). The spec: §0
      records the widening in the user's words, §1's table is six rows and its
      *"K is not on the actions menu"* paragraph is now two items wide, §2
      gains the two removals, §6 the acceptance.

      The tree, in one editing session after a `before-actions-k-t` snapshot:
      node **23** retitled *The actions menu: the six things that change the
      screen* and rewritten -- six rows in its table, a *Which route to pick*
      section separating the two whole-garment routes from the table, and the
      2026-11-29 readings; node **14**'s `A menu of commands` lists all six and
      its panel figure falls to 76 rows; node **6** (`Circle-skirt workflow`)
      now says each of its five keys is also an `actions` entry, and marks the
      two folders that lost their button while keeping their fields.
      `kt_check`: no problems.

      **The link rows are in** -- after the user reconnected the MCP server.
      `kt_add_link` had rejected `to_id` again (*Expected number, received
      string*) although 7c1efc8 fixed exactly that: the running server predated
      the fix and was serving the old schema, so the first attempt here failed
      and the reconnection is what took it. Node 23's note on its link to node
      6 now reads *the five keys measured end to end* rather than the four steps
      it was written for, and node **6** has a link row back to node **23**,
      which item 5 could not give it. `kt_check` after: no problems.

- [ ] **6. The two actions the request still has not named** — `re-draft for
      this body` in `pattern` and `re-drape what is on screen now` in `the
      drape`. Each changes what is on screen, so each meets the criterion in
      §0, and neither was named by the user. Opened rather than done (spec §1).
      *Originally:* **The three actions the request did not name** — `K` (draft,
      sew and hang the flared skirt), `re-draft for this body` in `pattern`, and
      `re-drape what is on screen now` in `the drape`. `K` was asked for on
      2026-11-29 and is item 7.

- [x] **5. Correct the documents and the tree in the same turn** — done
      2026-11-28. `17-interface.md`: the bar table gains the two menus and
      reads seven entries, the still-in-the-panel seven is marked as
      *unchanged by them* (buttons moved, not sections), and *"Two labels that
      are still wrong"* becomes *"A menu of commands, and the labels it put
      right"* — one closed, the panel's `'bodice'` title still open.
      `04-software.md`: the key list gains `X`, its preamble no longer says
      the strip is wrong about `T`, and `try the current pattern on` is named
      on the actions menu. `19-todo.md`: the help-strip item is marked done
      against this pair, and the migration item records that the command menus
      left its count alone.

      The tree, in one editing session after a `before-action-menus` snapshot:
      node **14** gains *A menu of commands* and its bar figures are
      re-measured; node **21**'s table row for `try the current pattern on`
      now says `actions` menu; node **22**'s sentence likewise. Node **6**
      was read and left alone — it is a table of keys, and every key in it
      still does what it says. The user guide (node **20**) gains two
      children: **23** *The actions menu: the four things that change the
      screen* and **24** *The import / export menu, and what belongs in files
      instead*. `kt_check`: no problems.

      **One thing could not be done: the two new nodes have no link records.**
      `kt_add_link` rejects every call with *Expected number, received string
      at to_id* — `from_id` validates and `to_id` does not, whatever is passed
      and in either direction, so it is the tool and not the argument. The
      cross-references are in the prose, by title, which is what
      `kt/writing_style.md` asks for; what is missing is the `links_out` rows
      that would make them clickable. To be added when the tool takes them.
      *Originally:* (rule 10, rule 0): `17-interface.md`'s bar table, its
      counts and its *"two labels that are still wrong"*; `04-software.md`'s
      key strip; `19-todo.md`'s migration item and its help-strip item; tree
      node **14**, node **22**, node **6** if it names a folder that lost a
      button; then the user guide under node **20**.

- [x] **4. `node test/run.mjs`** — the gate (rule 6). Done 2026-11-28:
      **304 PASS / 0 fail**, `ALL CHECKS PASSED`, exit 0 — the count CLAUDE.md
      records. Nothing here touches what the gate covers: the two menus are
      page wiring, and the fourteen removed rows were buttons.

- [x] **3. Drive the served page** — done 2026-11-28, on the rebuilt
      container, every figure below read off `:8777` and not off `app/`.

      The bar: `(unsaved) · body ▾ · fit · actions ▾ · import / export ▾ ·
      files · cloth · tests ▾` — **seven entries**, two of them new. The panel
      still holds **seven sections** and **78 rows**: no section moved, only
      buttons, so [17-interface.md](../docs/17-interface.md)'s migration count
      is unchanged by this pair.

      All eight entries picked by a real click. Each closed its menu, and
      **neither bar entry ever lit and no entry ever carried a dot** — a menu
      of commands has nothing on screen to report, which is §3's requirement
      measured rather than argued:

      | picked | what the page did |
      |---|---|
      | `try the current pattern on` | drafted and draped: `VERDICT: good fit`, and the exports that followed were named `bodice-8gore` |
      | `1. lay the pieces out [J]` | *4 pieces laid out around the body, all selected. 134 stitches waiting on 4 seams and 4 darts* |
      | `2. sew / stop the seams [W]` | *sewing 134 stitches on 7 seam(s) … 13.4 cm to take up at 4 cm/s*, run in `src/sewcloth` |
      | `3. weld what closed, and drop [X]` | *welded 97.8 % of the stitches; 1049 vertices*, then *wasm drape: 180 frames … Inside the body: 0 cm at 0 sample points* |
      | `import a pattern (JSON) … [I]` | a file picker, `.json,application/json` |
      | `export the pattern as SVG [P]` | `bodice-8gore.svg`, `fabric 140 x 146 cm` |
      | `export the pattern as JSON` | `bodice-8gore.json` |
      | `export the garment as OBJ [E]` | `bodice-8gore.obj` |

      Downloads were counted by wrapping `HTMLAnchorElement.prototype.click`
      in the page before the picks, since a headless run has nowhere to put a
      file; the picks themselves are real clicks on the real entries.

      **Frames have to be pumped between the picks.** The first run read W as
      doing nothing, and the same was true of the **W key** — the two paths
      agreeing, which is the thing this item is for. `withBusy` defers the
      work, headless Chrome fires no rAF, so J had not run yet when W was
      picked and `toggleSewing` returned on `!assembling`. Not a defect in
      either path, and worth knowing before the next person reads a silent
      action as a broken one.

      **Every key the strip names, dispatched as a real `keydown`** (§4), on
      the served page: `K` *4 panels, waist ring 78.3 cm, hem 160 cm*; `T`
      *4 pieces on the table*; `J` *4 pieces laid out … 76 stitches on 4
      seams*; `W` *sewing 76 stitches on 4 seam(s): 16.9 cm to take up*; `X`
      welds and drops; `I` the file picker; `P` `skirt-4panel.svg`; `E`
      `skirt-4panel.obj`; `C` cycles `colour by` `defect` → `strain` → `fit`,
      the panel's select reading back each time. `space` and `U` are the two
      that say nothing: `space` relaxes or plays and logs neither, and `U`
      with nothing to undo does nothing at all — both correct, and both
      invisible, which is this document's recurring complaint rather than a
      finding of this item.

      The ten removed rows were looked for by name in the panel afterwards:
      none present. The `files` dialog reads `name this dress form | save the
      dress form | load a dress form | save the pattern (darts and all) | load
      a pattern onto the table` — five rows, no exports.

- [x] **2. The two menus, and the fourteen rows out of the panel** — done
      2026-11-28. `actionsMenu` and `ioMenu` in `main.js` above the `pattern`
      folder; the fourteen rows removed from seven sections, each matched
      exactly once before deletion so a renamed row could not be missed.
      The help strip was checked key by key against the handler and corrected:
      `T` now says *cutting table*, `X` is listed at last, and `space` says
      *relax / play*, which is what it does. **The HUD says it too**, and that
      was found by looking at the screenshot rather than by grepping: its last
      line read *press K to draft a skirt for it, or T to try a pattern on*.
      It names the actions menu now.
      *Originally:* **The two menus, and the fourteen rows out of the panel** — §1 and
      §2. `actions ▾` and `import / export ▾` in `main.js`, then the removals
      from `pattern`, `try a pattern on`, `flare and gathers`, `sewing by
      hand`, its `sew` subfolder, `view` and the `files` dialog. Also the help
      strip in `index.html` (§4): `T` says *cutting table*, and `X` is listed.

- [x] **1. `Menu.command` in `dockui.js`** — done 2026-11-28, 31 lines.
      *Originally:* **`Menu.command` in `dockui.js`** — §3. A menu entry that runs
      something and closes, rather than opening a dialog: no open state, no
      dot, not counted by `_sync`.
