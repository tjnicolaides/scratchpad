# 8. Consistent, fast UI generation

[Contents](../README.md) · Previous: [On-demand UI](07-on-demand-ui.md) ·
Next: [Shared task UIs](09-shared-task-uis.md)

"On demand" must not mean "different every time." Editors build muscle
memory, and a screen that moves around is tiring. Generating screens with a
model on every request would also be slow and expensive. This chapter
defines how the same request gives the same screen, fast.

## The principle: models choose, code lays out

The model's only job is to map a request to **a template and parameters**.
Everything after that is a pure function:

```
ui_spec = compile(template@version, params, schema_versions, role, renderer_caps)
```

`compile` is deterministic code in the contract layer. It reads field
definitions and their UI hints (chapter 3) in `position` order, applies the
role (fields the role can't edit become read-only; fields it can't see are
left out), and emits the spec. Same inputs, byte-identical output.

## Four tiers

| Tier            | What happens                                      | Model call?                                                     | Typical latency |
| --------------- | ------------------------------------------------- | --------------------------------------------------------------- | --------------- |
| 1. Cached spec  | Hash of the compile inputs found in the cache     | No                                                              | < 20 ms         |
| 2. Compile      | Template exists, cache miss (e.g. schema changed) | No                                                              | < 100 ms        |
| 3. Intent match | Request needs mapping to a template and params    | One small, cheap model call, or none if the agent already chose | < 1 s           |
| 4. New template | Nothing fits; agent drafts a template             | Yes                                                             | Seconds; rare   |

Tier 3 is usually done by the agent the person is already talking to, in
the same turn, so it adds no separate model call. A standalone intent
matcher (for shared task UIs and A2UI hosts without an agent) uses a small
model plus embedding search over template descriptions.

## Cache key

```
sha256(template_id, template_version, canonical_json(params),
       schema_version per content type used, role, scope,
       vocabulary_version, renderer_caps)
```

The key has no user ID and no data, so one cached spec serves every editor
with the same role. Schema changes bump `schema_version` and so invalidate
exactly the specs that depend on that type. The cache lives in Postgres
(`cms.ui_cache`) by default, so it needs no extra infrastructure.

## Built-in templates (v1)

| Template                | Params                                         | Screen                                              |
| ----------------------- | ---------------------------------------------- | --------------------------------------------------- |
| `entry.edit`            | `content_type`, `entry_id`                     | Form for one entry                                  |
| `entry.create`          | `content_type`                                 | Empty form                                          |
| `entries.browse`        | `content_type`, `filter?`, `sort?`, `columns?` | Table                                               |
| `entries.missing_field` | `content_type`, `field`                        | Table filtered to empty values, that field editable |
| `entries.bulk_edit`     | `content_type`, `filter`, `fields`             | Table with inline edit and select-all               |
| `changeset.review`      | `changeset_id`                                 | The fixed review screen                             |
| `schema.overview`       | `content_type?`                                | Types, fields, descriptions, usage                  |
| `schema.propose_field`  | `content_type`                                 | Field editor with similar-field warnings            |
| `media.library`         | `filter?`                                      | Media grid                                          |

## New templates and promotion

When no template fits, the agent drafts one: a parameterised spec skeleton
with a description of what it's for. It renders once, unsaved. A template
is promoted to the shared library when:

- a `schema_admin` saves it explicitly, or
- the same draft (by normalised hash) is requested N times (default 3) in
  30 days, which queues it for a `schema_admin` to approve.

Promoted templates are versioned. Editing a template creates a new version;
saved views pin a version until someone upgrades them, so a screen people
rely on never changes underneath them.

## Stability guarantees

- Same template version, params, schema versions and role: identical spec.
- Adding a field appends it to the field's group in `position` order; it
  never reorders existing fields.
- Renaming a field's label changes the text, not the layout.
- A saved view keeps its template version until upgraded deliberately.
