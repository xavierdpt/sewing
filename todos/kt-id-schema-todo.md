# A reused zod schema becomes a `$ref` — TODO

The queue for [kt-id-schema-spec.md](kt-id-schema-spec.md). Newest on top; an
item is marked done, never deleted, and the spec references it back (rule 11).

- [x] **5. The tree's browser image** — done 2026-11-28: rebuilt, stopped and
      started, serving on `:3001`. **`tools/viewshot.py` cannot drive it** —
      it waits for `__pump`, which only the garment viewer defines, and exits
      *the viewer did not boot*. So the container was measured through its own
      read-only API instead: `GET /api/ops` advertises six read operations
      with **no `$ref`**, and `POST /api/ops/get_node` for node 23 returns the
      four link rows added in item 4. The browser is read-only, so it could
      not have shown the defect in the first place — the `$ref` only ever
      reached an MCP client.

- [x] **4. The links that could not be added** — done 2026-11-28, eight of
      them, all through the MCP server (rule 16): **23** → 14, 21, 22, 6;
      **24** → 14, 19; and the new node **25** → 23, 16. `kt_check`: no
      problems.

      **This session's own `kt_add_link` still fails**, and that is the spec's
      §4 note rather than a regression: a stdio MCP server is started once and
      the client's tool list was fetched then, so this connection goes on
      sending `"25"` until the server is restarted. The links above were added
      over a fresh connection to the same server code and the same database.

- [x] **3. The tree's own tests** — done 2026-11-28: **25 pass / 0 fail**.
      The command is `npm test` in `kt/` (which runs `node --test
      test/*.test.js`); `node --test kt/test` from the repository root reports
      a failing test that is really `MODULE_NOT_FOUND`, which is worth knowing
      before it is read as a broken tree.

- [x] **2. Read the advertised schema back** — done 2026-11-28. **21 tools,
      no `$ref` anywhere**; `kt_add_link` now advertises `to_id` as
      `{"type": "integer", "exclusiveMinimum": 0}`, the same as `from_id`.
      Six calls went through and six rows appeared in the tree. A seventh,
      passing `"14"` as a string, was **still refused** — the fix is a
      repaired description, not coercion.

- [x] **1. `id` and `tags` become factories in `kt/server/ops.js`** — done
      2026-11-28, seventeen use sites across eleven ops, each matched before
      it was replaced. The reason is a comment at the definition, because the
      next person to write `const id = z.number()...` and use it twice
      reintroduces this exactly; `kt/README.md`'s *Changing the code* gained
      the same rule, since that is where a new operation is written.
