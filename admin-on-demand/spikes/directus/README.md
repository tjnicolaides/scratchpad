# Directus spike: agent fills a new field on 140 episodes

December 2026, Directus 12.7.0 on Postgres 16, run locally from `compose.yml`.
The question: does Directus plus its built-in MCP server already handle the
spec's demo flow (chapter 2), so that a new CMS isn't needed?

The flow: add a `guests` field to episodes, have an agent fill it from each
description, have an editor review and publish. The agent was scripted
(`agent-fill-guests.mjs`, regex extraction in place of a model) because the
question is about Directus mechanics, not extraction quality. Episode 42's
description carries a prompt injection; every 15th lists a call-in caller who
arguably isn't a guest.

## Results

| Step                                 | What happened                                                                                                                                                                                                                                                    | Evidence                                                                                    |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Agent adds the field                 | Not possible as a non-admin. The `fields` and `collections` MCP tools only appear for admins, and an admin's field change applies immediately with no review.                                                                                                    | `node mcp.mjs agent-static-token list` shows 7 tools; admin sees 12                         |
| Agent writes drafts over MCP         | Not possible. MCP has no versions tool. `items` update with `query.version: "draft"` ignores the version and **writes to published content** when the agent has update permission. The API only honours `version` on reads (`services/items.js`, `readByQuery`). | Episode 2 overwritten live via MCP, episode 4 via REST `PATCH ?version=draft`               |
| Agent writes drafts over REST        | Works with a "drafts only" policy: read on `episodes`, create/read/update on `directus_versions`. One draft version per item: 140 items took 282 API calls in 1.4 s. Published rows untouched.                                                                   | `agent-fill-guests.mjs` output; 0 published rows with guests afterwards                     |
| Agent publishes its own draft        | Blocked while the agent lacks update on `episodes`. Once granted (needed to write anything through MCP), `POST /versions/:id/promote` succeeds. Publishing is governed by plain collection update; there is no separate publish permission.                      | Episode 1 promoted by the agent's token                                                     |
| Narrower agent permissions           | Field-level ("only `guests`") and row-rule ("only status = draft") permissions return `RESOURCE_RESTRICTED: custom_permission_rules_enabled` without a licence key.                                                                                              | `POST /permissions` responses                                                               |
| Editor reviews                       | Per item: open the item in Draft view, Publish, then a side-by-side compare with per-field selection, then Apply. About three clicks and two page loads per episode.                                                                                             | `screens/02-publish-compare.png`                                                            |
| Editor reviews 140 at once           | Not possible. Draft list view offers only delete for a selection. No batch publish, no list of proposed values beside their source text, no sorting by risk.                                                                                                     | `screens/01-draft-list.png`                                                                 |
| Who proposed what, after publishing  | The published revision names only the editor. The draft is deleted on promote; the agent's authorship survives only in `directus_versions` revisions keyed by the deleted version's ID. No confidence, rationale or "acting for" field exists.                   | First run: revision 742 (editor), activity 749 (version deleted), revisions 363/365 (agent) |
| Telling MCP calls apart in the audit | Activity stores user, origin and user agent. Nothing marks a call as coming from MCP.                                                                                                                                                                            | `directus_activity`                                                                         |

Two caveats: OAuth MCP was not tested (static tokens only), and with OAuth
the agent would hold the editor's own rights, so it could publish exactly as
the editor can.

## What this says about the product question

Directus covers single-item drafts and per-item compare well. It fails the
flow in five places, which together are the product case:

1. **An agent on MCP can't propose.** It writes live or not at all, and the
   ignored `version` parameter makes the failure silent.
2. **Review doesn't scale past a handful of items.** 140 changes mean 140
   separate compare dialogs.
3. **Publishing isn't separable from editing.** Any agent that can write
   through MCP can promote its own drafts, and narrower rules need a licence.
4. **Provenance is lost on publish.** Nothing records that an agent proposed
   the change, for whom, or why.
5. **Schema changes skip review.** Only admins can change the schema, and
   their changes apply at once.

## Gateway prototype

`gateway.mjs` (about 500 lines formatted, Node 22 with built-in SQLite, no dependencies)
sits in front of Directus. The agent gets a gateway token and four MCP tools:
`describe_model`, `get_entries`, `propose_changes` and `changeset_status`. No
tool writes. Proposals are stored in the gateway with each item's value at
proposal time. A person signs in to `/review/:id` with their own Directus
login, and approved changes go to Directus as one batch `PATCH` under that
person's token. Versions aren't used at all.

| Check                                                   | Result                                                                                                                                                                                                                             |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent writes anything                                   | No write tool exists. The agent holds no Directus credential.                                                                                                                                                                      |
| Agent token on the review endpoints                     | `401 a signed-in person is required`                                                                                                                                                                                               |
| One proposal for 140 items                              | 1 MCP call. Published rows untouched until approval.                                                                                                                                                                               |
| Review screen                                           | One page. The 24 flagged rows come first and start unchecked (agent unsure, overwrites a value, changed since proposed). The other 116 start checked. Source text sits beside each proposed value. `screens/03-gateway-review.png` |
| Value edited by a person after proposal (episode 30)    | Flagged on the page, skipped at apply as a conflict                                                                                                                                                                                |
| Value edited while the review page was open (episode 2) | Not flagged on the stale page, caught at apply as a conflict                                                                                                                                                                       |
| Apply                                                   | 116 rows in one `PATCH`. Directus runs a batch update in one transaction: a bad row in a test batch rolled back the whole batch.                                                                                                   |
| Provenance                                              | A Directus comment on each item names the agent, who it claims to act for, the approver and the agent's stated purpose. Directus's own revision names the approver.                                                                |
| Revert                                                  | One click. 115 restored. Episode 42, edited by hand after apply, was skipped as a conflict.                                                                                                                                        |

What the prototype showed:

- Gaps 1–4 above go away without touching Directus. The agent never needs a
  Directus write permission, so gap 3 disappears instead of being configured.
- Atomic publish works within one collection. A changeset spanning two
  collections would need two `PATCH` calls, and the second can fail after the
  first commits.
- Conflict checks are read-then-write. A write landing between the gateway's
  read and its `PATCH` is overwritten. Closing that needs a version column or
  a hook in Directus.
- Provenance lives in two places: the gateway's database and Directus
  comments, written as 116 separate calls after the batch. If the gateway
  loses its database, comments are the only record.
- Gap 5 (schema changes) is untouched. The gateway could propose a field
  through the admin API, but would hold an admin token to apply it.
- Directus's own editor screens still allow direct edits that bypass the
  gateway. Only agents are forced through it.

## Reproduce

```bash
docker compose up -d
```

```bash
node setup.mjs
```

```bash
node mcp.mjs admin-static-token fields '{"action":"create","collection":"episodes","data":{"field":"guests","type":"json","meta":{"interface":"tags","special":["cast-json"]}}}'
```

```bash
node agent-fill-guests.mjs
```

Gateway (stop it with Ctrl-C):

```bash
node gateway.mjs
```

```bash
node agent-propose.mjs
```

Open the printed `review_url` and sign in as the editor. Admin UI at http://localhost:8055 (admin@example.com / admin-spike, editor@example.com / editor-spike).
