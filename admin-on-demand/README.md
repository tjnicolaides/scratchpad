# Admin on Demand: specification

An agent-native content management system. We don't ship an admin panel. We
ship a **database layer** that enforces the rules, a **contract** that defines
how agents work with it, and a **UI vocabulary** that agents use to render the
admin screens a person needs, when they need them. Bring your own frontend.

> **Pitch:** _Admin on demand._ The admin adapts to the task in front of you,
> and there's no admin code to maintain. Nothing changes without a
> changeset: agents propose, people approve, and every change can be
> reverted, schema included.

Status: draft v0.2, December 2026. This is the spec for a first version.
Two spikes inform it:

- [Directus](spikes/directus/README.md): what a mature CMS with MCP added
  can and can't do, plus a gateway prototype in front of it.
- [Own storage](spikes/own-storage/README.md): the changeset rules in
  Postgres and the three main screens, in a browser and inside the chat
  as MCP Apps, with 19 passing tests. Agents can work through a generic
  Postgres MCP server with no server of ours, and can compose task screens
  (calendar, board, triage, table) that people keep in their menu. A demo
  shop site renders the published pages, posts and products live.

See the [adversarial review](REVIEW.md) before relying on chapters 4–7.
Findings 1 and 2 (identity and out-of-band approval) are deferred past v1
so the user experience can be tested first (chapter 16).

## Table of contents

1. [Overview and principles](spec/01-overview.md): the problem, the pitch,
   goals, non-goals, glossary
2. [Architecture](spec/02-architecture.md): the three layers and how a
   request moves through them
3. [Content model](spec/03-content-model.md): content types as data, fields,
   entries, revisions
4. [Identity, roles and permissions](spec/04-permissions.md): people, agents,
   acting on behalf of someone, row-level security
5. [Changesets and review](spec/05-changesets-and-review.md): how every
   change is proposed, reviewed, published and undone
6. [Agent contract](spec/06-agent-contract.md): the MCP tools, their
   inputs and outputs, and the rules agents must follow
7. [On-demand UI](spec/07-on-demand-ui.md): the component vocabulary, the UI
   spec format and the places it renders
8. [Consistent, fast UI generation](spec/08-ui-determinism-and-caching.md):
   the same request gives the same screen, quickly and cheaply
9. [Shared task UIs](spec/09-shared-task-uis.md): narrow screens that admins
   hand to editors who don't use an agent
10. [Search and discovery](spec/10-search.md): full-text search, embeddings,
    and finding existing fields
11. [Media](spec/11-media.md): uploads, storage and images
12. [Bulk operations](spec/12-bulk-operations.md): changes across hundreds
    of entries
13. [Bring your own frontend](spec/13-delivery.md): reading published
    content from any language
14. [Conformance suite](spec/14-conformance.md): how an implementation or
    client proves it follows the spec
15. [Prior art and positioning](spec/15-prior-art.md): what exists and how
    this differs
16. [v1 scope, milestones and open questions](spec/16-v1-and-open-questions.md)

## Conventions

- "MUST", "SHOULD" and "MAY" carry their usual
  [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) meaning.
- SQL is PostgreSQL 16+. Schema names: `cms` (private tables), `api`
  (functions that callers may use), `delivery` (read-only published views).
- JSON examples are illustrative, not normative, unless a chapter says
  otherwise.
