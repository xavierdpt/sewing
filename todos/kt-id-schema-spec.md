# A reused zod schema becomes a `$ref` the client cannot follow — SPEC

Paired with [kt-id-schema-todo.md](kt-id-schema-todo.md), which is its queue
(rule 11). This document holds the requirement and the resolved questions; the
todo holds the work they imply.

## 0. The premise

**From the user, 2026-11-28:** *"Then fix kt_add_link."*

`kt_add_link` could not be called at all. Every call was refused before it
reached the tree:

```
MCP error -32602: Input validation error: Invalid arguments for tool
kt_add_link: Expected number, received string at to_id
```

`from_id` validated and `to_id` did not, in either direction, with and without
`note`, whatever integers were passed. That is not an argument that was typed
wrongly: it is the same value, in the same call, accepted in one field and
rejected in the next. The cost is recorded in
[action-menus-todo.md](action-menus-todo.md) item 5 — two user-guide nodes
written that day carry their cross-references in prose, as
`kt/writing_style.md` asks, but have **no link rows**, because they could not
be added.

## 1. What it actually is

Measured, not reasoned about (rule 1), by speaking to the server over stdio
and reading the schema it advertises — `initialize`, `notifications/initialized`,
`tools/list`:

```json
"kt_add_link": { "properties": {
  "from_id": { "type": "integer", "exclusiveMinimum": 0 },
  "to_id":   { "$ref": "#/properties/from_id" },
  "note":    { "type": "string", "default": "" } } }
```

`kt/server/ops.js` defines **one** zod schema, `const id =
z.number().int().positive()`, and uses the same object in both fields.
`zod-to-json-schema`, inside the MCP SDK, writes a definition the first time it
meets an object and a **`$ref` to it** every time after. A client that does not
resolve `$ref` sees `to_id` as a field with no type, sends `"14"` rather than
`14`, and the server's own zod — which does not coerce — refuses it.

So the field was untypeable from the outside, and only ever the *second* one:
the first use carries the type. That is why `from_id` worked. **The bug is in
what the server advertises, not in what the client typed**, which also means
no amount of retrying from the client side could have worked.

## 2. Six tools, not one

The same probe, over every tool the server advertises. Every input shape that
uses one zod instance twice is affected:

| tool | the field the client cannot type |
|---|---|
| `kt_add_link` | `to_id` |
| `kt_remove_link` | `to_id` |
| `kt_move_node` | `new_parent_id` |
| `kt_copy_links` | `to`, and each item of `ids` |
| `kt_create_node` | `links[].to` (refers back to `parent_id`) |
| `kt_split_node` | `groups[].children[]`, and `parent.tags` (the `tags` schema, reused the same way) |

`kt_retire_node` takes two ids and **escapes**, which is the detail that makes
the mechanism certain rather than plausible: it writes `id.describe(...)` and
`into: id.describe(...)`, and `.describe()` returns a *new* zod instance, so
there is nothing to point a `$ref` at. The bug is object identity, not the
field name, the position or the type.

Only `kt_add_link` was ever observed failing, because it is the only one of
the six this session called. The other five are the same defect waiting for
the call that needs them — `kt_move_node` in particular, which is how a node
is restructured.

## 3. The fix: an id is a factory, not a constant

`const id = () => z.number().int().positive()`, called at each field, so no
two fields share an instance and every property is written out inline. Same
for `tags`. It is three characters per use, it keeps the single definition
that made `ops.js` worth reading, and it cannot regress silently because §4
checks the advertised schema rather than the source.

**Rejected: coercing with `z.coerce.number()`.** It would accept the string
the client sends and the tool would work — but the schema would still
advertise a field with no type, every other client would still be guessing,
and the next shape of wrong value (`"fourteen"`, `null`) would arrive deeper
in. The thing that is broken is the description of the interface, so that is
what is repaired.

**Not changed: the MCP SDK's use of `zod-to-json-schema`.** `$ref` is legal
JSON Schema and the SDK is entitled to emit it; `ops.js` is this project's
code and the cheaper place to not provoke it. Named here rather than silently
accepted, because if a client ever does resolve `$ref`, this fix is still
correct and still unnecessary (rule 10).

## 4. Acceptance

All five items of [kt-id-schema-todo.md](kt-id-schema-todo.md) are done
(2026-11-28): the factories, the schema read back with no `$ref` left over 21
tools, the tree's own tests at 25 pass / 0 fail, the eight link rows, and the
browser image rebuilt. The tree records it as *One zod schema in two fields
made a tool uncallable* (node 25).

The criteria they were held to:

- The advertised schema is **read back from the running server** over stdio,
  for every tool, and no `$ref` remains anywhere in any of the six.
- `kt_add_link` is **called through the MCP server** and the link appears in
  the tree (rule 16). A call with a genuinely wrong type is still refused: the
  fix must not become coercion by accident.
- The two user-guide nodes written on 2026-11-28, **23** and **24**, get the
  link rows they could not have, which is what the user asked for.
- `node --test kt/test` — the tree's own tests — green, and the tree's browser
  image rebuilt and restarted, since `kt/` is baked into it (rule 12).
- **The session's own connection keeps the old schema** until the MCP server
  is restarted: a stdio server is started once, and the tool list the client
  holds was fetched then. So a fix verified over a fresh stdio connection may
  still fail from this session, and that is not the fix failing. Recorded here
  because it is the exact shape of a wrong diagnosis.
