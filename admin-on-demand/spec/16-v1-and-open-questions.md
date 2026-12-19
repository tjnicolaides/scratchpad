# 16. v1 scope, milestones and open questions

[Contents](../README.md) · Previous: [Prior art and positioning](15-prior-art.md)

## In v1

- Database layer: content model, typed and delivery views, changesets,
  revisions, RLS roles, audit, full-text and trigram search, job outbox.
  `api.edit` for people's direct edits, per-field conflict checks, and
  `propose_revert`. No role writes content tables directly.
- The three screens that decide whether people like using it: a plain
  editing form that saves in one click; a review screen that groups
  changes and offers "apply the rest" after a conflict; and one-confirm
  undo for the person who approved the original (chapters 5 and 12).
- Contract layer: MCP server with the chapter 6 tools, template compiler,
  UI cache in Postgres.
- Built-in templates from chapter 8.
- Reference renderer covering vocabulary v1, usable inside MCP Apps hosts
  and standalone for shared task UIs.
- Shared task UIs with grants.
- Media with pre-signed uploads and an image CDN URL.
- Conformance suite parts 1–4.

## Not in v1

- `pgvector` semantic search (trigram fallback only; semantic in v1.1).
- A2UI mapping (v1.1, once A2UI over MCP settles).
- Localisation and translations.
- Anonymous task UIs.
- Multiple environments (staging and production content). Branching is a
  candidate for v2.
- Import from an existing CMS. The [Directus gateway
  prototype](../spikes/directus/gateway.mjs) suggests a way in: agents
  propose against the team's current CMS through our review screen, and
  content moves over when the team is ready. Candidate for v1.1, after it
  works in front of a second CMS (Payload).
- Schema changes beyond adding and removing fields: new content types,
  renames, data migrations.

## Milestones

| #   | Milestone          | Done when                                                                                                                          |
| --- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Database layer     | pgTAP suite passes: RLS, validation, changesets, revert, and the own-storage spike's 10 tests ported                               |
| M2  | Contract layer     | MCP tools work from Claude against a local database; contract tests pass                                                           |
| M3  | Deterministic UI   | Built-in templates compile; golden-file and cache tests pass                                                                       |
| M4  | Reference renderer | Renders every component inside Claude via MCP Apps and standalone                                                                  |
| M5  | Demo               | The "add Guests and backfill" flow runs end to end in Claude; the same content is read by three small sites in different languages |
| M6  | Shared task UIs    | An admin creates the interns' guests screen from chat; an intern uses it without an agent                                          |

## Open questions

1. **Editors without an agent.** Shared task UIs cover specific jobs. Is
   that enough, or will some teams need a general browse-and-edit screen?
   If so, it is `entries.browse` plus `entry.edit` in the reference
   renderer; decide whether to bless that as a supported "fallback admin."
2. **Template authoring.** Should templates be JSON only, or should there be
   a small typed DSL so people can write and review them in Git?
3. **Intent matching without an agent.** Which small model, and is
   embedding search over template descriptions good enough on its own?
4. **Rich text editing in a generated form.** One fixed rich-text component,
   or pluggable editors per renderer?
5. **Contract layer language.** TypeScript is the fastest route to MCP Apps.
   The conformance suite is meant to allow a second implementation (Go or
   Python) to prove portability. Is that worth doing in v1?
6. **Hosting the contract layer on Supabase.** Can it run as an edge
   function, or does the UI cache and MCP session handling need a
   container?
7. **Pricing and shape.** Open-source core, with paid hosting or paid
   governance features (audit retention, SSO, approval policies)?
8. **People and database roles.** How app users map to Postgres roles from
   a pooled connection without the contract layer gaining the right to
   approve (chapter 4, REVIEW.md finding 1).
9. **Where approval happens.** Which consequence levels may be approved
   inline in the agent host, and which need the out-of-band page (chapter
   7, REVIEW.md finding 2).
10. **Grouping for review.** How unflagged changes get grouped by pattern
    without a model at review time (goal G8). One option: the agent
    declares the rule it applied per group, and the database checks each
    row against it.
11. **Schema locks.** Adding a field takes a lock that blocks reads of that
    table until the apply commits. Is that acceptable for large tables, or
    do schema changes apply in their own short transaction ahead of the
    entry changes?
12. **Flagging text aimed at agents.** The demo's prompt injection did
    nothing, because the agent can only propose. But the review screen
    showed the row unflagged. Should a check for text addressed to an AI
    be part of the fixed flags?
13. **Does anyone feel the pain?** Find one team that has been burned by a
    partial publish or an agent's schema change before building M2.
