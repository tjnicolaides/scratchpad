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

| Project                        | 1. Rules in DB                                            | 2. Agents main editors                          | 3. Generated admin                      | 4. Approval an agent can't fake                                                                                         | Maturity                          |
| ------------------------------ | --------------------------------------------------------- | ----------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| [NavoCMS][navo]                | Partly: TypeScript kernel and required RLS, both enforced | **Yes**: "No admin panel"                       | No: fixed MCP Apps widgets              | **Yes**: approval in a separate browser login the agent's token can't reach, bound to the release hash (ADRs 0026–0027) | Pre-release, 169 commits, 0 stars |
| [femtocms][femto]              | Not stated (SQLite on D1)                                 | **Yes**: "no admin UI"                          | No: embed widgets for published content | Stated as policy ("waits for the person's approval"); mechanism not described                                           | 700 commits, 0 stars              |
| [agent-cms][agentcms]          | No: app code; no database                                 | **Yes**: "No admin UI"                          | No                                      | No: agent can publish; "ask the human" is advice only                                                                   | 10 commits, v0.1                  |
| [Innolope CMS][innolope]       | No: app code (Postgres store)                             | Partly: MCP plus full admin                     | No: full React admin                    | Not documented                                                                                                          | 204 commits, BSL 1.1 licence      |
| [EmDash][emdash] (Cloudflare)  | No: app code; types stored in DB as real tables           | Partly: MCP, CLI, agent skills plus full admin  | No: full admin and schema builder       | Not documented in README                                                                                                | Stable 1.0, 14.9k stars           |
| Sanity                         | No: vendor service                                        | Partly                                          | No                                      | Drafts by default; publishing is a separate tool call                                                                   | Mature, hosted                    |
| Contentful                     | No: vendor service                                        | Partly                                          | No                                      | Agent asks first, but remote MCP can publish within user rights                                                         | Mature, hosted                    |
| Strapi                         | No: Node app code                                         | Partly                                          | No                                      | No: agents publish within the token owner's rights                                                                      | Mature, open source               |
| Storyblok                      | No: vendor service                                        | Partly (agents in beta)                         | No                                      | Agents: every write needs approval; hosted MCP can publish                                                              | Mature, hosted                    |
| PagibleAI (Laravel)            | No: app code                                              | Partly                                          | No                                      | AI changes saved as drafts; only publish-rights users publish                                                           | Smaller, open source              |
| Payload                        | No: Node app code                                         | No: MCP plugin added                            | No                                      | Not documented                                                                                                          | Mature, open source               |
| Directus (tested, 12.7)        | No: Node app code                                         | Partly: built-in MCP, but it can't write drafts | No                                      | No: publishing a draft needs only update permission, so an agent that can write can publish                             | Mature, open source               |
| Supabase + Makerkit / Supamode | **Partly**: RLS on content tables                         | No                                              | No: fixed admin                         | No                                                                                                                      | Tutorial and commercial add-on    |
| **Admin on Demand**            | **Yes**                                                   | **Yes**                                         | **Yes**                                 | **Partly**: agents have no approve right; out-of-band approval planned (findings 1–3)                                   | Spec and two spikes               |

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
  - PostgreSQL with RLS required alongside the TypeScript kernel's checks
    (see the deep dive below).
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

### NavoCMS deep dive (ADRs and specs, read December 2026)

Read from its docs: 31 architecture decision records (ADRs), the threat
model and the MCP-editing and consequence-policy specs. We didn't read its
code. The ADRs report live tests of the approval flow (Sprint 8.2), but
these are its own claims.

**How a person approves (ADRs 0026–0028).** This is a worked answer to our
review's finding 2:

1. The agent calls `preview_prepare` and gets two links: a preview URL and
   a confirmation URL. Each holds 256 random bits, and the server stores
   only a hash of the confirmation link.
2. The agent gives the confirmation link to the person. The link "grants
   nothing on its own."
3. The person opens it in their own browser. To record a decision they need
   a browser session from a fresh, interactive OpenID Connect login (PKCE,
   a separate client, ID-token checks). Non-human identities are rejected.
4. The page shows the release and a single CSRF-protected Publish button
   (one-action approval, ADR 0027).
5. The server writes an append-once **confirmation receipt** row with:
   tenant, site, release, release hash, output manifest digest, policy
   version, who decided, when, and an expiry.
6. The agent's MCP bearer token is rejected on these endpoints and can't be
   exchanged for a browser session: _"A bearer proves nothing about a
   separate browser session."_ The agent can read the outcome
   (`release_confirm_status`) but not record it.
7. `release_approve` then requires a current, unrevoked, unexpired receipt
   matching the release hash, output digest and policy version. A change to
   the policy version between confirmation and publishing voids the
   decision.

Limits they state or leave open:

- The receipt is a database row written by the server, not a cryptographic
  signature. The ADR says it "does not biometrically prove a physical
  click." No passkeys.
- A remembered browser login lasts up to 360 days (ADR 0028), which makes
  step 3 a cookie check rather than a fresh login most of the time. It
  never approves anything automatically.
- Publishing pipelines without a staging runtime "keep the previous
  behavior," which suggests the receipt isn't required there.
- Approval happens outside the chat. The MCP Apps widgets only show the
  release and hand off to the browser.

**What gets hashed (ADR 0006).** A release is a canonical manifest of exact
content, design, delivery, governance, plugin and artifact hashes. The
release hash covers that manifest, the output manifest digest covers the
built files (SHA-256 per file), and publishing re-checks the digest against
the receipt before calling the hosting provider. Patches must target the
current head revision. The release, not an individual change, is the unit
of approval.

**Consequence levels.**

| Level                            | Covers                                            | Gate                                                                   |
| -------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------- |
| G0 read-only                     | Reading content and public state                  | Authenticated scope, quotas, redaction                                 |
| G1 internal, reversible          | Drafts, proposals, previews, media transforms     | Allowlist, idempotency key                                             |
| G2 public, reversible            | Publishing content, reversible redirects          | Exact preview hash plus publisher approval; a verified rollback target |
| G3 external commitment           | Sending email, CRM enrolment, granting access     | Fresh evidence, named policy and approval                              |
| G4 financial, legal, destructive | Charges, refunds, deletion, permanent URL changes | Dedicated workflow; off by default                                     |

Each effect declares a minimum level, a site can raise it, and plugins can't
lower it at runtime. One inconsistency: the MCP spec labels
`release_approve` and `release_publish` as G1, while the policy puts
publishing at G2.

**Where rules live (ADRs 0005, 0008).** Both layers are required: the ADRs
reject "application filters without RLS" and "RLS without application
authorization." Every site-owned table forces RLS, runtime roles can't
bypass it, and a separate short-lived role runs migrations. Postgres also
enforces hard invariants: the current-head check under an advisory lock,
one build per release, and append-once receipts. Tenant and principal are
set "only inside a database transaction"; the exact mechanism isn't named.
The threat model still lists "prototype database roles and RLS across
migrations, backup, restore, and background workers" as open work.

**Generated UI.** None. MCP Apps resources are fixed, versioned `ui://`
review views (Markdown, diff, drafts, preview hand-off). They get only the
result chosen for display and no token, database, network or device access.
ADR 0010 explicitly rejects a widget-first editor.

**Prompt injection.** No dedicated ADR. The threat model says to treat
content as untrusted data and includes an abuse test where content tells
the agent to bypass publishing policy. The structural defence is that
approval needs a browser session the agent can't reach.

**What this means for us:**

- **Finding 2's out-of-band option works in practice.** For v1, approval
  should leave the agent host: the review screen in Claude is read-only and
  hands off to a confirmation page with its own login. Passkey step-up can
  come later as the in-host option, if MCP Apps sandboxes allow WebAuthn.
- **Bind the policy version into approval,** not just the content hash. A
  change to roles or rules between review and apply should void the
  decision.
- **Our per-change review is something NavoCMS doesn't do.** Its unit is a
  whole release. Our changesets with per-change decisions and bulk review
  (chapters 5 and 12) are a real difference for agent-scale edits.
- **Copy the guards they already have:** forced RLS, non-bypass runtime
  roles, a separate migration owner and append-once decision rows (our
  review's finding 8).
- **Rules in the database is less of a gap than chapter 15 first said.**
  NavoCMS requires RLS too. The difference is that our rules (workflow,
  validation, publishing gates) live _only_ in Postgres, so any client in
  any language gets them. NavoCMS still needs its TypeScript kernel.

## CMSs with agents added (2026)

- **Sanity** and **Contentful**: hosted remote MCP servers
  ([Sanity](https://www.sanity.io/blog/sanity-remote-mcp-server-is-generally-available),
  [Contentful](https://www.contentful.com/blog/remote-mcp-now-generally-available/)).
- **Strapi**: MCP built into the server at `/mcp`
  ([Strapi](https://strapi.io/blog/strapi-mcp-vs-contentful-skills-vs-cosmic-mcp)).
- **Payload**: an MCP plugin that respects its access control.
- **Directus**: built-in MCP since 11.12, global drafts since 11.16. We ran
  the guests flow on 12.7.0 ([spike](../spikes/directus/README.md)). Gaps
  found:
  - MCP has no tool for drafts. A `version: "draft"` on an MCP or REST
    update is ignored, and the write goes live.
  - Publishing a draft needs only update permission on the collection.
    Rules limited to one field, or to draft rows, need a licence key.
  - Review is one item at a time, so 140 changes meant 140 compare
    dialogs.
  - Once published, nothing records that an agent proposed the change, or
    for whom.
  - Schema changes apply at once, with no review.

  A gateway in front of Directus fixed the first four
  ([prototype](../spikes/directus/gateway.mjs)). It couldn't apply changes
  across collections atomically, review schema changes, or stop people
  editing directly in Directus.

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
2. **Nothing changes without a changeset.** Agents, people's quick fixes,
   schema changes and reverts all go through one reviewable, revertible
   path, applied atomically. No competitor we tested or read about covers
   schema changes and people's own edits. The Directus spike shows a CMS
   with MCP added can't reach this claim even with a gateway in front of
   it.
3. **Rules enforced by Postgres.** No competitor makes the database the
   _only_ source of truth: NavoCMS requires RLS but also needs its
   TypeScript kernel for workflow and validation. This matters to
   buyers who will put several agents, languages or tools on one content
   store. It is a technical claim, so it supports the pitch rather than
   leading it.

Take from NavoCMS:

- approval in a separate, logged-in browser page that the agent's token
  can't reach, recorded as an append-once receipt;
- approval bound to a hash of exactly what was reviewed, plus the policy
  version;
- consequence levels for gating;
- separate OAuth scopes for draft, approve and publish.

All four fit the approval redesign in [REVIEW.md](../REVIEW.md), findings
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
