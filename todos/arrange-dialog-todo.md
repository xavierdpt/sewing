# select and move the pieces move into the lay-out action — TODO

The queue for [arrange-dialog-spec.md](arrange-dialog-spec.md). Newest on top;
an item is marked done, never deleted, and the spec references it back
(rule 11).

- [x] **7. The ± pairs become one label and two buttons, and the
      parentheticals become tooltips. DONE 2026-11-29.** From the user,
      2026-11-29: *"for the -/+ buttons, it should be text label, - button,
      + button, another text label, - button, + button, next row, so two text
      labels per row, one "-" button, and one "+" button per label"*, and: *"Also what you put in
      parentheseses should be tooltips, I don't know what you decided to put
      descriptory text on buttons in parentheses."*.

      Item 1 put the twelve ± controls in two columns of labelled buttons, so
      each transform's label is printed **twice**, once on `−` and once on
      `+` — six rows, twelve labels. The row becomes
      `label | − | + | label | − | +`: six labels, twelve small buttons,
      **three rows**. Settled with the user before any of it was written:

      - **Only the ± pairs.** The two step sliders keep the whole row, the
        seven placement buttons and the four `select` buttons keep item 1's
        two-per-row labelled buttons.
      - **The window stays 430 px.** A label cell is ~140 px against the
        ~198 px a button's label has today, so a label that wraps today wraps
        the same way; nothing is clipped that was not.
      - **The five parentheticals in this window become `title`
        tooltips** — `spin (in its own surface)`, `tilt (lean the top out)`,
        `swing (like a door)` in `arrange.TRANSFORMS`, and
        `flip (lay it face down)`, `lay flat (a tangent plane)` in `main.js`.
        That is the idiom the project already has: `hint` on a dialog and on a
        menu command (`dockui.js`), `.domElement.title` on a controller
        (`main.js` line 2851). Parentheticals elsewhere on the page are
        **named, not changed** (rule 10): `fit (static, no physics)`,
        `draw the body inset by, cm (cloth half-thickness)`, and the tool
        radio's `select -- drag to orbit` family.

      Who decided the parentheses: **nobody**. `git log -L300,307:app/js/arrange.js`
      has them arriving with `arrange.js` itself in `6fc4090`, written that way
      in one go and never put to the user — the same shape as item 6's
      "it was not a decision". The user's words were *"I don't know what you
      decided"*, and the answer is that nothing was decided at all.

      **What it took.** `arrange.TRANSFORMS` gains `hint` beside `label`, so
      `spin`, `tilt` and `swing` are names again; `main.js` writes each pair as
      a `.btn-label` div appended to the folder's own `.children` followed by
      its two sign controllers, each tagged `.nudge`, with the pair's meaning
      on the label's `title` and the whole phrase on each button's;
      `index.html`'s `.btn-grid` becomes
      `grid-template-columns: 1fr auto auto 1fr auto auto`, a labelled button
      spanning three columns and a sign button one. The label is a plain div
      because **lil-gui has no controller for text** — every controller's name
      lives inside its own widget, which is the same fact that made two columns
      of buttons read in item 1.

      **Measured on the served page after a rebuild** (rule 12), against
      `git archive HEAD` served on `:8778` in the same hour (rule 2 — the
      before and after are one measurement, not a figure quoted from this
      morning):

      | | `:8778`, committed | `:8777`, rebuilt |
      |---|---|---|
      | `move the selection` columns | `210.5px 210.5px` | `118.5px 39px 39px 118.5px 39px 39px` |
      | its grid rows | 12 | **9** |
      | the window | 856.5 px | **709.5 px** |

      The six names read `around the body, up / down, out / in, spin, tilt,
      swing`, with `in its own surface`, `lean the top out` and `like a door on
      its hinge` as their `title`s. **A sign button was pressed, not inspected**
      (rule 9): two real clicks on the `−` beside `tilt` took SKIRT-01 from
      `0 deg` to `-10 deg` at the 5 deg step, and its tooltip read
      `tilt − (lean the top out)`.

      Two costs, both mine and both in the driving rather than in the page.
      `:8778` was **already held by a server from an earlier session**, started
      at 10:02 and serving a copy from before items 5 and 6, so the first
      "before" reading was of a page three commits old — it announced itself by
      printing the removed *press G* instruction, which is the only reason it
      was caught. The port a measurement is served on is as much a question as
      the page (rule 9, `todos/served-page-spec.md`). And an exception thrown
      inside an `--eval`'s promise **never rejects it**, so `viewshot.py`'s
      `awaitPromise` waits for ever: two runs were killed at 120 s and 420 s
      before the promise was given a `try/catch`, and the fault was a selector
      of mine matching the root `.children` ahead of the folder's.

      Documents, in the same turn (rule 10): `17-interface.md`'s *Buttons in a
      grid* gains the six-column paragraph and its figures; `15-manual-sewing.md`
      §6 says a pair is one name and two buttons and its table's right-hand
      column is what the tooltips say; §9 reads *a grid* rather than *two
      columns*. The spec's §3 gains both bullets — the six columns and the
      tooltips — with the old two-column sentence rewritten rather than
      deleted, since what it got wrong is the point; §6 names the parentheticals
      still on the rest of the page; §7 records that items 5, 6 and 7 all came
      after it was first written. Tree: node **34** carries the new shape, the
      measured columns and heights, and the tooltip rule. `kt_check`: no
      problems. `node test/run.mjs` before the commit (rule 6):
      `ALL CHECKS PASSED`, exit 0 — as in item 3, nothing here is in what the
      gate covers, since the controls kept the functions they call and only
      their labels and their cells changed.

- [x] **6. …and then the key, and the function. DONE 2026-11-29.** Asked why
      the key was being kept, the honest answer was that it was not a
      decision: item 5 took the word *button* narrowly, the way
      [console-readouts-todo.md](console-readouts-todo.md) item 5 had. That
      reading does not survive being stated — what it left was an
      **undiscoverable key that did the wrong thing**, which is worse than
      either a visible wrong button or no feature. The three ends were put to
      the user (fix the one line / remove the key / leave it) and the answer
      was *"Remove the key too, obviously."*

      Gone: `case 'g'` from `arrangeKey`, and `selectAdjacent` itself, which
      had no other caller once the key went — the question *"is the related
      function still used?"* is what made that check part of the work rather
      than an afterthought. Also gone from the **console instructions `J`
      prints**, which told the person to *"press G to add the next piece
      along"*: step 4 says shift-click now. That line is the reason this
      mattered — the page was teaching the gesture.

      Driven on the served page after a rebuild (rule 12): `g` dispatched as a
      real `keydown` on a selection of `[0]` leaves it **`[0]`**, `a` still
      answers `[0,1,2,3]`, the window reads **25 rows** (`select` 4), and no
      button matches `grow`.

      `04-software.md`'s `arrangeKey` list drops `G` and says it is bound to
      nothing in either map — which also corrects *"so `A` and `G` mean one
      thing on the table and another off it"*, written when `G` grew the tiled
      shell; `15-manual-sewing.md` §9's key row says it was removed and what
      to do instead; `17-interface.md` reads 25 rows. Tree: node **35** is
      rewritten as the record of a removed feature and retitled *grow (G):
      what it selected, and why it was removed*, nodes **6**, **23** and
      **34** no longer tell anyone to press it. The `.btn-grid` comment in
      `index.html` quoted the removed label as its example of a label that
      wraps; it quotes `mirror across the centre front` instead.

- [x] **5. `grow: add whatever shares a seam [G]` loses its button.
      DONE 2026-11-29.** From the user, who asked what the row did and then:
      *"Remove that button."*

      What it does was measured first, on the served page (rule 1 — the
      diagnosis is the data). `selectAdjacent` tests the set it is adding to,
      in one pass over `assembling.laid.stitches`, so a piece added early
      pulls in **its** neighbours later in the same press, and how far one
      press travels depends on the order `layOut` put the stitches in. On the
      default four-panel skirt, whose pair order is `0-3, 0-1, dart@P0, 1-2,
      dart@P1, 2-3, dart@P3`: from `[0]` one press gives `[0,3,1,2]`, the
      whole garment; from `[1]`, `[1,0,3,2]`; from `[2]`, `[2,1,3]` — three of
      four. The label and `15-manual-sewing.md` §9 both say *the next piece
      along*.

      **The row is gone; the `G` key is not.** `case 'g'` in the keydown
      handler still calls `selectAdjacent`, which is the one caller left, and
      the function carries a comment saying so and what it really does. The
      defect is **named, not fixed** (rule 10): the fix is one line — test
      against a frozen copy of the selection — and a change to the code is
      proposed, not performed.

      Driven on the served page after a rebuild (rule 12): the window reads
      **25 rows**, `select` 4 (`select all [A] | select none | invert | still
      unsewn`), no button in the page matches `grow`, and the `g` key
      dispatched as a real `keydown` on `[0]` still answered `[0,3,1,2]`.

      Documents: `15-manual-sewing.md` §9 says `select` is four buttons and
      that **G** is a key only, with what one press really selects;
      `17-interface.md` reads 25 rows and records that **two of the window's
      27 rows were removed within hours of a person reading them** — the
      argument for the window and against the panel in one line. Tree: node
      **35** *grow (G): what it actually selects* holds the measurement, and
      nodes **34** and **35** say it is a key now.

- [x] **4. Correct the documents and the tree** — done 2026-11-29, in the same
      turn as the change (rule 10, rule 0).

      `17-interface.md`: the bar's count gains the **thirteenth dialog that is
      on no entry at all**; *"Migrating the rest"* reads **six sections, 43
      rows** against 70 in the same hour, and records that a section can stop
      existing a second way — not by deletion but because everything in it
      moved somewhere better; and *"A menu of commands"* gains the second
      2026-11-29 paragraph, with the three new things (a dialog on no entry, a
      dialog that refuses to close, buttons in a grid) and the figures each
      was measured at. `15-manual-sewing.md` §9: **J** opens the window, which
      has no entry and no `×` while there are pieces to move.
      `04-software.md`: `A` is no longer a panel-only key, the arranging key
      map says the window holds the same operations as buttons, and the bar
      and panel counts are current. `sew-dialog-spec.md` §3 is marked
      **superseded the same day** and its §5 row **answered**;
      `action-menus-spec.md` §5 likewise; `19-todo.md`'s migration item now
      answers both of its two orphaned folders and reads 43 rows over six.

      The tree, in one editing session after a `before-arrange-dialog`
      snapshot: node **14** gains *"A dialog on no entry, which refuses to
      close"* and its figures become thirteen dialogs, six sections, 43 rows —
      it was 8190 of 8192 characters, so the paragraph was paid for by
      trimming prose whose detail lives in `17-interface.md` and in node 31,
      and it closes at 8104; node **23** says that one of its five commands
      now opens a window *as part of doing the thing*, which is not the same
      as being a dialog entry; node **6** (`Circle-skirt workflow`) says what
      **J** opens and that `sewing by hand` no longer exists. A new child of
      23, node **34** *The arranging window: what J opens* — the three new
      things, what is in the two folders, and the measured figures. Link rows:
      **34 → 14**, **34 → 31**, **23 → 34**, **6 → 34**. `kt_check`: no
      problems.

- [x] **3. `node test/run.mjs`** — the gate (rule 6). Done 2026-11-29:
      `ALL CHECKS PASSED`, exit 0, no `FAIL` line. As expected, nothing here
      is in what the gate covers: the window is page wiring, and the controls
      kept the functions they called from the panel.

- [x] **2. Drive the served page** — done 2026-11-29, on the rebuilt
      container, every figure read off `:8777` and not off `app/`.

      **The bar is unchanged**: seven entries, `body | fit | actions | import /
      export | files | cloth | tests`. The window is the **fourteenth `.dlg`
      on the page and is listed by nothing**, which is the whole of
      `entry: false`.

      `1. lay the pieces out [J]` **picked by a real click**: the pieces were
      laid out *and* the window opened — `display: block`, titled `select and
      move the pieces`, **27 rows in two folders** (`select` 6, `move the
      selection` 21), each folder's `.children` reporting
      `grid-template-columns: 210.5px 210.5px`, and the `×` **gone**
      (`display: none`, `.pinned` on the dialog). The `actions` entry did
      **not** light and carried no dot, which is correct and is the command's
      three consequences still standing: the entry is a command, and the
      window it opens is on no entry.

      **The `j` key does the same**, dispatched as a real `keydown` with the
      window shut: open at `520,46`, 857 px tall, no `×`.

      **The pin holds and the fold still works.** A real click on the `×`
      while pieces were on the body: `display` stayed `block`. The fold button
      on the same bar: body `none`, the window 37 px — and unfolded again, 857.
      Through a sewing pass (`w`, 400 frames) it stayed pinned.

      **`X` releases it.** After `w` and `x` — *welded 97.8 % of the stitches
      (within 0.25 cm); 1049 vertices*, three seams left basted — the window
      read `pinned: false` and the `×` was back; clicked, it closed.

      The panel, counted as [17-interface.md](../docs/17-interface.md) counts
      it: **6 sections, 43 rows**, with no `sewing by hand` in it. The 70 rows
      it is measured against were read **the same hour** off `git archive
      HEAD` served on `:8778`, so the before and after are the same
      measurement and not a figure quoted from an earlier day.

      Two things that cost a measurement each. `withBusy` defers the work and
      headless Chrome fires no rAF, so a `--eval` that reads the page back in
      the same breath as the click reads it **before the action has run** —
      the first reading said the window had not opened, and the fix is a
      `--eval` of `new Promise(r => setTimeout(..., 1500))`, which
      `viewshot.py` awaits. And `const` in two `--eval`s is one global scope:
      the second throws *already declared* and takes the rest of the run with
      it.

- [x] **1. The dialog, the pin, the grid, and the folder out of the panel** —
      done 2026-11-29.

      `main.js`: `dialogGUI({ id: 'arrange', entry: false, width: 430, title:
      'select and move the pieces' })` where `fHand` was, with `select` and
      `move the selection` as folders inside it, both carrying `.btn-grid`;
      `arrangeDialog.open()` at the end of `startAssembly`, beside the
      `playing = false` that says the arrangement is the person's to make; and
      `syncArrangeDialog()` in `updateHUD`, beside `syncSewButton`. `fHand`,
      `fSel` and `fMove` no longer exist in the panel.

      `dockui.js`: `MenuBar.dialog` returns before building any button when
      `entry === false`, and `Dialog.setPinned` removes the `×` and makes
      `close()` return early. Nothing else changed — and the first draft of
      the pin leaked its early return into **`Menu.close`** as well, since
      both classes have a `close()` that opens on `this.isOpen = false`; a
      menu has no pin, and a line saying it could would be one more thing to
      disbelieve.

      `index.html`: `.btn-grid > .children` is a two-column grid; a
      `.controller` that is not `.function` takes `grid-column: 1 / -1`; a
      button's label wraps rather than clipping. It styles lil-gui's own
      structure, which is why it is here and not in `main.js` — and the reason
      two columns of buttons read at all is that lil-gui puts a function
      controller's `.name` *inside* its `<button>`, so there is no label
      column to keep aligned.

      **The default position is explicit**, `x: min(520, …), y: 46`, not the
      cascade every other dialog uses: the cascade put an 857 px window at
      `y = 436` and ran it off the bottom of the screen, which was measured
      before it was fixed. A window that opens by itself has to land somewhere
      good.
