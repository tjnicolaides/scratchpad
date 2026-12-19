# 4. Identity, roles and permissions

[Contents](../README.md) · Previous: [Content model](03-content-model.md) ·
Next: [Changesets and review](05-changesets-and-review.md)

All permissions are enforced by PostgreSQL row-level security (RLS) and by
checks inside `api.*` functions. The contract layer only sets identity; it
never decides what is allowed.

## Principals

| Kind    | Example                | Notes                                                                |
| ------- | ---------------------- | -------------------------------------------------------------------- |
| Person  | `person:tj`            | Authenticated by your identity provider (OIDC)                       |
| Agent   | `agent:claude:ses_123` | An agent session; always acts for a person, or for a service account |
| Task UI | `task:weekly-guests`   | A shared task UI (chapter 9) with a narrow grant                     |
| Service | `service:build`        | Non-interactive readers and writers, such as a site build            |

## Roles

| Role           | Can                                                                               |
| -------------- | --------------------------------------------------------------------------------- |
| `public`       | Read published content through `delivery.*`                                       |
| `contributor`  | Propose changes; review nothing                                                   |
| `editor`       | Propose, review, approve and publish content changes                              |
| `schema_admin` | Everything an editor can, plus approve schema changes and create shared task UIs  |
| `agent`        | Read drafts and published content; propose changes. **Never approve or publish.** |

Roles can be scoped to content types, for example `editor` on `episode` only.

## Acting for someone

An agent always acts for a principal. Its effective rights are the
**intersection** of the `agent` role and the rights of the person it acts
for. In practice:

- An agent acting for an editor can propose changes to anything the editor
  can edit, but cannot approve them.
- An agent acting for a contributor scoped to `episode` can only propose
  changes to episodes.
- An agent can never do what the person cannot.

## How identity reaches the database

Each contract-layer call runs in one transaction:

```sql
begin;
set local role cms_caller;   -- the only role the contract layer may assume
select set_config('cms.principal', 'agent:claude:ses_123', true);
select set_config('cms.acting_for', 'person:tj', true);
select set_config('cms.request', '{"tool":"propose_change","prompt_summary":"..."}', true);
select api.propose_change(...);
commit;
```

RLS policies and `api.*` functions read these settings through helper
functions (`cms.principal()`, `cms.acting_for()`, `cms.has_role(role,
content_type)`). The contract layer's own database login can do nothing
except assume `cms_caller`, so a compromised contract layer still cannot
approve on its own: approval requires a principal holding `editor`, set
from a verified token.

## Rules

- No role, including `editor` and `schema_admin`, has `insert`, `update`,
  `delete` or `alter` on content tables. Only the owner of the `api.*`
  functions writes. A person's direct edit goes through `api.edit`, which
  records a changeset and applies it in the same call (chapter 5).
- Approving is a separate right from proposing. The agent role holds no
  write right at all, so there's nothing to misconfigure. This is the gap
  the [Directus spike](../spikes/directus/README.md) found there: an agent
  that could write through MCP could also publish its own drafts.
- `api.approve`, `api.edit` and `api.publish` MUST fail unless
  `cms.principal()` is a person (or a task UI with that grant) holding the
  required role. A changeset with schema changes also needs
  `schema_admin`. An agent principal is rejected even if it acts for an
  editor.
- Approval tokens are bound to the person's session, not the agent's. An
  agent host passes the person's click through the UI (an MCP Apps
  callback), not a credential the agent holds.
- Every function call writes an audit row: principal, acting-for, tool,
  arguments hash, prompt summary, schema version, timestamp.

## Open: mapping people to database roles

The spike signs people in as Postgres roles, which keeps every rule in the
database but doesn't scale to real users. A product needs app users mapped
to roles from a pooled connection, without giving the contract layer the
right to approve on its own. This is [REVIEW.md](../REVIEW.md) finding 1,
and it is still open.
