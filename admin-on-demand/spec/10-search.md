# 10. Search and discovery

[Contents](../README.md) · Previous: [Shared task UIs](09-shared-task-uis.md)
· Next: [Media](11-media.md)

Agents need to find two things: **content** ("episodes about Philly bands")
and **structure** ("is there already a field for guests?"). Both are
searched inside Postgres.

## Content search

- Full-text: a generated `tsvector` per entry from fields whose UI hints
  mark them `searchable` (default: text and rich_text), weighted by
  `position`. GIN index. Snippets with `ts_headline`.
- Semantic (optional, needs `pgvector`): one embedding per entry, computed
  from searchable fields. Embeddings are computed outside the database by a
  worker reading the job outbox (`cms.jobs`), then written back. The
  embedding model and dimension are configuration.
- `api.search(query, filters, mode)` with `mode` = `text`, `semantic` or
  `hybrid` (reciprocal rank fusion of both).
- Results respect RLS: a caller only finds what it may read.

## Field search

- Each field has an embedding of `label + description`.
- `api.search_fields(query)` returns fields across types, with similarity.
- The `add_field` schema operation checks similarity against existing
  fields of the same type and fails with `similar_field_exists` above a
  threshold (default 0.85), unless overridden with a reason (chapter 6).
- Without `pgvector`, field search falls back to trigram similarity
  (`pg_trgm`) on label and description.

## Template search

`api.list_templates(intent)` searches template and saved-view descriptions
the same way, so agents and the intent matcher (chapter 8) find existing
screens before drafting new ones.

## Reindexing

Changes to a searchable field enqueue a reindex job for that entry. Schema
changes that alter searchable fields enqueue a reindex of the type.
