import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { reset, connect, CREDS } from './db.mjs';

const PORT = 8798;
let server;

before(async () => {
  await reset();
  server = spawn('node', ['public-site.mjs'], {
    cwd: import.meta.dirname,
    env: { ...process.env, SITE_PORT: String(PORT) },
  });
  await new Promise((ok) => server.stdout.once('data', ok));
});
after(() => server.kill());

const get = async (path) => {
  const res = await fetch(`http://localhost:${PORT}${path}`);
  return { status: res.status, html: await res.text() };
};

test('the site shows published content only', async () => {
  assert.match((await get('/')).html, /Our new name/);
  assert.match((await get('/about')).html, /rental shed/);
  assert.equal((await get('/repairs')).status, 404);
  assert.equal((await get('/journal/packing-list-for-a-hut-trip')).status, 404);
  const gear = (await get('/gear')).html;
  assert.match(gear, /Ridgeline 2 tent/);
  assert.match(gear, /<h2>Other<\/h2>/);
  assert.doesNotMatch(gear, /Kids rain suit/);
  assert.match((await get('/gear/basecamp-4-tent')).html, /Out of stock/);
});

test('the site role cannot write', async () => {
  const site = await connect(CREDS.site);
  await assert.rejects(
    site.query(`update content.pages set title = 'x'`),
    /permission denied/,
  );
  await assert.rejects(
    site.query(`select * from aod.changesets`),
    /permission denied/,
  );
  await site.end();
});

test('an applied changeset is on the site at the next load', async () => {
  const editor = await connect(CREDS.editor);
  await editor.query(
    `select aod.edit('products', '12', '{"status":"published"}', 'launch kids rain suit')`,
  );
  await editor.query(
    `select aod.edit('posts', '13', '{"published_on":"2026-12-01","status":"published"}', 'publish')`,
  );
  await editor.end();
  assert.match((await get('/gear')).html, /Kids rain suit/);
  assert.equal((await get('/journal/packing-list-for-a-hut-trip')).status, 200);
});
