# 13. Bring your own frontend

[Contents](../README.md) · Previous: [Bulk operations](12-bulk-operations.md)
· Next: [Conformance suite](14-conformance.md)

Publishing content to the world is not this system's job; making it easy to
read from anything is.

## The delivery schema

For each content type, the database maintains `delivery.<type>`: a view
over the typed view (chapter 3) with only published entries, only fields
marked public, rich text as both JSON and HTML, and media resolved to CDN
URLs. The `public` role can read `delivery.*` and nothing else.

## Ways to read

| Method          | How                                                                                   | Good for                                    |
| --------------- | ------------------------------------------------------------------------------------- | ------------------------------------------- |
| SQL             | Connect with a read-only role and `select * from delivery.episode`                    | Rails, Django, Go, PHP and site builds      |
| REST            | PostgREST pointed at the `delivery` schema                                            | Static sites, mobile apps                   |
| GraphQL         | `pg_graphql` on the `delivery` schema                                                 | Frontends that prefer GraphQL               |
| Webhooks        | `cms.jobs` outbox emits `entry.published`, `entry.unpublished` with entry ID and type | Rebuilds and cache purges                   |
| `LISTEN/NOTIFY` | Channel `cms_published`                                                               | Long-running servers that want live updates |

None of these need this project's code. Delivery is plain Postgres.

## Preview

Drafts are not in `delivery.*`. For previews, `api.preview_token(entry_id)`
issues a short-lived signed token; your site exchanges it through
`api.get_preview(token)` to read the draft. The `preview.frame` component
(chapter 7) loads your site's preview URL with that token.

## Generated clients

The contract layer can emit types for each content type (TypeScript, Python,
Go) from the schema. These are conveniences, not requirements; the views
are the contract.

## Portability test

The project's own demo reads the same published content from three tiny
sites in different languages, and the conformance suite (chapter 14) checks
they produce identical output.
