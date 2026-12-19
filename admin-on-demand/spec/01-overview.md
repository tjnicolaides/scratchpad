# 1. Overview and principles

[Contents](../README.md) · Next: [Architecture](02-architecture.md)

## The problem

Every content management system ships two products: a place to store
structured content, and an admin application for editing it. The admin is
most of the code, most of the maintenance and most of the lock-in. It is also
built for a fixed set of tasks that a vendor guessed in advance.

In 2026 most CMSs added AI by bolting an MCP server and some agent features
onto that admin. Their permissions and validation still live in application
code that was written for a person clicking through forms. An agent that goes
through a different door, such as a raw API or a plugin, may skip those rules.

## The idea

1. **Rules live in the database.** Validation, permissions, workflow and
   audit are enforced by PostgreSQL itself, so no caller can go around them:
   not a person, not an agent, not a frontend written in another language.
2. **Agents are the primary editors.** People talk to an agent. The agent
   proposes changes. People review and approve.
3. **Nothing changes without a changeset.** Agent proposals, a person's
   quick fix, schema changes and reverts all go through the same changeset
   path. A person's own edit is approved by that person in the same step,
   so it feels like ordinary editing.
4. **The admin is generated on demand.** When a person needs a screen (a
   form, a table, a diff to approve), the agent renders it from a fixed
   vocabulary of components. The same request gives the same screen.
5. **Bring your own frontend.** Published content is readable by any
   language over SQL, REST or GraphQL. Nothing about delivery assumes a
   particular framework.

## Pitch

**Admin on demand.** The admin adapts to the task in front of you, and there
is no admin code to maintain.

Supporting line: _the CMS where nothing changes without a changeset._
Agents propose, people approve, and every change can be reverted, schema
included. The [own-storage spike](../spikes/own-storage/README.md) shows
this working, and the [Directus spike](../spikes/directus/README.md) shows
why a CMS with MCP added can't make the same claim.

## Goals

- G1. Every write by an agent is a proposal that a person with the right
  role can review, approve, reject or undo.
- G2. The rules are enforced in one place, the database, and are identical
  for every client.
- G3. Generated UI is consistent: for a given task, schema version and role,
  the screen is the same every time.
- G4. Generated UI is fast and cheap: most screens are served from cache
  without calling a model.
- G5. Editors who don't use an agent can still do specific jobs through
  shared task UIs (chapter 9).
- G6. Runs on managed Postgres (Neon, RDS, Supabase, Cloud SQL) with no
  custom C extensions.
- G7. No principal, person or agent, can write content or schema except
  through a changeset. A person's quick edit takes no more clicks than in a
  conventional admin.
- G8. Every generated screen, including review, works without calling a
  model. The product never pays for model calls.

## Non-goals for v1

- A general-purpose admin application. The reference renderer is a fallback,
  not a product.
- Page building or visual site design. This is a content store, not a site
  builder.
- Generating arbitrary UI code. Agents compose components; they don't write
  HTML or JavaScript.
- Hosting the public website.
- Multi-database support. PostgreSQL only.

## Glossary

| Term           | Meaning                                                                                                  |
| -------------- | -------------------------------------------------------------------------------------------------------- |
| Content type   | A kind of content, such as Episode or Article, defined as data in `cms.content_types`                    |
| Field          | One attribute of a content type, with a data type, validation, a plain-language description and UI hints |
| Entry          | One piece of content of a given type                                                                     |
| Revision       | An immutable snapshot of an entry after a change was applied                                             |
| Changeset      | A bundle of proposed changes (to entries or to the schema) that is reviewed and applied as a unit        |
| Principal      | Anyone who calls the system: a person, an agent, or a shared task UI                                     |
| Acting for     | An agent working on behalf of a person; its rights are the intersection of both                          |
| UI spec        | A declarative JSON description of a screen, built from the component vocabulary                          |
| Task template  | A reusable, parameterised recipe that produces a UI spec for a kind of task                              |
| Saved view     | A task template with fixed parameters, kept for reuse                                                    |
| Shared task UI | A saved view an admin hands to editors, with a narrow permission grant                                   |
| Renderer       | Anything that draws a UI spec: an MCP Apps host, an A2UI host, or the reference renderer                 |
