# Adversarial review of spec v0.1

December 2026. Reviewers: Claude (a full read of every chapter) and three
outside passes from DeepSeek V4 Flash (security, product assumptions,
generated UI), via OpenRouter. DeepSeek V4 Pro and Qwen 3.6 Plus timed out
twice each and gave no output. Outside findings were checked against the
spec text. Those that misread it are listed at the end with the reason
they were set aside.

Severity: **Critical** breaks a core promise of the spec. **High** is a
real flaw that must be fixed before building. **Medium** is a gap or
inconsistency to fix in the spec.

## Summary

The core promise, "rules live in the database, agents can't approve,"
**does not hold as written**. Two problems break it:

1. Whatever holds the `cms_caller` database login can claim any principal.
2. Over MCP, the agent and the person share one credential, so the server
   can't tell a person's click from an agent's call.

Both have workable fixes (findings 1 and 2), but those fixes change the
architecture. Approval needs its own path that the contract layer can't
reach. Most other findings are fixable inside the current design.

## Findings

### 1. Critical: the contract layer can impersonate anyone (ch. 4)

`cms.principal` and `cms.acting_for` are set with `set_config`, and RLS
trusts them. Anyone holding the contract layer's login can run
`set_config('cms.principal', 'person:<an editor>', true)` and then call
`api.approve`. The claim in chapter 4, that "a compromised contract layer
still cannot approve on its own," is false: nothing in the database checks
that the principal came from a verified token.

**Fix:** verify identity inside the database, or route approval through a
separate path.

- Have the database verify a signed token itself. The contract layer passes
  the raw token (`set_config('cms.token', …)`), and
  `cms.principal()` checks its signature and expiry. `pgcrypto` can verify
  HMAC; asymmetric JWTs (RS256) need `pgjwt`-style code or an extension, so
  check what the managed hosts allow.
- Or split approval out: `api.approve`, `api.publish` and
  `api.apply_schema_change` may only run as a role (`cms_approver`) that
  the contract layer's login cannot assume. They are reached only through a
  separate approval endpoint, such as PostgREST with its own JWT secret.

### 2. Critical: over MCP, a person's click and an agent's call look the same (ch. 4, 7)

MCP authorization gives the MCP server one OAuth token per user session.
The agent's tool calls and the MCP Apps iframe's calls (relayed by the host)
arrive with the **same** token. The contract layer cannot tell "the editor
clicked Approve" from "the agent called the approve tool." The spec's
answer, "the agent host passes the person's click through the UI," relies
on a guarantee MCP doesn't make. A prompt-injected agent, or a host that
lets the model call UI-only tools, can approve.

**Fix:** approval MUST NOT be reachable as an MCP tool call, from the UI or
otherwise. Options, best first:

- **Step-up confirmation:** the review component asks for a passkey
  (WebAuthn) signature over the changeset ID and a hash of the approved
  change set. The database (or the approval endpoint) verifies the
  signature. An agent can't produce one.
- **Out-of-band approval:** the review screen inside the agent host is
  read-only, and its Approve button opens the approval endpoint in the
  person's own browser session.

Whichever we pick, chapter 4's "agent can never approve" becomes something
enforced, not just stated.

**Update after reading NavoCMS's ADRs** (chapter 15): NavoCMS ships the
out-of-band option, with confirmation links, a separate browser login,
append-once receipts bound to the release hash and policy version, and the
agent's token rejected. Use it for v1. Keep passkey step-up as a later,
in-host option once we confirm WebAuthn works inside MCP Apps sandboxes.

### 3. High: a generated screen can pose as the review screen (ch. 7, 8)

Chapter 7 forbids agents from generating `changeset.review` specs, but
agent-drafted templates may use `diff`, `entry.table` and `action.button`,
and `action.button` may name "one allowed `api.*` function." A
prompt-injected agent can build a lookalike screen showing harmless diffs
with a button that approves a different changeset.

**Fix:** `approve`, `publish`, `revert` and `apply_schema_change` are never
valid `action.button` targets. They exist only inside the fixed review
component, which the renderer draws with a distinct, unforgeable frame:
a host-drawn label such as "Approval: changeset cs_812, 131 changes." This
pairs with finding 2.

### 4. High: confidence is self-reported, and "approve all above X" trusts it (ch. 5, 12)

The agent sets `confidence`, and the bulk review screen offers "approve all
above confidence X." An agent that's wrong, or has been injected, can set
1.0 on everything. The agent's `rationale`, `note` and the audit's
`prompt_summary` are also its own claims, shown inside the trusted review
screen.

**Fix:**

- Rename it to `agent_confidence`, and label it as the agent's claim in the
  review screen.
- Bulk approval sorts by checks the system computes: validation passed,
  size of the change, whether a field changed type, whether the change
  touches published entries. The agent's confidence is one input, not the
  gate.
- Show diffs first and agent text second, styled as quoted claims. Rename
  `prompt_summary` to `agent_stated_purpose`.
- Changes to schema, grants and task UIs never get bulk approval.

### 5. High: field content is an injection channel (ch. 2, 6)

Agents read entry content ("extract guests from descriptions") that
outsiders may have written, for example from imports or comment fields.
Text in that content can steer the agent. The database rules limit what an
injected agent can _do_ (propose only), but not what it _proposes_. With
findings 2 to 4 unfixed, it could also get changes approved.

**Fix:** findings 2 to 4 cover the damage. Also:

- Add a short threat-model section to chapter 4 naming the injected agent
  as the attacker.
- `get_entries` marks fields whose content came from outside sources
  (`provenance: external`), so hosts can treat that text as untrusted.

### 6. High: JSON Schema validation without extensions is a project in itself (ch. 3)

Chapter 3 validates `entries.data` in a trigger "against the JSON Schema
compiled from `cms.fields`." Validating generic JSON Schema in PL/pgSQL is
slow and a lot of code. `pg_jsonschema` is a Rust extension: available on
Supabase, not on RDS or Cloud SQL. This conflicts with goal G6 (run on
managed Postgres with no custom C extensions).

**Fix:** drop generic JSON Schema in the database. Each schema change
regenerates a per-type validation function
(`cms.validate_<type>(jsonb)`) from the field rows, as plain SQL checks:
type checks, required, enum membership, length, ranges, reference
existence. Keep JSON Schema as the _export_ format for clients and agents.

### 7. High: storing HTML "rendered by the database" is unsafe as written (ch. 3)

Turning a ProseMirror document into HTML inside PL/pgSQL, with escaping and
URL sanitization, is error-prone. Stored HTML with a sanitizer bug becomes
stored cross-site scripting (XSS) for every delivery client and for the
review screen.

**Fix:**

- Rendering happens in a worker (contract layer or job), using an allowlist
  of node and mark types and a vetted sanitizer. The HTML is written back as
  a derived column tied to the revision it came from.
- Delivery serves HTML only when its revision matches the entry's current
  revision.
- The review screen renders rich text from the JSON document, never from
  stored HTML.

### 8. High: RLS can be silently skipped through views and functions (ch. 3, 4, 13)

The spec never says how views and `api.*` functions interact with RLS. In
Postgres:

- views run with their _owner's_ rights unless created with
  `security_invoker = true` (PG15+);
- `SECURITY DEFINER` functions run as their owner, and table owners skip
  RLS unless the table has `FORCE ROW LEVEL SECURITY`.

The typed views (`cms.v_<type>`) and `delivery.*` views would bypass RLS by
default.

**Fix:** add normative rules to chapter 4:

- every `cms.*` table has `ENABLE` and `FORCE ROW LEVEL SECURITY`;
- all views use `security_invoker = true`;
- `api.*` functions are `SECURITY INVOKER` unless listed. Any `SECURITY
DEFINER` function sets `search_path` and is covered by a pgTAP test.

### 9. High: partial bulk apply breaks "a changeset is a unit" (ch. 12)

Above 5,000 changes, chunks apply separately and a failure leaves earlier
chunks committed. That contradicts chapter 5. It also lets an author order
changes so the ones they care about land before a deliberately failing
chunk.

**Fix:** approval applies the whole changeset in one transaction. Postgres
handles tens of thousands of row updates in one transaction without
trouble. Keep chunking only for system-generated backfills (chapter 12),
which are idempotent and resumable.

### 10. High: the field-duplicate rule depends on something v1 doesn't ship (ch. 6, 10, 16)

Agent rule 1 has the database reject `add_field` when its embedding is
within 0.85 of an existing field. But:

- embeddings are computed asynchronously by a worker, so a new field has no
  embedding when it's proposed;
- `pgvector` is deferred to v1.1 (chapter 16).

So the database can't enforce this rule in v1.

**Fix:**

- In v1, enforce trigram similarity on label and description synchronously.
- Move the embedding check to `preview` and the review screen, as a warning
  shown to the approver rather than a database rule.
- Say this plainly in chapter 6.

### 11. Medium: the cache key's `role` doesn't describe real permissions (ch. 8)

People hold several roles, scoped per content type, plus task-UI grants.
One `role` value in the cache key can't capture that, so two people with
"editor" but different scopes could share a spec showing the wrong editable
fields. This is not a data leak, because data and actions are checked on the
server, but it breaks the consistency promise.

**Fix:** replace `role` and `scope` in the key with a hash of the _effective
permissions over the content types and fields the template uses_. It still
needs no user ID.

### 12. Medium: "fast" assumes the agent; an agent turn is seconds (ch. 8)

Tier 3 says "< 1 s, usually done by the user's own agent." An agent turn in
Claude or ChatGPT takes several seconds before any tool runs. Fixing a typo
through chat will feel slower than any traditional admin.

**Fix:**

- Saved views and the built-in templates get stable deep links that open in
  the reference renderer without an agent turn (tiers 1 and 2 only).
- Restate the latency claim in chapter 8 as two paths: with an agent turn,
  and from a link.
- Be honest in the pitch: there _is_ a small generic admin, made of
  templates. What we don't ship is a bespoke admin.

### 13. Medium: scheduled publishing and jobs have no principal (ch. 5, 10, 11)

`pg_cron` and outbox workers run with no `cms.principal`. Chapter 5 doesn't
say who `cms.run_scheduled()` acts as, or how it gets past the "person
only" check on publishing.

**Fix:** a scheduled publish carries out an approval that already happened.
`cms.run_scheduled()` runs as `service:scheduler`, which may only apply
changes already marked approved with `kind = schedule` and a `publish_at`
in the past. Each job carries the ID of the decision that authorised it.

### 14. Medium: chapter 13 relies on a "public" field flag that doesn't exist (ch. 3, 13)

Delivery views include "only fields marked public," but `cms.fields` has no
such column.

**Fix:** add `visibility text not null default 'public'` (`public` |
`internal`) to `cms.fields`, and include it in the cache key's permission
hash.

### 15. Medium: `LISTEN/NOTIFY` and a direct SQL `public` role don't fit managed hosting (ch. 13)

`LISTEN` doesn't work through transaction-mode poolers such as PgBouncer or
Neon's pooler. Opening the primary database to the internet for a `public`
SQL role is also a hard sell.

**Fix:**

- Mark `LISTEN/NOTIFY` as "direct connections only."
- Recommend PostgREST, or a read replica, for public reads.
- Keep the direct SQL route for trusted server-side readers such as site
  builds.

### 16. Medium: JSON Merge Patch can't express list edits, so lists conflict constantly (ch. 5)

JSON Merge Patch replaces whole arrays. Two changesets that each add one
guest to the same episode will always conflict. That will happen often,
because lists are where agents do bulk work.

**Fix:**

- Use JSON Patch (RFC 6902) for `list<T>` fields, with stable item IDs.
- Or let the three-way merge add and remove list items, and only call it a
  conflict when both changes alter the same item.

### 17. Medium: revert can collide with later changes (ch. 5)

"Restore the previous revisions" overwrites anything applied after the
changeset being reverted.

**Fix:** a revert is a set of inverse patches against the _current_
revision, with the usual `base_rev` conflict checks. A reverted field that
was changed again later shows up as a conflict, not a silent overwrite.

### 18. Medium: product risk the spec doesn't test (ch. 15, 16)

From the product pass, these three are worth adding to chapter 16 as
explicit tests that could prove the idea wrong:

- **Proposal quality.** Have three agent hosts submit 500 proposals against
  a 20-field schema with references and enums. If more than about 20% fail
  validation, the "agents are primary editors" loop is too noisy.
- **Review accuracy.** Give editors 50 mixed changes, some nested and some
  rich text. Measure how often they approve a wrong change on the fixed
  review screen.
- **Speed for editors without an agent.** Time a realistic edit through
  shared task UIs against Directus or Payload. More than 3x slower means
  the fallback story needs a general editing screen.

## Outside findings set aside

| Finding                                                       | Why set aside                                                                                                                             |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| "Cache key without user ID lets a viewer get an admin's spec" | Specs hold no data, and every action is checked on the server. The real problem is the narrower one in finding 11.                        |
| "Templates auto-promote after 3 requests and can be poisoned" | Chapter 8 already requires a `schema_admin` to approve promotion. The real risk is the lookalike screen in finding 3.                     |
| "Postgres as UI cache becomes a write bottleneck"             | The number of distinct keys is small (templates × schema versions × permission sets). Revisit if measured.                                |
| "Pass principal as function parameters, not session settings" | Parameters set by the contract layer have the same trust problem. Finding 1's token verification fixes the cause.                         |
| "Never store rendered HTML"                                   | Storing HTML is what makes delivery work in any language. Finding 7 keeps it, made safe.                                                  |
| "Fixed vocabulary can't be extended"                          | True, and deliberate for v1. Add component plugins as an open question for v2.                                                            |
| "Byte-identical output contradicts renderer capabilities"     | Renderer capabilities are already a compile input in the key, so specs are identical per capability set. Worth one sentence in chapter 8. |

## Recommended order

1. Findings 1–3: redesign approval as its own path (verified identity,
   step-up or out-of-band approval, no approve action outside the fixed
   review component). This changes chapters 2, 4, 5, 6 and 7.
2. Findings 4, 5, 8, 9: trust labels, an injection threat model, RLS rules,
   atomic apply.
3. Findings 6, 7, 10: replace in-database JSON Schema and HTML rendering;
   align the duplicate-field rule with v1.
4. Findings 11–18: tidy-ups and product tests.
