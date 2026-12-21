# 5. Changesets and review

[Contents](../README.md) · Previous: [Permissions](04-permissions.md) ·
Next: [Agent contract](06-agent-contract.md)

Every change is a changeset. Agents, people, schema changes and reverts all
use the same path. What differs is who may approve, and whether approval
happens in the same step as the proposal.

## Changesets

```sql
create table cms.changesets (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  rationale     text not null,        -- why, in plain language
  status        text not null default 'open',
  -- open | in_review | applied | rejected | expired
  created_by    text not null,        -- principal
  acting_for    text,
  reverts       uuid references cms.changesets,
  base_schema   jsonb not null,       -- schema_version per content type at creation
  created_at    timestamptz not null default now(),
  decided_by    text,
  decided_at    timestamptz
);

create table cms.changes (
  id            uuid primary key default gen_random_uuid(),
  changeset_id  uuid references cms.changesets,
  seq           int not null,         -- apply order
  kind          text not null,        -- create | update | delete | publish | schema
  entry_id      uuid,                 -- null for schema changes
  base_rev      bigint,               -- revision the change was made against
  base          jsonb,                -- the patched fields' values at proposal time
  patch         jsonb not null,       -- JSON Merge Patch, or a schema operation
  confidence    real,                 -- optional, from the agent; sorts, never approves
  note          text,                 -- per-change explanation
  approved      boolean,
  result        text                  -- applied | not applied | conflict
);
```

## Lifecycle

```
open ──request_review──▶ in_review ──approve(change_ids)──▶ applied
  │                        ├──reject──▶ rejected
  │                        └──(no decision in N days)──▶ expired
  └─(agent keeps adding changes while open)
applied ──propose_revert──▶ a new changeset, reviewed like any other
```

- Changes can be added only while the changeset is `open`.
- The reviewer approves a set of changes with `api.approve(changeset,
change_ids)`. That set applies in one transaction, or not at all. Changes left out are recorded as `not
applied`.
- Changes apply in `seq` order, so a schema change comes before the entry
  changes that need it. Approving entry changes without the field they
  write fails as a whole.
- Changesets that sit in review expire after a configurable time (default
  14 days), because content moves underneath them.

## Conflicts

Each change records `base_rev` and `base`. At apply, the database locks
each entry (`select … for update`), then checks it. There is no gap between
check and write: an edit still in flight in another transaction makes the
apply wait, then fail once that edit commits.

- A change conflicts when a field it patches has changed since the
  proposal. Edits to other fields of the same entry don't conflict. The
  spike compared whole-row revisions, which blocked a guests change because
  someone fixed the title. Reviewers will read that as a bug.
- If any approved change conflicts, nothing is applied. The response lists
  the conflicting changes, and the review screen re-opens with them flagged
  and unchecked and offers "N changes are in conflict. Apply the other M?"
  in one click. The guarantee stays "all of what you approved, or none."
- Changesets never overwrite newer values silently.

## Direct edits by people

`api.edit(entry, patch, reason?)` proposes a one-change changeset and
applies it in the same transaction, decided by the same person. The
caller needs `editor` on that content type. The screen that calls it is an
ordinary form: type, save, done. The changeset only shows up later, in
history. If the field changed between opening the form and saving, the
save fails as a conflict like any other.

## Publishing

Publishing is a change of kind `publish` (or `schedule`, with `publish_at`).
It needs `editor` on that content type. Scheduled publishing is run by
`pg_cron` calling `cms.run_scheduled()`, or by the contract layer's scheduler
if `pg_cron` is missing.

## Undo

`api.propose_revert(changeset_id)` creates a changeset of inverse changes:
updates restore `base`, creates become deletes, and schema additions become
removals. Each inverse change is checked against the revision the original
wrote, so a hand edit made after the original applied shows up as a
conflict and is never undone silently. Removing a field is always flagged
"deletes data" and starts unchecked.

When the person who approved the original asks for the revert, the screen
shows only the flagged changes and a single confirm. Anyone else gets the
full review. Revert never deletes history.

## The review screen is fixed

The review UI (`changeset.review`, chapter 7) is the one screen that is
never generated freely. Trust depends on it looking and behaving the same
every time. It MUST show:

- a top line naming the changeset, its size by kind and collection, the
  signed-in reviewer, and that approved changes apply together;
- who proposed it, who they say they act for, and their stated purpose,
  labelled as the agent's claim;
- schema changes first, in plain language with a preview of the field on a
  form, then created or deleted entries, then updated entries;
- per change: the source text the agent worked from, the current value, the
  proposed value, and checks;
- flagged changes first and unchecked. Checks: changed since proposed,
  overwrites a value, the agent says it's unsure, value not found in source
  text, deletes data;
- results per change after applying.

Above 50 changes it groups them (chapter 12).

Both spikes built this screen. Directus has only a per-item compare, so
140 changes meant 140 dialogs. See
[Directus](../spikes/directus/README.md) and
[own storage](../spikes/own-storage/README.md).
