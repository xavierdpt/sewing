# Working rules for this repo

These are not general advice. Each one is here because it was broken in this
repo, and the cost is recorded next to it.

## 0. Every question starts in the knowledge tree.

The knowledge of this project lives in three places, and they are consulted in
this order, every time — not only when a question looks like a research
question.

1. **The knowledge tree.** `mcp__knowledge-tree__kt_list_tags` for the
   vocabulary, then `kt_find_nodes_by_tags` (also with `partial: true`) and
   `kt_search_text`, then `kt_get_node` to read what they return. Answer from
   the tree if the tree answers.
2. **The documents** in `docs/`, the spec and todo pairs in `todos/`, and this
   file, when the tree is silent or
   thin. What is found there and was missing from the tree **goes into the
   tree before the answer is given**, as a node that states the fact and names
   its source document and section. Reading a document and not writing it down
   is how the same thing gets rediscovered — rule 5's cost, paid again.
3. **The source code**, when neither answers. Read the path the person
   presses, not the capability (rule 9), and write what it does into the tree
   the same way, naming the file and the function.

**Disagreements are resolved by the user, not by the writer.** When a node and
a document say different things, or when the code contradicts either, stop and
put the two readings to the user — what each source says, where, and what
would follow from each. Once the user has said which is right, **both** are
corrected in the same turn, so that the tree, the documents and the code agree
again. Never quietly take one source as the true one; the project has already
paid for deference to the wrong reference (rule 4).

A node that was written from a source that no longer says that is worse than a
missing node, because it will be trusted.

### What is gathering, and what is not

The tree code's own rules, now `kt/TREE.md`, are deliberately
restrictive: write exactly what was asked for, work only from the tree and
from what the user provides, and do not search the web or run probes to extend
the content. That restriction is kept **as to scope** and lifted **as to
sources**, because here the tree is not the whole world — it is an index of a
repository that already exists.

- Reading `docs/` and this repo's source to answer the question in hand is not
  unrequested gathering: it is steps 2 and 3, and the node that comes out of
  it is the question's answer written down once instead of twice.
- **Driving the existing instruments is not a probe.** `tools/trace.mjs`,
  `tools/viewshot.py` and the rest are the repo's own measurements (rules 1
  and 3), and rule 9 is specifically the instruction to press the key rather
  than read the capability. Running them to answer the question is expected.
- **New throwaway scripts still are not.** A question worth a new script is a
  missing tool in `tools/` (rule 3), and that is a change to the project, so
  it is proposed, not performed.
- The web is not a source for a node. Nothing goes into the tree from outside
  this repository unless the user puts it there or asks for it.
- Scope is unchanged: asked for one node, write one node. No figures,
  assessments or follow-ups that were not requested, even when the repository
  holds them — and when the request is unclear, ask instead of filling the
  gap.

### Working the tree

- The tools are the `knowledge-tree` MCP server, declared in `.mcp.json`;
  `node kt/bin/kt.js help` is the same operations on the command line. It
  needs the same environment `.mcp.json` gives the server —
  `KT_DB=docs/knowledge.db KT_SNAPSHOT_DIR=kt/data/snapshots
  KT_EDIT_DIR=kt/data/edit` — and without them it writes its edit and snapshot
  folders next to the database, in `docs/`.
- The tree's code is **`kt/`**: this project's own code, vendored from the
  `knowledge-tree-base` template on 2026-11-26 and no longer tracking it. Its
  own rules are `kt/TREE.md`, renamed from the `CLAUDE.md` it arrived with so
  that a nested rules file cannot compete with this one.
- The rules of the tree are enforced by the database: one parent per node, a
  single root, 1–10 kebab-case tags, **at most 5 children** (split the parent
  first), at most 8192 characters of content. Never write to the database with
  raw SQL.
- How a node is written — opening, sections, sources, cross-references — is
  `kt/writing_style.md`. Follow it; nodes say where a
  fact came from, and a fact that was not checked against a source says so.
- Changing the content of existing nodes goes through an editing session
  (`kt_edit_start`, `kt_edit_dump`, edit the files, `kt_edit_close`), not
  retyped into `kt_update_node`. Take a `kt_snapshot` before any
  restructuring, and run `kt_check` after a large change.
- Report every node created or changed by its full path from the root and its
  id, so it can be found in the tree's browser.
- The tree is at `docs/knowledge.db` and **is committed**: it is knowledge, not
  a cache. Its `-wal` and `-shm` side-files are not. **So checkpoint before
  committing it**, or the commit carries the tree as it was: the MCP server
  holds its connection open all session, SQLite leaves the new pages in the
  `-wal`, and `git status` says the database is unmodified while two new nodes
  exist. `sqlite3 docs/knowledge.db 'PRAGMA wal_checkpoint(TRUNCATE);'` — it
  writes no content, so it is not the raw SQL the rule above forbids — and
  then prove it: copy the `.db` **alone** somewhere and read it with
  `KT_DB=<copy> node kt/bin/kt.js get_tree`, which is what a clone sees.
  `todos/tree-commit-spec.md`.
- The tree's own read-only browser — **not** the garment viewer `app/`, which
  has its own pair of images in `docker/app/` — runs **in docker**, so a
  machine needs docker and
  nothing else: `./docker/knowledge-tree/ktdocker.sh build`, then `start`, on
  `http://127.0.0.1:3001`. The database is mounted, never baked into the
  image. `npm start` in `kt/` still works for a machine
  that already has the toolchain.

> **Cost:** none recorded yet; like rule 8, this one is written down before it
> is broken rather than after. The tree was installed empty, on 2026-11-26,
> with a root and four hubs and nothing else — every fact in it from here on
> arrives by the order above, which is also what keeps it worth consulting
> first.

## 1. Instrument before diagnosing. Never guess at a cause.

When something cannot be seen, build the measurement and let it say what is
wrong. `app/js/clearance.js` samples the cloth surface against the body and
reports the distribution; `node tools/trace.mjs` prints the whole
arrange→sew→weld→drape sequence as a table.

> **Cost:** asked why the dress form showed through the cloth, I asked for a
> screenshot and then guessed — back-face culling, shadows, flipped normals,
> limb capsules — testing four wrong hypotheses with throwaway scripts. The
> clearance field answers it in one run: every vertex outside the body, 40
> edge midpoints inside it. The diagnosis *is* the data.

**A default nobody states is an assumption nobody checks.** `sewcloth`'s
gravity defaulted to −Z, Blender's convention; this project is Y-up; the
viewer's drape never set it. So every X pulled the cloth along the body's
*back* — 12.3 cm of z and 5.9 cm *upward* per vertex — and the garment came
out flat at the front with the cloth piled up behind. Two separate findings
had already been written up as fabric-parameter problems before a person
looking at the screen said "real fabric doesn't behave like this".

> **Cost:** every fold count, hem length and backend comparison taken between
> the wasm drape existing and 2026-10-17. The measurement that would have
> named it in one run — the mean displacement per axis, three numbers — was in
> no instrument, because nobody asks which way a thing fell when they are sure
> they know.

## 2. A scalar with a threshold is verification. Observation needs a
distribution and a location.

`deepestPenetrationCm` sampled vertices only and read `0.00 cm` while the body
was visibly through the cloth. Report where, how much area, and the tail — not
just the worst number over whichever points were convenient.

## 3. Instruments live in the repo. Throwaway scripts are a smell.

If a question is worth a script, the next question probably is too. Eight
single-use scripts in `/tmp` in one session is a missing tool in `tools/`.

## 4. Prefer a proven library to a hand-rolled algorithm — but decide by
measurement, not by deference.

Both halves bite. Contact resolution was hand-rolled as a point query per
vertex, which is why the body came through; the fix is a real solver
(`sim/`). But Blender's native sewing springs left seams 9.2 cm open where
this project's constant-rate feed closes them to 0.024 cm, so the sewing
*algorithm* stays this project's — which is not the same as staying in
`cloth.js`: it moves into `src/sewcloth`, it does not go back to Blender's
springs. Run the comparison (`tools/drape_blender.mjs`) before switching.

> **Cost:** I twice recommended replacing a component that measurably worked,
> because someone suggested it and I did not check first.

**Which solver is the reference for which question** is settled and written
down in `docs/16-solvers.md` §3b. In short, so it is not re-derived:

- the **side-car** is stock Blender and is **the oracle** — it arbitrates;
- **`src/sewcloth`** (wasm, in the page) is **derived from Blender's solver
  and improved on it**, and is the product. It matches the oracle's clearance
  sixty times faster;
- **`cloth.js` is being retired.** It is not the reference for anything, and
  nothing new is built in it. It still runs the sewing, and only until the
  constant-rate feed and the hinge solve are ported.

> **Cost:** I wrote an open item as "why does the wasm drape differ from
> `cloth.js`" — `cloth.js` as the implicit reference — and had to be told
> twice that it is the Blender-derived solver that is the better one and that
> `cloth.js` is on its way out. Both facts were already in the repo, and I had
> read one of them in the same session. Deference to one's own code is the
> same error as deference to someone else's.

## 5. Read this project's own documents before proposing a direction.

`docs/11-cloth.md` already named the vertex-only collision limitation and
already proposed the Blender side-car as the answer. I rediscovered both the
hard way.

## 6. Never change a tuned system without a baseline and a regression run.

The constants in `cloth.js` (`maxPushPerSubstepCm`, `contactRelax`,
`contactDamping`) were set by measurement against the drop test, and the file
says so. Adding a positional correction cost that test its settle.

`node test/run.mjs` is the gate. It takes several minutes. Run it before
committing, not after.

## 7. The viewer and the headless path must do the same thing.

Shared logic goes in `app/js/` (three.js-free, importable by both). Where they
diverged, the viewer sewed with self-collision on — which `assemble.js`
documents as wrong — and its seams stalled at 0.4 cm while the headless path
reached 0.032 cm.

## 8. A dependency's source is readable. Pull it instead of guessing at it.

`deb-src` is enabled on this machine, so the source of anything installed from
apt can be fetched and read: `apt-get source <pkg>` from `src/`, which is the
folder that holds unpacked upstream source and is not part of this project's
code. Blender, the Python side-car's dependencies and the toolchain are all
readable this way. Rule 1 applies to other people's code too — what a library
actually does is a thing that can be looked up, not inferred from its
documentation or its name.

> **Cost:** none recorded yet; this one is written down before it is broken
> rather than after.

## 9. A capability is not a feature. Follow the path the person presses.

Reading the code tells you what exists. It does not tell you what the program
*does*, because that is decided by default values and by which call the button
is wired to. Press the key and read what it calls — `tools/viewshot.py` drives
the real page headlessly, so this is a thirty-second measurement, not an
opinion. **Which copy of the page is itself one of these questions:** by
default that tool serves `app/` from the repository, and `--url` points it at
what is actually being served, which is not the same file when a container is
running (`todos/served-page-spec.md`).

> **Cost:** three in one session, all the same shape. I said "X drapes in
> wasm" having seen `sendToWasm` in `finishAssembly` and not having read
> `params.drapeBackend`, which still defaulted to `'sidecar'` — so every X in
> the page was going to Blender over HTTP while I described it as in-page.
> I shipped a test fixture reachable only by a button in another folder, and
> J — the key someone actually presses — laid out 0 darts; measured, not
> argued, once I finally drove it. And I wrote the queue item for the sewing
> port as four steps that ended at "a `sewWasm` beside `drapeWasm`, so the two
> can be compared", with no step that makes W call it; the user had to ask
> twice before it was written down. Specifying capabilities and omitting the
> wiring is the house error: rule 7's lesson, one level up.

## 10. A document that is out of date is corrected on the spot, and code that
no longer fits is named.

Two standing obligations, from the user, 2026-11-26:

- **When a conflict with existing documentation is detected, that documentation is
  updated** — in the same turn, not noted for later. A document that describes the
  project as it was is read as the project as it is, which is how a retired idea keeps
  being built on. Where the conflict is between sources rather than against a known
  fact, rule 0 decides it first: the user resolves it, and then every source is
  corrected together.
- **Code that no longer fits the project is identified whenever it raises a concern**
  for a new feature or a change to an existing one. Identified, in writing, with the
  files and the entry points — not deleted, and not quietly worked around. Deleting it
  is a change to the project, so it is proposed, not performed (rule 3's shape).

> **Cost:** the premise at the top of `README.md` — a garment built from a library of
> 3-4-5, isoceles and equilateral tiles — was the project's initial idea, and the
> project had long since deviated to drafting cloth pattern pieces and draping them.
> It was still stated as current in `README.md`, in `docs/01-geometry.md`,
> `docs/04-software.md` §5 and `docs/05-physical-kit.md`, and it had just been copied
> into the knowledge tree's root node as the description of the project, because the
> node was written from `README.md` on the day the tree was installed. The user had to
> say it. Every one of those was marked that day, and the code that served the old
> premise was listed in the tree, under "The standard-triangle library is retired".
> **On 2026-11-28 the user removed it**: the code, the markers, and the retired
> passages the markers stood over — `todos/tile-library-spec.md`. The marking is the
> part of this cost that matters, because it is what made the removal a decision
> rather than an archaeology.

## 11. Work runs in a cycle between a spec and its todo, and both live in
`todos/`.

Every piece of work belongs to a **pair of documents in `todos/`**: a spec,
which captures the requirements and resolves the open questions, and a todo,
which is its queue. The cycle is read the spec, pick the next item from it, add
it on top of the todo with an identifier, do it, mark it done in the todo, and
reference it from the spec — then read the spec again. Because every settled
point in the spec carries its "done" reference, what is not marked is what is
left, so the spec stays readable as the list of remaining work and the next
item is chosen from it rather than invented. An item is never renumbered once
identified, since code comments and the spec cite it by identifier. **Something
new gets a new spec + todo pair in `todos/`**, not an item on an existing
queue. The first pair is `todos/18-validation.md` with
`todos/19-todo.md`; a new one is named for its subject, as
`<subject>-spec.md` and `<subject>-todo.md`.

> **Cost:** stated by the user, 2026-11-27, after I described the process from
> the documents as a queue whose done items are deleted and whose record is
> elsewhere — which is what `19-todo.md` said, and which loses the thing that
> makes the cycle work: a done item that is marked rather than removed is what
> lets the spec be read again for the next one.

## 12. When the served copy changes, rebuild and restart the container. Yourself.

The run images **bake the page in**, so a running container serves the page of
whenever it was built. Rebuilding and restarting it is the assistant's job, not
the user's, and it is not to be reasoned about first: rebuild rather than work
out whether you need to, because it is cheaper. Judge staleness by content,
never by the clock. The `start` warning will not save you: it cannot fire for a
container already running while `app/` changes underneath it.

```bash
./docker/app/appdocker.sh build && ./docker/app/appdocker.sh stop && ./docker/app/appdocker.sh start
```

**Asked to rebuild and start the app, rebuild and start the app — nothing
else.** No screenshot, no drive of the page, no report on what the page shows.
That is the whole of the request and the whole of the answer.

Driving the served page is a separate obligation, and it belongs to **changing
something**, not to starting the container: a change under `app/` or `kt/` is
done when the served page has been driven with
`python3 tools/viewshot.py out.png --url http://127.0.0.1:8777`, not when the
repository's copy has. That is what the acceptance items in `todos/` mean when
they cite this rule.

> **Cost:** stated by the user, 2026-11-27, after asking three times in one
> session — `:8777` served a removed control from a 29-minute-old container
> while I reported it gone, having measured the repository three times and the
> served page never. The full account is `todos/show-body-todo.md` item 3 and
> `todos/served-page-spec.md`, which is an entire pair about this same failure,
> and which I had read that session. The second half is the user, 2026-11-28:
> asked only to rebuild and start the app, I rebuilt it, started it, drove it
> and reported the readouts — a measurement nobody asked for, taken because
> this rule read as though every start owed one.

## 13. Search the project, not the directory.

**This repository is 8.5 GB and the text this project wrote is 5.2 MB of it**
— measured 2026-11-28, `du -csh --exclude=node_modules --exclude=vendor app
docs todos tools test kt`. The rest is other people's: `src/` is 6.5 G of
unpacked upstream source, put there by rule 8 on purpose; `sim/` is 1.7 G of
C-IPC; `kt/node_modules` is 111 M; `.git` is 217 M; `out/` holds `.blend`
files. The project's own text is one part in sixteen hundred.

So **a recursive search is given its folders, always**, and that is true of the
dedicated search tools as much as of `grep`:

```bash
grep -rn 'buildGridShell' app/ tools/ test/ docs/ todos/   # yes
grep -rn 'buildGridShell' .                                # reads 8.5 GB
```

A search of `.` is not slow, it is **minutes of disk per call**, and a loop
that does it five times is five times that. If the whole repository really is
the question, say why in the same breath, and exclude `src` and `sim` unless
they are the point.

> **Cost:** stated by the user, 2026-11-28, who asked why the shell was doing
> so much disk I/O. A link check over six markdown files had been written to
> shell out to `grep -rn` with `cwd='.'`, in a loop of five, so each pass read
> several gigabytes of Blender and C-IPC source to find matches in `docs/`.
> It ran for **nineteen minutes** in the background, over three more items of
> work, before the user saw the disk and asked. The scoped version that
> replaced it answers in under a second, and is what the result was taken
> from.
>
> It ran that long because the cleanup was not checked — rule 1, in a place
> where rule 1 reads like housekeeping rather than like diagnosis. Nothing
> about how to kill a process is written down here, because nothing about it
> was unknown.

## 14. This project commits to `master`. No branches.

Work lands on `master`, as every commit in this repository's history has. **Do
not create a feature branch**, and do not offer one: there is one line of
development and one person on it, and a branch adds a merge to think about in
exchange for an isolation nobody needs here.

Committing is still only on the user's word, and rules 0 and 6 still gate it —
checkpoint the tree, run `node test/run.mjs`, before, not after.

**And the rule behind the rule: a default from the assistant's own
instructions is not a decision this project made.** Claude Code's standing
guidance says to branch when committing on the default branch. That guidance
is not in this repository, the user cannot read it, and nothing here asked for
it. Where the two differ, this file wins. Where this file is **silent**, the
repository's own history is the evidence of how the project works — and if
that is unclear, the question is asked rather than a default applied quietly.

> **Cost:** asked to commit the tile-library removal on 2026-11-28, I created
> the branch `remove-tile-library`, committed three times to it, and reported
> it afterwards. The user: *"When did I ask for a new branch ?"* They had not.
> Every prior commit in this repository is on `master`, which was there to be
> read. Reporting a decision after taking it is not the same as it being the
> user's, and the fix was a fast-forward and a deleted branch — cheap this
> time precisely because `master` had not moved.

## Commands

```bash
grep -rn PATTERN app/ docs/ todos/ tools/ test/ kt/   # the project. NEVER `grep -rn . ` (rule 13)

node tools/trace.mjs              # arrange → sew → weld → drape, as numbers
node tools/trace.mjs --sidecar    # the same, draped by the side-car
node tools/trace.mjs --obj bad.obj   # dump the triangles the body comes through
node tools/drape_blender.mjs      # this solver against Blender's, same metric
node tools/drape_blender.mjs --all   # ...swept across every preset, by stiffness
node tools/drape_blender.mjs --edges 1.5,3,4.5 --settle 30   # ...and by mesh
node tools/drape_coefficient.mjs  # Cusick drape test: 100 is card, 0 is no stiffness
node tools/fabric.mjs --mesh-law  # measured bending length against element size
node tools/edits.mjs              # every cutting-table edit, and what each costs
node tools/edits.mjs --darts      # every dart folded shut: the step and the turn
python3 sim/server.py             # the drape side-car the viewer talks to
node test/run.mjs                 # the gate. 298 pass / 0 fail, ~9.5 min
python3 tools/viewshot.py out.png --eval 'JS'   # the viewer, headless, as a PNG
python3 tools/viewshot.py out.png --url http://127.0.0.1:8777   # ...the SERVED page, not app/
cd app && python3 -m http.server 8777     # the viewer, on the host
./docker/app/appdocker.sh build                    # ...or its build image, then its run image
./docker/app/appdocker.sh start                    # the viewer on :8777, out of the run image
./docker/app/appdocker.sh stop | logs | status
mkdir -p src && cd src && apt-get source blender   # read a dependency's source

export KT_DB=docs/knowledge.db                     # the knowledge tree (rule 0)
node kt/bin/kt.js get_tree    # the whole tree as an outline
node kt/bin/kt.js help        # every tree operation
./docker/knowledge-tree/ktdocker.sh build          # the build image, then the run image
./docker/knowledge-tree/ktdocker.sh start          # the tree's browser on :3001
./docker/knowledge-tree/ktdocker.sh stop | logs | status
```
