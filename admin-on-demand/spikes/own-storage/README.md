# Own-storage spike: the guests flow with changesets in Postgres

December 2026, Postgres 16. This runs the same flow as the
[Directus spike](../directus/README.md), but on storage we control, to test
the full-CMS pitch: "nothing changes without a changeset, schema included."
The question is whether the four things the Directus gateway couldn't do
become possible, and what they cost.

The rules are Postgres functions in `schema.sql` (255 lines). `server.mjs`
(about 400 lines formatted) only exposes them: four MCP tools for the agent and a review
page for people. It has no write privilege of its own, and connects to
Postgres as whoever is acting.

| Role                  | Can do                                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| `agent`               | Read content, propose changesets, propose reverts                                                         |
| `editor` (a reviewer) | Everything above, plus apply or reject changesets and make direct edits, which are recorded as changesets |
| Anyone                | No `insert`, `update`, `delete` or `alter` on content tables. Only the functions' owner writes.           |

## Results

The agent's changeset has 155 changes: add a `guests` field, add 14
`people`, and fill `guests` on 140 episodes. It was proposed in one MCP call
and applied in 13 ms.

| Gateway couldn't do               | Here                                                                                                                                                                                                                                                                 | Proof                                         |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Atomic changes across collections | A schema change, 14 inserts and 115 updates applied in one transaction. A failing insert rolled back everything, including the new column.                                                                                                                           | `test.mjs` tests 3–5, `screens/01-review.png` |
| Schema changes under review       | `add_field` and `drop_field` are kinds of change like any other. The agent's role can't run `alter table`. Removing a field is flagged "deletes data" and starts unchecked.                                                                                          | Tests 1–2, `screens/03-revert.png`            |
| No direct writes, for people too  | The editor's own `update` is refused. `aod.edit` records it as a changeset with before and after values, decided by the editor.                                                                                                                                      | Test 8                                        |
| Conflict check with no gap        | Apply locks each row, then compares its revision. An edit still open in another transaction makes the apply wait, and when that edit commits the apply fails. An edit made while the review page was open blocked the whole apply, and the reloaded page flagged it. | Test 7, `screens/02-conflict.png`             |

Also covered:

- **Reverting:** a revert is a new proposal that goes through review. It
  checks against the revision the original changeset wrote, so a later hand
  edit (episode 42 in test 9) blocks it.
- **History:** every applied change records who proposed it, who it was for,
  why, and who approved it. It's one query, readable by the agent too (test
  10).
- **Tests:** `npm test` runs 10 tests against a fresh database each time.

## What it costs

- **Conflicts are coarse.** The check uses a revision number per row, so an
  edit to an episode's title blocks a proposal that only sets its guests.
  Checking per field would need the base values compared at apply time.
- **All-or-nothing makes one late edit block everything.** The reviewer
  reloads and leaves the conflicted row out. Directus-plus-gateway skipped
  conflicts and applied the rest. That's easier day to day, but it breaks
  the atomic claim.
- **Schema changes are limited.** The spike can add or remove a field from a
  fixed list of types. It can't create collections, rename fields or
  migrate data. `alter table` takes a lock that blocks reads of that table
  until the apply commits.
- **People sign in as Postgres roles.** That keeps the rules in one place,
  but a real product needs app users mapped to roles (for example with
  `set role` from a pooled connection) without giving the server rights to
  approve. That's REVIEW.md critical finding 1 again.
- **The basics aren't there.** There is no delivery API, media,
  localization or preview, which is what Directus supplied in the other
  spike.

## Reproduce

```bash
docker compose up -d
```

```bash
npm install
```

```bash
npm test
```

```bash
node db.mjs
```

```bash
node server.mjs
```

```bash
node agent-propose.mjs
```

Open the printed `review_url` and sign in as `editor` / `editor-spike`.
