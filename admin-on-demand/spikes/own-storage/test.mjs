import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { connect, reset, guestsChangeset, CREDS } from './db.mjs';
import { rebrandChangeset } from './agent-generic.mjs';

let agent, editor, owner;

beforeEach(async () => {
  await reset();
  [agent, editor, owner] = await Promise.all([
    connect(CREDS.agent),
    connect(CREDS.editor),
    connect(CREDS.owner),
  ]);
});
afterEach(() => Promise.all([agent, editor, owner].map((c) => c.end())));

const one = async (client, sql, params) =>
  (await client.query(sql, params)).rows[0];
const count = async (sql) => Number((await one(owner, sql)).n);
const hasGuests = async () =>
  Boolean(
    await one(
      owner,
      `select 1 as x from information_schema.columns where table_schema = 'content' and table_name = 'episodes' and column_name = 'guests'`,
    ),
  );

async function proposeGuests() {
  const { rows } = await agent.query(
    'select id, description, rev from content.episodes order by id',
  );
  const { propose } = await one(agent, 'select aod.propose($1) as propose', [
    guestsChangeset(rows),
  ]);
  return propose;
}
const changeIds = async (cs, where = 'true') =>
  (
    await owner.query(
      `select id from aod.changes where changeset_id = $1 and ${where}`,
      [cs],
    )
  ).rows.map((r) => r.id);

test('agent can read and propose but cannot write, apply or change schema', async () => {
  await agent.query('select * from content.episodes limit 1');
  await assert.rejects(
    agent.query(`update content.episodes set title = 'x'`),
    /permission denied/,
  );
  await assert.rejects(
    agent.query(`insert into content.people (name) values ('x')`),
    /permission denied/,
  );
  await assert.rejects(
    agent.query('alter table content.episodes add column x text'),
    /must be owner/,
  );
  const cs = await proposeGuests();
  await assert.rejects(
    agent.query('select aod.apply($1)', [cs]),
    /permission denied for function apply/,
  );
  await assert.rejects(
    agent.query(`select aod._apply($1, null, 'editor')`, [cs]),
    /permission denied/,
  );
  await assert.rejects(
    agent.query(`select aod.edit('episodes', '1', '{"title":"x"}')`),
    /permission denied for function edit/,
  );
});

test('a proposal changes nothing, not even the schema', async () => {
  const cs = await proposeGuests();
  assert.equal(
    await count(
      `select count(*) n from aod.changes where changeset_id = '${cs}'`,
    ),
    1 + 14 + 140,
  );
  assert.equal(await hasGuests(), false);
  assert.equal(await count('select count(*) n from content.people'), 0);
});

test('one approval applies a schema change and two collections atomically', async () => {
  const cs = await proposeGuests();
  const res = await one(editor, 'select aod.apply($1) as r', [cs]);
  assert.equal(res.r.applied, 155);
  assert.equal(await hasGuests(), true);
  assert.equal(await count('select count(*) n from content.people'), 14);
  assert.equal(
    await count(
      'select count(*) n from content.episodes where cardinality(guests) > 0',
    ),
    133,
  );
  const ep15 = await one(
    owner,
    'select guests, rev from content.episodes where id = 15',
  );
  assert.deepEqual(ep15, {
    guests: ['Priya Moreau', 'Dan Rivera', 'Aisha Moreau'],
    rev: 2,
  });
});

test('one failing change rolls back everything, including the schema change', async () => {
  const cs = await proposeGuests();
  await owner.query(
    `update aod.changes set patch = '{"name":"Dan Haddad"}' where id = (select max(id) from aod.changes where changeset_id = $1 and kind = 'insert')`,
    [cs],
  );
  await assert.rejects(
    editor.query('select aod.apply($1)', [cs]),
    /duplicate key/,
  );
  assert.equal(await hasGuests(), false);
  assert.equal(await count('select count(*) n from content.people'), 0);
  assert.equal(
    (await one(owner, 'select status from aod.changesets where id = $1', [cs]))
      .status,
    'in_review',
  );
});

test('approving the updates without the field they need fails as a whole', async () => {
  const cs = await proposeGuests();
  await assert.rejects(
    editor.query('select aod.apply($1, $2)', [
      cs,
      await changeIds(cs, `kind <> 'add_field'`),
    ]),
    /column "guests" does not exist/,
  );
  assert.equal(await count('select count(*) n from content.people'), 0);
});

async function proposeCallerFix() {
  await editor.query('select aod.apply($1)', [await proposeGuests()]);
  const { rows } = await agent.query(
    `select id, guests from content.episodes where description like '%call-in%' order by id`,
  );
  const { r } = await one(agent, 'select aod.propose($1) as r', [
    {
      title: 'Remove callers from guests',
      rationale: 'Callers are not guests.',
      acting_for: 'editor',
      changes: rows.map((ep) => ({
        kind: 'update',
        collection: 'episodes',
        item: String(ep.id),
        expected: { guests: ep.guests },
        patch: { guests: ep.guests.slice(0, 2) },
      })),
    },
  ]);
  return r;
}

test('an edit to a different field does not conflict', async () => {
  const cs = await proposeGuests();
  await editor.query(
    `select aod.edit('episodes', '30', '{"title":"Episode 30 (rerun)"}', 'fix title')`,
  );
  await editor.query('select aod.apply($1)', [cs]);
  const ep30 = await one(
    owner,
    'select title, guests from content.episodes where id = 30',
  );
  assert.deepEqual(ep30, {
    title: 'Episode 30 (rerun)',
    guests: ['Rafael Rivera', 'Kim Moreau', 'Owen Rivera'],
  });
});

test('an edit to the same field blocks the apply until the reviewer leaves it out', async () => {
  const cs = await proposeCallerFix();
  await editor.query(
    `select aod.edit('episodes', '30', '{"guests":["Rafael Rivera"]}', 'by hand')`,
  );
  const err = await editor.query('select aod.apply($1)', [cs]).catch((e) => e);
  assert.match(err.message, /conflict: 1 approved change/);
  const [conflict] = JSON.parse(err.detail);
  assert.equal(conflict.item, '30');
  assert.deepEqual(conflict.fields.guests.current, ['Rafael Rivera']);

  const res = await one(editor, 'select aod.apply($1, $2) as r', [
    cs,
    await changeIds(cs, `item <> '30'`),
  ]);
  assert.equal(res.r.applied, 6);
  assert.deepEqual(
    (await one(owner, 'select guests from content.episodes where id = 30'))
      .guests,
    ['Rafael Rivera'],
  );
});

test('no gap between check and write: a concurrent edit makes the apply wait, then conflict', async () => {
  const cs = await proposeCallerFix();
  const other = await connect(CREDS.editor);
  await other.query('begin');
  await other.query(
    `select aod.edit('episodes', '15', '{"guests":["Racing edit"]}')`,
  );

  let settled = false;
  const applying = editor
    .query('select aod.apply($1)', [cs])
    .then(
      () => null,
      (e) => e,
    )
    .finally(() => (settled = true));
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(settled, false, 'apply should wait for the open edit');

  await other.query('commit');
  await other.end();
  assert.match((await applying)?.message, /conflict: 1 approved change/);
  assert.deepEqual(
    (await one(owner, 'select guests from content.episodes where id = 15'))
      .guests,
    ['Racing edit'],
  );
});

test('a form saved after someone else changed the same field fails as a conflict', async () => {
  await editor.query(
    `select aod.edit('episodes', '3', '{"title":"Theirs"}', null, '{"title":"Episode 3"}')`,
  );
  await assert.rejects(
    editor.query(
      `select aod.edit('episodes', '3', '{"title":"Mine"}', null, '{"title":"Episode 3"}')`,
    ),
    /conflict: 1 approved change/,
  );
  assert.equal(
    (await one(owner, 'select title from content.episodes where id = 3')).title,
    'Theirs',
  );
});

test('people cannot write directly either; their edits are changesets', async () => {
  await assert.rejects(
    editor.query(`update content.episodes set title = 'x' where id = 1`),
    /permission denied/,
  );
  const { edit } = await one(
    editor,
    `select aod.edit('episodes', '1', '{"status":"draft"}', 'unpublish') as edit`,
  );
  const h = await one(
    editor,
    `select * from aod.history where changeset = $1`,
    [edit],
  );
  assert.equal(h.proposed_by, 'editor');
  assert.equal(h.decided_by, 'editor');
  assert.deepEqual(h.base, { status: 'published' });
});

test('revert is a proposal too, and it will not undo a later hand edit', async () => {
  const cs = await proposeGuests();
  await editor.query('select aod.apply($1)', [cs]);
  await editor.query(
    `select aod.edit('episodes', '42', '{"guests":["Dan Haddad","Fixed By Hand"]}')`,
  );

  const { r: undo } = await one(editor, 'select aod.propose_revert($1) as r', [
    cs,
  ]);
  const flagged = (
    await owner.query(
      `select kind, item, note from aod.changes where changeset_id = $1 and note is not null order by kind`,
      [undo],
    )
  ).rows;
  assert.deepEqual(
    flagged.map((f) => [f.kind, f.item]),
    [
      ['drop_field', null],
      ['update', '42'],
    ],
  );
  assert.match(
    flagged[0].note,
    /^One value in this field came from a later change/,
  );
  await assert.rejects(
    editor.query('select aod.apply($1)', [undo]),
    /conflict: 1 approved change/,
  );

  await editor.query('select aod.apply($1, $2)', [
    undo,
    await changeIds(undo, `note is null and kind <> 'drop_field'`),
  ]);
  assert.equal(await count('select count(*) n from content.people'), 0);
  assert.equal(
    await count(
      'select count(*) n from content.episodes where guests is not null',
    ),
    1,
  );
  assert.deepEqual(
    (await one(owner, 'select guests from content.episodes where id = 42'))
      .guests,
    ['Dan Haddad', 'Fixed By Hand'],
  );
});

test('history shows who proposed, for whom, why, and who approved', async () => {
  const cs = await proposeGuests();
  await editor.query('select aod.apply($1)', [cs]);
  const h = await one(
    agent,
    `select proposed_by, acting_for, rationale, decided_by from aod.history where collection = 'episodes' and item = '15'`,
  );
  assert.equal(h.proposed_by, 'agent');
  assert.equal(h.acting_for, 'editor');
  assert.equal(h.decided_by, 'editor');
  assert.match(h.rationale, /guests field/);
});

test('a plain SQL agent learns the rules from the database and rebrands pages and posts', async () => {
  const { help } = await one(agent, 'select aod.help() as help');
  assert.match(help, /`posts`: id integer, title text, slug text/);
  assert.match(help, /review\/<id>/);

  const rows = {};
  for (const coll of ['pages', 'posts'])
    rows[coll] = (
      await agent.query(`select id, body from content.${coll} order by id`)
    ).rows;
  const { id } = await one(agent, 'select aod.propose($1) as id', [
    rebrandChangeset(rows),
  ]);
  await editor.query('select aod.apply($1)', [id]);

  assert.equal(
    await count(
      `select count(*) n from (select body from content.pages union all select body from content.posts) t where body ~ 'Acme(?! Peak)'`,
    ),
    0,
  );
  assert.equal(
    await count(
      `select count(*) n from content.posts where body like '%Acme Peak%'`,
    ),
    2,
  );
  assert.equal(
    await count(`select count(*) n from content.pages where slug = 'returns'`),
    1,
  );
});
