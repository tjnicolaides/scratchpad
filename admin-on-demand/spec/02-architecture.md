# 2. Architecture

[Contents](../README.md) · Previous: [Overview](01-overview.md) · Next:
[Content model](03-content-model.md)

## Three layers

```
 ┌──────────────────────────────────────────────────────────────┐
 │  Clients                                                      │
 │  Claude / ChatGPT / VS Code (MCP Apps)   Your frontend (A2UI) │
 │  Reference renderer (shared task UIs)    Any-language site    │
 └───────────────┬───────────────────────────────┬──────────────┘
                 │ MCP tools + UI specs           │ read published
 ┌───────────────▼──────────────┐   ┌────────────▼─────────────┐
 │  Contract layer (stateless)   │   │  Delivery                │
 │  MCP server generated from    │   │  delivery.* views via    │
 │  api.* · template engine ·    │   │  SQL, PostgREST or       │
 │  UI spec cache                │   │  pg_graphql              │
 └───────────────┬──────────────┘   └────────────┬─────────────┘
                 │ one transaction per call       │
 ┌───────────────▼───────────────────────────────▼─────────────┐
 │  Database layer (PostgreSQL): the source of truth for rules  │
 │  cms.* tables · api.* functions · row-level security ·       │
 │  revisions · changesets · audit · search · job outbox        │
 └──────────────────────────────────────────────────────────────┘
```

### Database layer

Holds all state and enforces all rules. Ships as plain SQL migrations so it
installs on managed Postgres. Required extensions: `pgcrypto`, `pg_trgm`.
Optional: `pgvector` (semantic search, chapter 10), `pg_cron` (scheduled
publishing; without it the contract layer runs a scheduler).

### Contract layer

A thin, stateless service. It MUST NOT contain business rules. Its jobs:

- expose the `api.*` functions as MCP tools (chapter 6);
- resolve the caller's identity and open a transaction with that identity
  set (chapter 4);
- compile task templates into UI specs, and cache them (chapters 7 and 8);
- serve UI resources for MCP Apps hosts and the reference renderer.

Any language may implement it. The conformance suite (chapter 14) decides
whether an implementation is correct.

### Clients

- **Agent hosts** (Claude, ChatGPT, VS Code, Goose) call MCP tools and
  render UI specs through MCP Apps.
- **Your own frontend** can render the same UI specs natively, using A2UI or
  its own component library mapped to the vocabulary.
- **The reference renderer** is a small static web-components bundle. It
  draws UI specs and powers shared task UIs (chapter 9).
- **Delivery clients** (your website, app or build step) read published
  content only.

## A request, end to end

An editor in Claude says: _"Add a Guests field to episodes and fill it in
from the descriptions."_

1. The agent calls `describe_model` and `search_fields("guests")` to check
   the field doesn't already exist.
2. It calls `propose_schema_change` to add `guests` (list of text) to
   Episode, opening changeset `cs_812`.
3. It reads the 140 episodes and calls `propose_change` with the extracted
   guests and a confidence score per entry, into the same changeset.
4. It calls `request_review(cs_812)`. The contract layer compiles the
   `review.changeset` template for this changeset, schema version and the
   editor's role, and returns a UI spec.
5. Claude renders the review screen: the new field and its description, then
   a table of extracted guests sorted by confidence, with approve or reject
   per row.
6. The editor approves 131 rows and rejects 9. The approval call runs in a
   transaction with the editor's identity. The database checks the `editor`
   role, applies the schema change, then the entry changes, writing one
   revision per entry.
7. The audit log records the agent, the editor it acted for, the prompt
   summary and the schema version, for every change.

No admin panel was shipped or opened.

## Deployment shapes

| Shape     | Database             | Contract layer             | Notes                                 |
| --------- | -------------------- | -------------------------- | ------------------------------------- |
| Minimal   | Any managed Postgres | One container              | The default                           |
| Supabase  | Supabase             | Edge function or container | PostgREST already exists for delivery |
| Local dev | Docker Postgres      | `npx` / binary             | Used by the conformance suite         |
