# 5. Changesets and review

[Contents](../README.md) · Previous: [Permissions](04-permissions.md) ·
Next: [Agent contract](06-agent-contract.md)

Every change is a proposal first. People and agents use the same path; the
only difference is who may approve.

## Changesets

```sql
create table cms.changesets (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  rationale     text,                 -- why, in plain language
  status        text not null default 'open',
  -- open | in_review | approved | partially_applied | applied | rejected | reverted
  created_by    text not null,        -- principal
  acting_for    text,
  base_schema   jsonb not null,       -- schema_version per content type at creation
  created_at    timestamptz not null default now()
);

create table cms.changes (
  id            uuid primary key default gen_random_uuid(),
  changeset_id  uuid references cms.changesets,
  kind          text not null,        -- create | update | delete | publish | schema
  entry_id      uuid,                 -- null for schema changes
  base_rev      bigint,               -- revision the change was made against
  patch         jsonb not null,       -- JSON Merge Patch, or a schema operation
  confidence    real,                 -- optional, from the agent
  note          text,                 -- per-change explanation
  decision      text,                 -- null | approved | rejected
  decided_by    text
);
```

## Lifecycle

```
open ──request_review──▶ in_review ──approve(all)──▶ applied
  │                        │  └─approve(some)──▶ partially_applied
  │                        └──reject──▶ rejected
  └─(agent keeps adding changes while open)
applied ──revert──▶ reverted (as a new changeset)
```

- Changes can be added only while the changeset is `open`.
- Review decisions are per change. Approving applies exactly the approved
  changes, in one transaction.
- Schema changes in a changeset are applied before entry changes.

## Conflicts

Each change records `base_rev`. If the entry has moved on since, applying it
MUST fail for that change with a `conflict` result. The review UI shows the
conflict with a three-way diff; the agent may be asked to rebase the change.
Changesets never overwrite newer revisions silently.

## Publishing

Publishing is a change of kind `publish` (or `schedule`, with `publish_at`).
It needs `editor` on that content type. Scheduled publishing is run by
`pg_cron` calling `cms.run_scheduled()`, or by the contract layer's scheduler
if `pg_cron` is missing.

## Undo

Every applied changeset can be reverted. `api.revert(changeset_id)` creates
a new changeset whose changes restore the previous revisions, and sends it
through review like any other. Revert never deletes history.

## The review screen is fixed

The review UI (`review.changeset`, chapter 7) is the one screen that is
never generated freely. It is a fixed template: diff per change, confidence,
note, approve or reject, and approve-all with a count. Trust depends on it
looking and behaving the same every time.
