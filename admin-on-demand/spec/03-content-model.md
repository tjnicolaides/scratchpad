# 3. Content model

[Contents](../README.md) · Previous: [Architecture](02-architecture.md) ·
Next: [Permissions](04-permissions.md)

Content types and fields are **data**, not code. This lets agents propose
schema changes through the same review path as content changes, and lets the
UI be derived from the schema.

## Tables (sketch)

```sql
create table cms.content_types (
  id            text primary key,              -- 'episode'
  label         text not null,                 -- 'Episode'
  description   text not null,                 -- plain language, required
  schema_version int not null default 1,
  ui            jsonb not null default '{}',   -- type-level UI hints
  created_at    timestamptz not null default now()
);

create table cms.fields (
  content_type  text references cms.content_types,
  id            text,                          -- 'guests'
  data_type     text not null,                 -- see "Data types"
  label         text not null,
  description   text not null,                 -- plain language, required
  required      boolean not null default false,
  validation    jsonb not null default '{}',   -- JSON Schema fragment
  ui            jsonb not null default '{}',   -- field UI hints
  position      int not null,
  status        text not null default 'active',-- active | deprecated
  storage       text not null default 'document', -- document | column
  embedding     vector(1536),                  -- optional, for field search
  primary key (content_type, id)
);

create table cms.entries (
  id            uuid primary key default gen_random_uuid(),
  content_type  text references cms.content_types,
  slug          text,
  status        text not null default 'draft', -- draft | scheduled | published | archived
  data          jsonb not null,                -- field values
  publish_at    timestamptz,
  current_rev   bigint,
  unique (content_type, slug)
);

create table cms.revisions (
  id            bigserial primary key,
  entry_id      uuid references cms.entries,
  data          jsonb not null,
  status        text not null,
  changeset_id  uuid,                          -- what produced it
  schema_version int not null,
  created_at    timestamptz not null default now()
);
```

## Rules

- Every content type and every field MUST have a non-empty `description`.
  Descriptions are what agents read to pick the right field, and what makes
  field search work (chapter 10).
- Field values live in `entries.data` (JSONB). Validation is enforced by a
  trigger that checks `data` against the JSON Schema compiled from
  `cms.fields` for that type and schema version.
- For each content type the database generates a typed view,
  `cms.v_<type>`, with one column per field. Delivery and SQL clients use
  these views, not raw JSONB.
- Any change to `cms.content_types` or `cms.fields` increments that type's
  `schema_version`. UI caching depends on this (chapter 8).
- Fields are never dropped in place. Removing a field marks it
  `deprecated`; a later changeset may purge it.

## Data types

`text`, `rich_text`, `number`, `boolean`, `date`, `datetime`, `enum`,
`reference` (to another entry), `list<T>`, `media` (chapter 11), `json`.

`rich_text` is stored as structured JSON (a ProseMirror-style document). The
database also stores rendered HTML beside it at save time, so delivery
clients in any language don't need a rich-text renderer.

## Promoting a field to a column

A field starts with `storage = 'document'` (inside `data`). When a field is
proven (queried often, needed for joins or constraints), a schema changeset
may promote it to `storage = 'column'`: a real column on a per-type table,
backfilled from `data`. The typed view hides the difference, so readers
don't change. This is the "promotion path" from the Operational EAV idea.

## UI hints

`ui` on a field is the input to deterministic UI generation (chapter 8). It
is optional; sensible defaults come from `data_type`.

```json
{
  "widget": "tag_input",
  "help": "Names as they should appear on the site",
  "group": "Credits",
  "list_column": true,
  "width": "wide"
}
```
