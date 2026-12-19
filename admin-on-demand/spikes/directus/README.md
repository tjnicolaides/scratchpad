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

Items 1–4 could be fixed by a proposal gateway in front of Directus's REST
API (drafts as versions, one batch review screen, promotion only through the
gateway with a human session, provenance kept in the gateway). Item 5 and
atomic batch publish can't: promotion is one item per call, so a 140-item
publish is 140 separate transactions.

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

Admin UI at http://localhost:8055 (admin@example.com / admin-spike, editor@example.com / editor-spike).
