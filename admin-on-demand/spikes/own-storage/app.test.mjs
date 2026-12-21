import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { reset, connect, CREDS, guestsChangeset } from './db.mjs';

const PORT = 8799;
let server;

before(async () => {
  await reset();
  server = spawn('node', ['server.mjs'], {
    cwd: import.meta.dirname,
    env: { ...process.env, PORT: String(PORT) },
  });
  await new Promise((ok) => server.stdout.once('data', ok));
});
after(() => server.kill());

let nextId = 1;
async function rpc(method, params) {
  const res = await fetch(`http://localhost:${PORT}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer os-agent-token',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }),
  });
  return (await res.json()).result;
}
const call = (name, args) => rpc('tools/call', { name, arguments: args });

test('the review screen opens in the chat and applies as the person', async () => {
  const { tools } = await rpc('tools/list');
  const meta = Object.fromEntries(tools.map((t) => [t.name, t._meta?.ui]));
  assert.equal(meta.propose_changes.resourceUri, 'ui://aod/admin.html');
  assert.deepEqual(meta.screen.visibility, ['app']);

  const { contents } = await rpc('resources/read', {
    uri: 'ui://aod/admin.html',
  });
  assert.equal(contents[0].mimeType, 'text/html;profile=mcp-app');

  const owner = await connect(CREDS.owner);
  const episodes = (await owner.query('select * from content.episodes')).rows;
  const proposed = await call('propose_changes', guestsChangeset(episodes));
  const id = proposed.structuredContent.changeset;
  assert.equal(proposed.structuredContent.path, `/review/${id}`);

  const page = await call('screen', { method: 'GET', path: `/review/${id}` });
  const html = page.structuredContent.html;
  assert.match(html, /Signed in as editor/);
  const csrf = /name=csrf value="([a-f0-9]+)"/.exec(html)[1];
  const checked = [...html.matchAll(/name=c value=(\d+) [^>]*checked/g)].map(
    (m) => ['c', m[1]],
  );

  const done = await call('screen', {
    method: 'POST',
    path: `/review/${id}/apply`,
    form: [['csrf', csrf], ...checked],
  });
  assert.match(done.structuredContent.html, /Applied<\/b>/);
  assert.match(done.structuredContent.context, /"status":"applied"/);

  const { rows } = await owner.query(
    'select status, decided_by from aod.changesets where id = $1',
    [id],
  );
  assert.deepEqual(rows[0], { status: 'applied', decided_by: 'editor' });
  await owner.end();
});

test('a form post without the session token is refused', async () => {
  const page = await call('screen', {
    method: 'POST',
    path: '/entries/episodes/1',
    form: [['title', 'x']],
  });
  assert.equal(page.isError, true);
});
