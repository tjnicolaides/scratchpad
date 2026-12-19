# 15. Prior art and positioning

[Contents](../README.md) · Previous: [Conformance suite](14-conformance.md) ·
Next: [v1 scope and open questions](16-v1-and-open-questions.md)

Research done in December 2026. Most 2026 "best AI CMS" roundups are written
by vendors, so treat their rankings with care. Project details come from each
project's own README or docs. We read none of the competitors' source code,
so where a README makes a claim (for example "agents need approval to
publish"), we haven't checked how the code enforces it.

## What Admin on Demand claims as its own

Each project is compared on three claims, plus the approval question that
the [review](../REVIEW.md) found to be our weakest point:

1. **Rules enforced in the database**: permissions, validation and workflow
   live in Postgres, so every client gets the same guarantees.
2. **Agents as the main editors**: no admin panel is needed for routine
   work.
3. **A generated admin**: screens are produced on demand, consistently
   (chapter 8), including shared task UIs for people without an agent
   (chapter 9).
4. **Approval an agent can't fake**: a person's approval is checked
   separately from the agent's credential.

## Comparison

| Project                        | 1. Rules in DB                                  | 2. Agents main editors                         | 3. Generated admin                      | 4. Approval an agent can't fake                                                           | Maturity                          |
| ------------------------------ | ----------------------------------------------- | ---------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------- |
| [NavoCMS][navo]                | No: TypeScript kernel; RLS as backup            | **Yes**: "No admin panel"                      | No: fixed MCP Apps widgets              | **Closest**: approval bound to exact preview hash; human confirmation receipts (ADR 0026) | Pre-release, 169 commits, 0 stars |
| [femtocms][femto]              | Not stated (SQLite on D1)                       | **Yes**: "no admin UI"                         | No: embed widgets for published content | Stated as policy ("waits for the person's approval"); mechanism not described             | 700 commits, 0 stars              |
| [agent-cms][agentcms]          | No: app code; no database                       | **Yes**: "No admin UI"                         | No                                      | No: agent can publish; "ask the human" is advice only                                     | 10 commits, v0.1                  |
| [Innolope CMS][innolope]       | No: app code (Postgres store)                   | Partly: MCP plus full admin                    | No: full React admin                    | Not documented                                                                            | 204 commits, BSL 1.1 licence      |
| [EmDash][emdash] (Cloudflare)  | No: app code; types stored in DB as real tables | Partly: MCP, CLI, agent skills plus full admin | No: full admin and schema builder       | Not documented in README                                                                  | Stable 1.0, 14.9k stars           |
| Sanity                         | No: vendor service                              | Partly                                         | No                                      | Drafts by default; publishing is a separate tool call                                     | Mature, hosted                    |
| Contentful                     | No: vendor service                              | Partly                                         | No                                      | Agent asks first, but remote MCP can publish within user rights                           | Mature, hosted                    |
| Strapi                         | No: Node app code                               | Partly                                         | No                                      | No: agents publish within the token owner's rights                                        | Mature, open source               |
| Storyblok                      | No: vendor service                              | Partly (agents in beta)                        | No                                      | Agents: every write needs approval; hosted MCP can publish                                | Mature, hosted                    |
| PagibleAI (Laravel)            | No: app code                                    | Partly                                         | No                                      | AI changes saved as drafts; only publish-rights users publish                             | Smaller, open source              |
| Payload, Directus              | No: Node app code                               | No: MCP or API added                           | No                                      | Not documented                                                                            | Mature, open source               |
| Supabase + Makerkit / Supamode | **Partly**: RLS on content tables               | No                                             | No: fixed admin                         | No                                                                                        | Tutorial and commercial add-on    |
| **Admin on Demand**            | **Yes**                                         | **Yes**                                        | **Yes**                                 | **Planned** (review findings 1–3)                                                         | Spec only                         |

Sources for the hosted and larger products: the Aimeos [comparison of 8 AI
CMSs][aimeos] (November 2026; Aimeos sells PagibleAI) and the vendors' own
MCP posts listed below.

## Agent-native CMSs (no admin panel)

- **[NavoCMS][navo]** (Apache-2.0): the closest match. Its pitch is ours:
  _"The agent-native CMS. No admin panel. Your agent is the interface."_
  - MCP is the main interface, and agents draft and propose
    (`content.createDraft`, `content.proposeChange`).
  - People approve and publish an exact, hashed release.
  - Approval goes up in consequence levels: reversible public changes need
    an exact preview hash plus approval; external, financial, legal or
    destructive actions need dedicated workflows and are off by default.
  - Separate OAuth scopes for read, draft, approve and publish.
  - Optional MCP Apps widgets for diffs, previews and release confirmation.
  - PostgreSQL with RLS as defence in depth, behind a TypeScript kernel.
  - Content is untrusted (prompt injection is in its threat model), and
    agents can't install code or raise their own permissions.
  - Wider scope than ours: multisite, renderers (Astro first), preview and
    deployment providers, leads and analytics.
- **[femtocms][femto]** (MIT): "A CMS with no admin UI," on Cloudflare
  Workers, D1 and R2. MCP, CLI and HTTP API. Roles: contributor (drafts and
  asks for review), editor (also publishes), manager (manages people). Keys
  can be scoped per collection. Collections are defined as data.
- **[agent-cms][agentcms]** (MIT): "An agent-first headless CMS. No admin
  UI." Markdown files in Git; renders a static site. Publishing is gated by
  an automatic audit score, not by a person.

## CMSs with agents added (2026)

- **Sanity** and **Contentful**: hosted remote MCP servers
  ([Sanity](https://www.sanity.io/blog/sanity-remote-mcp-server-is-generally-available),
  [Contentful](https://www.contentful.com/blog/remote-mcp-now-generally-available/)).
- **Strapi**: MCP built into the server at `/mcp`
  ([Strapi](https://strapi.io/blog/strapi-mcp-vs-contentful-skills-vs-cosmic-mcp)).
- **Payload**: an MCP plugin that respects its access control.
- **[EmDash][emdash]** (Cloudflare, MIT): Astro-based, called "the spiritual
  successor to WordPress." Built-in MCP server, CLI and agent skills, plus a
  full admin. Content types are "defined in the database, not in code," and
  each one gets a real SQL table, which is close to chapter 3's model.
  Plugins run in sandboxed isolates with declared capabilities.
- **[Innolope CMS][innolope]**: Markdown-first, Postgres, built-in MCP with
  OAuth, plus a full React admin.
- **Adobe AEM, Optimizely, Sitefinity**: built-in agents for tagging, SEO
  and compliance.

## Logic in the database

- **Derek Sivers**, [Simplify: move code into database
  functions](https://sive.rs/pg) and [sivers/store](https://github.com/sivers/store):
  all behaviour in PL/pgSQL, called from a thin layer in any language. He
  argues for portability but demonstrates only one calling language.
- **PostgREST, PostGraphile, `pg_graphql`, Supabase**: generate an API from
  the schema. We use them for delivery; they have no CMS concepts.
- **Supabase CMS setups** (Makerkit, Supamode): RLS on content tables, with
  status checks and a fixed admin. Supabase notes that its own MCP server
  may run at a higher privilege than RLS assumes, which is the same trap as
  review finding 1.
- **[Omnigres](https://github.com/omnigres/omnigres)**: runs the whole app,
  HTTP included, inside Postgres. The opposite end of the spectrum from us.
- **Directus**, **adms**: wrap a database with an API and an admin; their
  rules live in app code.

## Generative UI

- **[MCP Apps](https://blog.modelcontextprotocol.io/posts/2026-01-26-mcp-apps/)**
  (official extension, January 2026): tools return interactive UI rendered
  in a sandboxed iframe by Claude, ChatGPT, VS Code and Goose.
- **[A2UI](https://developers.googleblog.com/en/a2ui-and-mcp-apps/)**
  (Google): agents describe UI declaratively; the host draws it with its own
  design system. A2UI over MCP was a proposal as of June 2026.
- **[Builder.io](https://www.builder.io/blog/ai-driven-evolution-cms)**:
  generative UI for the site itself, not the admin.

No CMS we found generates its admin screens on demand. Agent-native ones
use fixed widgets or none.

## What the market has settled

- **"Agents draft, people publish" is now standard.** Sanity, Contentful,
  Storyblok, PagibleAI, femtocms and NavoCMS all draft by default. It is
  not a differentiator.
- **But "people publish" is usually only as strong as the token.** In
  Strapi, Contentful's remote MCP and Storyblok's hosted MCP, an agent can
  publish within the rights of the person whose token it holds, which is
  review finding 2. In agent-cms the rule is only advice in the prompt.
  NavoCMS is the only project we found designing against this, with
  hash-bound approval and independent confirmation receipts.
- **One commentator argues the same line we do.** The [Rakete
  article][rakete] (whose author builds Birkly, a CMS) says MCP standardised
  the connection but vendors are solving the wrong problem, and lists what
  matters: the schema as the agent's contract, drafts by default, separate
  identities for automation, approvals matched to the channel, and public
  content kept apart from admin operations.

## Where this leaves Admin on Demand

"Agent-native, no admin panel" is **taken**: NavoCMS, femtocms and agent-cms
all use it, and NavoCMS is further along on approval. Lead with what no one
else does:

1. **A generated admin that stays consistent**, plus shared task UIs.
   Nobody we found does this; everyone else picks between a full admin and
   no admin. "Admin on demand" is a third option, and it is the pitch.
2. **Rules enforced by Postgres.** No competitor makes the database the
   source of truth; NavoCMS uses RLS only as a backstop. This matters to
   buyers who will put several agents, languages or tools on one content
   store. It is a technical claim, so it supports the pitch rather than
   leading it.

Take from NavoCMS:

- approval bound to a hash of exactly what was reviewed;
- consequence levels for gating;
- separate OAuth scopes for draft, approve and publish.

All three fit the approval redesign in [REVIEW.md](../REVIEW.md), findings
1–3.

Watch EmDash. It has the scale (stable 1.0, 14.9k stars, Cloudflare behind
it), already stores content types as data with real tables, and already has
MCP. If it adds generated admin screens or database-enforced agent roles,
it closes most of our gap.

It is still unclear whether buyers feel the pain. The pain to look for: a
team whose agent published something wrong or mass-edited content and
couldn't trace or undo it.

[navo]: https://github.com/Tsumibito/NavoCMS
[femto]: https://github.com/yjmtmtk/femtocms
[agentcms]: https://github.com/bencounsell/agent-cms
[innolope]: https://github.com/Innolope/innolope-cms
[emdash]: https://github.com/emdash-cms/emdash
[aimeos]: https://dev.to/aimeos/best-ai-cms-2026-8-compared-on-drafts-models-and-mcp-b3n
[rakete]: https://dev.to/rakete/cms-ai-in-2026-mcp-won-the-wire-protocol-most-platforms-still-solve-the-wrong-problem-4d17
