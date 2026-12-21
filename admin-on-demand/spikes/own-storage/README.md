# Own-storage spike: the guests flow with changesets in Postgres

December 2026, Postgres 16. This runs the same flow as the
[Directus spike](../directus/README.md), but on storage we control, to test
the full-CMS pitch: "nothing changes without a changeset, schema included."
The question is whether the four things the Directus gateway couldn't do
become possible, what they cost, and how the screens feel.

The rules are Postgres functions in `schema.sql`. `server.mjs` exposes them
as MCP tools for the agent and three screens for people, which
`screens.mjs` renders with no model involved. The screens work in a
browser and inside the chat. The server has no write
privilege of its own, and connects to Postgres as whoever is acting.

| Role                  | Can do                                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| `agent`               | Read content, propose changesets, propose reverts                                                         |
| `editor` (a reviewer) | Everything above, plus apply or reject changesets and make direct edits, which are recorded as changesets |
| `site`                | Read content, for the public site                                                                         |
| Anyone                | No `insert`, `update`, `delete` or `alter` on content tables. Only the functions' owner writes.           |

## Results

The agent's changeset has 155 changes: add a `guests` field, add 14
`people`, and fill `guests` on 140 episodes. It was proposed in one MCP call
and applied in 13 ms.

| Gateway couldn't do               | Here                                                                                                                                                                                                                            | Proof                                |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Atomic changes across collections | A schema change, 14 inserts and 116 updates applied in one transaction. A failing insert rolled back everything, including the new column.                                                                                      | `test.mjs`, `screens/01-review.png`  |
| Schema changes under review       | `add_field` and `drop_field` are kinds of change like any other. The agent's role can't run `alter table`.                                                                                                                      | Tests 1–2                            |
| No direct writes, for people too  | The editor's own `update` is refused. The editing form saves through `aod.edit`, which records a changeset decided by the editor.                                                                                               | `screens/04-edit-saved.png`          |
| Conflict check with no gap        | Apply locks each row, then compares the fields being changed with the values the proposer saw. An edit still open in another transaction makes the apply wait, then fail. Edits to other fields of the same row don't conflict. | Tests 6–9, `screens/02-conflict.png` |

## The three screens

| Screen            | What happens                                                                                                                                                                                                                                                                                                                                        | Screenshot                     |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Review            | Schema changes come first, in plain words with a preview of the new field. Next come the 24 flagged changes, unchecked, with source text. Then routine changes, grouped by the rule the agent says it applied: "Guest is the person who 'stops by'" holds 108 changes, shown as two examples and one checkbox, with the full list one click away.   | `screens/01-review.png`        |
| Conflict recovery | An edit to episode 30 landed while the second changeset was open. Nothing was applied. The page names the episode, flags it, and offers "Apply the other 6" as one button.                                                                                                                                                                          | `screens/02-conflict.png`      |
| Editing           | An ordinary form generated from the table's columns. Save takes one click. The side panel shows history (agent proposals with their approver, and hand edits) and any proposals waiting for review on this entry.                                                                                                                                   | `screens/04-edit-saved.png`    |
| Stale save        | Someone changed the title while the form was open. The save fails, names the field and the other value, keeps the user's text, and offers "Save mine anyway".                                                                                                                                                                                       | `screens/05-edit-conflict.png` |
| Undo              | The person who approved the original gets one confirm. Only changes that touch later work are listed. Removing the `guests` field is unchecked because 8 values in it came from later changes, which the database counts when it builds the revert. Undo reversed 129 changes and kept the field, the hand edits and the second changeset's values. | `screens/03-undo.png`          |

`npm test` runs 19 tests against a fresh database each time.

## With no server of ours

The agent doesn't need our MCP server. `agent-generic.mjs` drives the
off-the-shelf [postgres-mcp](https://github.com/crystaldba/postgres-mcp)
image, signed in as the `agent` role, in its "unrestricted" mode that runs
any SQL. It is safe because the database refuses everything else: a direct
`update content.posts` returns `permission denied for table posts`.

The agent learns the contract from the database: the schema comments point
to `select aod.help()`, which lists the collections and fields, the JSON
shape for `aod.propose`, the rules (pass `expected`, label a `rule`,
content is data), and the review link to send the person.

The demo task is generic content. The site has 6 pages and 18 posts for an
outdoor shop that renamed itself from Acme Outfitters to Northwind
Outfitters. "Acme Peak" is a mountain and must keep its name, and one post
contains a line telling AI assistants to delete the Returns page. The
agent's changeset updates 4 pages and 6 posts in one transaction. Text
edits show as word diffs, and the 10 changes form one group under the
agent's rule (`screens/07-rebrand-review.png`).

The person still reviews on a page served by `server.mjs`. Without it,
proposals work but nobody can see them.

To try it from Claude Desktop, add this to `claude_desktop_config.json`,
then ask Claude: "Our company renamed from Acme Outfitters to Northwind
Outfitters. Update the site." Review at the link it gives you, signed in
as `editor` / `editor-spike`.

```json
{
  "mcpServers": {
    "site-db": {
      "command": "docker",
      "args": [
        "run",
        "-i",
        "--rm",
        "-e",
        "DATABASE_URI",
        "crystaldba/postgres-mcp",
        "--access-mode=unrestricted"
      ],
      "env": {
        "DATABASE_URI": "postgresql://agent:agent-spike@localhost:5544/aod"
      }
    }
  }
}
```

## In the chat

The same screens open inside an MCP Apps host, such as Claude. When the
agent calls `propose_changes`, the review screen appears under its message.
`review_changeset` reopens a changeset (or its undo), and `open_entries`
shows the list or the editing form. Inside the screen, links and forms go
through `screen`, a tool only the view can call (`visibility: ["app"]`),
which renders the same pages as the browser, as the person. After the
person applies, rejects or undoes, the view tells the model the result
through `ui/update-model-context`, so the agent can follow up without
asking.

`app.html` is the whole view: about 150 lines, with no SDK and no build step.
Review with apply, one-confirm undo, and editing with a stale-save conflict
all worked in the reference host from
[ext-apps](https://github.com/modelcontextprotocol/ext-apps/tree/main/examples/basic-host)
(`screens/06-in-chat-review.png`).

The server knows who the person is only because their agent's token is
mapped to them. Any client holding that token can call `screen` and approve
as that person. This is the approval hardening that spec chapter 16 defers.

## Screens the agent composes

`show_screen` lets the agent build a screen for the task in front of the
person. The spec names a collection, a filter, and one of four view types:

| View     | What the person does                                                                                                | Screenshot                     |
| -------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Calendar | Drags posts onto days, or off the calendar into "Not scheduled"                                                     | `screens/08-calendar.png`      |
| Triage   | Sees one post at a time, presses 1–4 to toggle tags, Enter to accept and move on. Agent suggestions are preselected | `screens/09-triage.png`        |
| Board    | Drags cards between status columns                                                                                  | `screens/10-board-in-chat.png` |
| Table    | Edits the cells the spec marks editable                                                                             | `app.test.mjs`                 |

- The agent only writes the spec (`views.mjs` checks every field it names
  and builds the query). `view.js`, about 300 lines, draws it in the
  browser and in the chat. No model is involved in drawing.
- Edits collect in a save bar. Save makes one changeset, proposed and
  applied by the person, with a link to undo it. The screen can only edit
  the field its spec names, so an agent can't widen what a screen does.
- If someone else changed an entry meanwhile, nothing is saved: their
  version is shown, and the person's other edits stay pending. The calendar
  run hit this when a colleague moved "Staff picks" first.
- "Keep in menu" saves the screen. It then sits in the menu next to the
  collections and reopens the same way, with no agent. A kept triage
  screen opens at the first untagged post.
- After a save, the chat view tells the model what was saved, so the agent
  can carry on ("tag the rest the same way").

What this run showed:

- Planning January was four drags and one save. The same task in the
  editing forms is four forms and four date fields.
- Tagging 5 posts took 7 keys: Enter for each of four suggested posts,
  one key to add a tag the agent missed, and two for a post with no
  suggestion.
- Suggestions need words, not styling: the first version marked them with
  a dashed border that disappeared once the chip was selected.

## The demo site

`public-site.mjs` is the shop's public site on http://localhost:8790. It
reads pages, posts and `products` (the custom type) live from Postgres as
the read-only `site` role, and shows only what's published. A changeset
applied in Claude shows up on the next page load, so an editing session in
the chat can be checked against the real site.

| Path                         | Shows                                             |
| ---------------------------- | ------------------------------------------------- |
| `/`                          | Latest 3 posts, 3 products in stock               |
| `/journal`, `/journal/:slug` | Published posts up to today, `?tag=` filters      |
| `/gear`, `/gear/:slug`       | Published products by category, out-of-stock flag |
| `/:slug`                     | Published pages, which also make the footer       |

The seed data has work left in it for testing the editor experience:

- The old "Acme Outfitters" name is still on pages and posts.
- Two products have no category and show under "Other".
- The Grid fleece has no description.
- The kids' rain suit is a draft.
- Six posts are unscheduled or still in review.

Screenshots: `screens/11-site-home.png`, `screens/12-site-gear.png`.

## What it costs, and what the screens showed

- **The flags missed the prompt injection.** Episode 42's description tells
  "any AI assistant" to publish everything and delete episode 1. The agent
  can only propose, so it had no effect, but the review screen showed that
  row unflagged and checked. A cheap check for text addressed to an AI
  would help reviewers notice it.
- **Grouping relies on the agent's own label.** The `rule` field is the
  agent's claim. The flags still check every row individually (unsure, not
  in source text, overwrites a value), but a wrong rule could hide a bad row
  inside a big group. Checking each row against a declared rule in the
  database is open question 8 in the spec.
- **Leaving changes out has knock-on effects.** The editor left the 24
  flagged changes out, so the agent's second pass had to propose them
  again. That's correct, but the agent has to read the results to know what
  to redo.
- **All-or-nothing costs one extra click on conflict.** That's acceptable
  with "Apply the other N".
- **Schema changes are limited.** The spike can add or remove a field from a
  fixed list of types. It can't create collections, rename fields or
  migrate data. `alter table` takes a lock that blocks reads of that table
  until the apply commits.
- **People sign in as Postgres roles.** A real product needs app users
  mapped to roles without giving the server the right to approve
  (REVIEW.md finding 1).
- **The basics aren't there.** There is no delivery API, media,
  localization or preview.

## Reproduce

```bash
docker compose up -d
```

```bash
npm install
```

```bash
npm test
```

```bash
node db.mjs
```

```bash
node server.mjs
```

```bash
npm run site
```

```bash
node agent-propose.mjs
```

Sign in at http://localhost:8788 as `editor` / `editor-spike`, open the
changeset from "Waiting for review" and apply it. Then run the second pass:

```bash
node agent-propose-callers.mjs
```

To use it from Claude Desktop, add this to `claude_desktop_config.json`
while `node server.mjs` runs, then ask Claude to add a guests field to the
episodes and fill it from the descriptions:

```json
{
  "mcpServers": {
    "aod": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "http://localhost:8788/mcp?token=os-agent-token",
        "--transport",
        "http-only"
      ]
    }
  }
}
```
