# 7. On-demand UI

[Contents](../README.md) · Previous: [Agent contract](06-agent-contract.md) ·
Next: [Consistent, fast UI generation](08-ui-determinism-and-caching.md)

The admin is not shipped; it is rendered when needed. Agents never write UI
code. They pick a **task template** and parameters; the contract layer
compiles that into a **UI spec**, a JSON document made only of components
from a fixed vocabulary; a **renderer** draws it.

The [own-storage spike](../spikes/own-storage/README.md#screens-the-agent-composes)
tests a smaller version: the agent writes a spec with one of four view
types (table, board, calendar, triage) over one collection, every edit
saves as one changeset by the person, and the person can keep a screen in
their menu to reopen it without an agent.

```
request ──agent picks──▶ task template + params
                          │  (deterministic compile, chapter 8)
                          ▼
                        UI spec (JSON) ──▶ renderer: MCP Apps host,
                                           A2UI host, or reference renderer
```

## Component vocabulary (v1)

| Component                                          | Purpose                                                                |
| -------------------------------------------------- | ---------------------------------------------------------------------- |
| `layout.stack`, `layout.columns`, `layout.section` | Arrangement                                                            |
| `entry.form`                                       | Edit one entry; fields derived from the schema                         |
| `entry.table`                                      | List entries with chosen columns, sort, filter, selection, inline edit |
| `entry.card`                                       | Read-only summary of an entry                                          |
| `changeset.review`                                 | The fixed review screen (chapter 5)                                    |
| `diff`                                             | Before and after for one entry or field                                |
| `schema.field_editor`                              | Propose or review a field definition                                   |
| `media.picker`, `media.uploader`                   | Chapter 11                                                             |
| `search.box`                                       | Search with results bound to a table                                   |
| `preview.frame`                                    | Your site's preview URL for an entry, if configured                    |
| `action.button`                                    | Calls one allowed `api.*` function                                     |
| `text`, `callout`, `stat`                          | Explanations and numbers                                               |

The vocabulary is versioned with the contract. Renderers MUST support every
component in the version they claim, and MUST render unknown components as
a visible "unsupported" placeholder, never silently drop them.

## UI spec format (sketch)

```json
{
  "spec_version": 1,
  "template": "entries.missing_field",
  "template_version": 3,
  "schema_versions": { "episode": 14 },
  "role": "editor",
  "title": "Episodes missing guests",
  "root": {
    "type": "layout.stack",
    "children": [
      {
        "type": "callout",
        "tone": "info",
        "text": "23 published episodes have no guests."
      },
      {
        "type": "entry.table",
        "content_type": "episode",
        "filter": { "field": "guests", "op": "is_empty" },
        "columns": ["title", "air_date", "guests"],
        "editable": ["guests"],
        "on_save": { "call": "propose_change", "changeset": "new" }
      }
    ]
  },
  "actions": [
    {
      "type": "action.button",
      "label": "Send for review",
      "call": "request_review"
    }
  ]
}
```

Specs contain **no data**, only bindings (content type, filters, fields).
Renderers fetch data through the same `api.*` functions, with the viewer's
identity. That means a spec can be cached and shared without leaking
content, and the data is always current.

## Where it renders

| Renderer                                        | How                                                                                                                                                                                           | When                                                       |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| MCP Apps host (Claude, ChatGPT, VS Code, Goose) | The tool result references a UI resource. The contract layer serves the reference renderer bundle plus the spec; the host shows it in a sandboxed iframe and relays clicks back as tool calls | The default for people using an agent                      |
| A2UI host (your own app)                        | The spec is translated to A2UI messages and drawn with your design system                                                                                                                     | When you want the admin inside your own product            |
| Reference renderer                              | A static web-components bundle, about 100 KB, served by the contract layer                                                                                                                    | Shared task UIs (chapter 9), and anything without an agent |

## Editing and approving

- `entry.form` and `entry.table` inline edits save through `api.edit` when
  the viewer is an editor: one click, applied at once, recorded as a
  changeset. For anyone else they save through `propose_change`.
- In v1, changesets are approved wherever the review screen is shown,
  including inside the agent host. A separate approval page for risky
  changesets (REVIEW.md finding 2) is deferred (chapter 16).

## What agents may and may not do

- MAY choose a template and fill its parameters.
- MAY propose a new template (chapter 8) when none fits; it is used once,
  then kept only if promoted.
- MUST NOT inline data, scripts, styles or URLs outside the configured
  preview origin.
- MUST NOT generate `changeset.review` specs; that screen comes only from
  `request_review`.
