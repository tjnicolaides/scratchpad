import fs from 'node:fs';
import pg from 'pg';
import { episode } from '../directus/setup.mjs';
import { extractGuests } from '../directus/agent-fill-guests.mjs';
import { pages, posts, products } from './site.mjs';

const HOST = { host: 'localhost', port: 5544, database: 'aod' };
export const CREDS = {
  owner: { user: 'postgres', password: 'postgres' },
  agent: { user: 'agent', password: 'agent-spike' },
  editor: { user: 'editor', password: 'editor-spike' },
  site: { user: 'site', password: 'site-spike' },
};

export async function connect(creds) {
  const client = new pg.Client({ ...HOST, ...creds });
  await client.connect();
  return client;
}

export async function reset() {
  const owner = await connect(CREDS.owner);
  await owner.query(
    fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'),
  );
  const rows = Array.from({ length: 140 }, (_, i) => episode(i));
  await owner.query(
    `insert into content.episodes (title, air_date, description, status)
     select title, air_date, description, status from jsonb_populate_recordset(null::content.episodes, $1)`,
    [JSON.stringify(rows)],
  );
  for (const [table, rows] of Object.entries({ pages, posts, products })) {
    const cols = Object.keys(rows[0]).join(', ');
    await owner.query(
      `insert into content.${table} (${cols}) select ${cols} from jsonb_populate_recordset(null::content.${table}, $1)`,
      [JSON.stringify(rows)],
    );
  }
  await owner.query(
    `alter database aod set aod.review_url = 'http://localhost:${process.env.PORT ?? 8788}/review/'`,
  );
  await owner.end();
}

const RULES = [
  [/no guests/i, 'Solo episode: no guests'],
  [/stops by/, 'Guest is the person who "stops by"'],
  [/join us.*call-in/, 'Guests are the people who "join us", plus the caller'],
  [
    /We revisit our interview/,
    'Guest is the frontperson in a rebroadcast interview',
  ],
  [/^Guest:/, 'Guest is the name after "Guest:"'],
];
const ruleFor = (description) =>
  RULES.find(([re]) => re.test(description))?.[1] ?? 'Other';

export function guestsChangeset(episodes) {
  const proposals = episodes.map((ep) => ({
    ep,
    guests: extractGuests(ep.description),
    unsure: /call-in|revisit/i.test(ep.description),
  }));
  const people = [...new Set(proposals.flatMap((p) => p.guests))].sort();
  return {
    title: 'Add guests to episodes',
    rationale:
      'Editor asked for a guests field on every episode, filled from the description, with each guest in people.',
    acting_for: 'editor',
    changes: [
      {
        kind: 'add_field',
        collection: 'episodes',
        patch: { field: 'guests', type: 'text[]' },
      },
      ...people.map((name) => ({
        kind: 'insert',
        collection: 'people',
        patch: { name },
      })),
      ...proposals.map(({ ep, guests, unsure }) => ({
        kind: 'update',
        collection: 'episodes',
        item: String(ep.id),
        expected: { guests: ep.guests ?? null },
        patch: { guests },
        rule: ruleFor(ep.description),
        confidence: unsure ? 0.6 : 0.95,
        note: unsure
          ? 'Includes a caller or a rebroadcast interview'
          : undefined,
      })),
    ],
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await reset();
  console.log('reset: 140 episodes');
}
