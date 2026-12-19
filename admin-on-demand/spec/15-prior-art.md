# 15. Prior art and positioning

[Contents](../README.md) · Previous: [Conformance suite](14-conformance.md) ·
Next: [v1 scope and open questions](16-v1-and-open-questions.md)

Research done in December 2026. Most 2026 "best AI CMS" roundups are vendor
blogs, so treat their rankings with care. Facts about MCP servers come from
the vendors' own posts.

## Logic in the database

- **Derek Sivers**, [Simplify: move code into database
  functions](https://sive.rs/pg) and [sivers/store](https://github.com/sivers/store):
  all behaviour in PL/pgSQL, a thin caller in any language. Argues
  portability but demonstrates one caller.
- **PostgREST, PostGraphile, `pg_graphql`, Supabase**: generate an API from
  the schema. We use them for delivery; they have no CMS concepts.
- **[Omnigres](https://github.com/omnigres/omnigres)**: runs the whole app,
  HTTP included, inside Postgres. The opposite end of the spectrum from us.

## Database-first CMSs

- **Directus**: wraps any SQL database with REST, GraphQL and an admin UI.
  Its logic and API live in a Node server; it ships a full admin.
- **adms**: a PostgREST-like API plus an admin in one binary. Early; a
  generic data admin with no drafts or review.

## CMSs with agents added (2026)

- **Sanity** and **Contentful**: hosted remote MCP servers
  ([Sanity](https://www.sanity.io/blog/sanity-remote-mcp-server-is-generally-available),
  [Contentful](https://www.contentful.com/blog/remote-mcp-now-generally-available/)).
- **Strapi**: MCP built into the server at `/mcp`
  ([Strapi](https://strapi.io/blog/strapi-mcp-vs-contentful-skills-vs-cosmic-mcp)).
- **Payload**: community MCP servers only.
- **Adobe AEM, Optimizely, Sitefinity**: built-in agents for tagging, SEO
  and compliance.
- **Cloudflare [EmDash](https://joost.blog/emdash-cms/)**: a new CMS that
  assumes agents build the site.

## Agent-native CMSs

- **[NavoCMS](https://github.com/Tsumibito/NavoCMS)** (Apache-2.0,
  pre-release, December 2026): the closest match found. Its pitch is ours:
  _"The agent-native CMS. No admin panel. Your agent is the interface."_
  What it shares with this spec:
  - MCP is the main interface, and agents draft and propose changes
    (`content.createDraft`, `content.proposeChange`).
  - People approve and publish. Approval is bound to the exact previewed
    artifact by hash, and its ADRs cover independent human confirmation
    receipts (ADR 0026) and one-action approval (ADR 0027).
  - Optional MCP Apps widgets for diffs, previews and release confirmation.
  - PostgreSQL with RLS, content types declared rather than coded, content
    treated as untrusted (prompt injection), and agents barred from
    installing code or raising their own permissions.

  Where it differs:
  - Rules live in a TypeScript kernel; RLS is defence in depth, not the
    source of truth.
  - Fixed widgets only, and "UI-optional": nothing is generated on demand,
    and there are no shared task UIs.
  - Wider scope: multisite, renderers (Astro first), preview and deployment
    providers, leads and analytics. It is closer to a site platform.
  - Canonical prose is Markdown with typed directives.
  - Approval has consequence levels: reversible public changes are gated by
    an exact preview hash and approval; external, financial, legal or
    destructive actions need dedicated workflows.

  Maturity when checked: 169 commits, no releases, no stars, schemas
  marked `v0alpha1`. We have not read its source to see how much of the
  PRD's tool list is built.

## Generative UI

- **[MCP Apps](https://blog.modelcontextprotocol.io/posts/2026-01-26-mcp-apps/)**
  (official extension, January 2026): tools return interactive UI rendered
  in a sandboxed iframe by Claude, ChatGPT, VS Code and Goose.
- **[A2UI](https://developers.googleblog.com/en/a2ui-and-mcp-apps/)**
  (Google): agents describe UI declaratively; the host draws it with its own
  design system. A2UI over MCP was a proposal as of June 2026.
- **[Builder.io](https://www.builder.io/blog/ai-driven-evolution-cms)**:
  generative UI for the site itself, not the admin.
- **[mktcode/cma](https://github.com/mktcode/cma)**, **Cosmic**: agents edit
  code or content files instead of using an admin.

## Where this fits

|                     | Rules enforced in | Admin                  | Agent access              | Frontend    |
| ------------------- | ----------------- | ---------------------- | ------------------------- | ----------- |
| Payload, Strapi     | App code (Node)   | Shipped                | MCP added                 | Any         |
| Sanity, Contentful  | Vendor service    | Shipped                | Hosted MCP                | Any         |
| Directus            | App code (Node)   | Shipped                | API                       | Any         |
| NavoCMS             | App code (TS)     | None; fixed widgets    | The primary interface     | Astro first |
| **Admin on Demand** | **Postgres**      | **Generated per task** | **The primary interface** | **Any**     |

"Agents as the primary editors, with no admin panel" is not unique:
NavoCMS has the same pitch and is further along on approval. What this spec
still adds is:

1. **Rules enforced by Postgres**, so any language or agent can sit on top
   and get the same guarantees.
2. **A generated admin that stays consistent** (chapter 8), plus shared task
   UIs (chapter 9) for editors without an agent.

The position should lead with those two, not with "agent-native."

Worth borrowing from NavoCMS: approval bound to a hash of exactly what was
reviewed, and consequence levels for gating. Both fit the approval redesign
in [REVIEW.md](../REVIEW.md), findings 1–3.

It is still unclear whether buyers feel the pain. The pain to look for: a
team whose agent published something wrong or mass-edited content and
couldn't trace or undo it.
