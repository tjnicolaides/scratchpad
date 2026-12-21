# 9. Shared task UIs

[Contents](../README.md) · Previous: [Consistent, fast UI generation](08-ui-determinism-and-caching.md)
· Next: [Search and discovery](10-search.md)

Editors either adopt an agent as their frontend, or an admin hands them a
**shared task UI**: a narrow, artifact-like screen for one specific job,
such as "fill in missing guests on this week's episodes." It needs no agent
at runtime.

## What a shared task UI is

A saved view (template, pinned version, fixed or limited params) plus a
**grant** that limits what anyone using it can do, published at a URL and
drawn by the reference renderer.

```sql
create table cms.task_uis (
  id              text primary key,            -- 'weekly-guests'
  title           text not null,
  description     text not null,
  template        text not null,
  template_version int not null,
  params          jsonb not null,              -- fixed params
  open_params     jsonb not null default '[]', -- params users may change, with allowed values
  grant_scope     jsonb not null,              -- see below
  audience        jsonb not null,              -- who may open it
  expires_at      timestamptz,
  created_by      text not null,
  created_at      timestamptz not null default now()
);
```

## The grant

```json
{
  "content_types": ["episode"],
  "filter": {
    "field": "air_date",
    "op": ">=",
    "value": "now() - interval '7 days'"
  },
  "read_fields": ["title", "air_date", "description", "guests"],
  "write_fields": ["guests"],
  "actions": ["propose_change", "request_review"],
  "may_approve": false
}
```

- Calls from a task UI run as principal `task:<id>`, acting for the signed-in
  person. Effective rights are the intersection of the grant and the
  person's role, the same rule agents follow (chapter 4).
- The grant is enforced by RLS and `api.*` checks, not by the renderer
  hiding buttons.
- `may_approve: true` is allowed only if the creator is a `schema_admin`,
  and only lets people who already hold `editor` approve.

## Creating one

From an agent session: _"Make a screen for the interns to add guests to
this week's episodes; they can't publish."_ The agent picks
`entries.missing_field`, fills params, drafts a grant, and proposes a
`task_ui` in a changeset. A `schema_admin` reviews the grant (the review
screen shows it in plain language) and approves. The result is a URL.

## Audience and sign-in

`audience` lists people, groups or roles. Sign-in goes through your
identity provider. Anonymous task UIs are out of scope for v1.

## Lifecycle

Task UIs can expire, be revoked, or be upgraded to a newer template
version. Every change made through one is audited with the task UI's ID, so
"what did the interns' screen change?" is one query.
