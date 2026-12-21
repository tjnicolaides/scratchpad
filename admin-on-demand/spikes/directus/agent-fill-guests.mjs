// Plays the agent: proposes a `guests` value for every episode as a Directus draft version.
// Extraction is a regex stand-in for the model; the spike is about Directus mechanics.
const BASE = 'http://localhost:8055';
const AGENT = {
  authorization: 'Bearer agent-static-token',
  'content-type': 'application/json',
};
let calls = 0;

async function api(method, path, body) {
  calls++;
  const res = await fetch(BASE + path, {
    method,
    headers: AGENT,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok)
    throw new Error(`${method} ${path} ${res.status} ${JSON.stringify(json)}`);
  return json.data;
}

const NAME = /([A-Z][a-z]+ [A-Z][a-z]+)/g;
const NOT_PEOPLE = new Set([
  'The Districts',
  'Hop Along',
  'Mannequin Pussy',
  'Low Cut',
  'Cut Connie',
  'Sheer Mag',
  'Japanese Breakfast',
  'Kurt Vile',
  'This Week',
  'Later',
  'Guest',
]);

export function extractGuests(description) {
  if (/no guests/i.test(description)) return [];
  const names = [...description.matchAll(NAME)]
    .map((m) => m[1])
    .filter((n) => !NOT_PEOPLE.has(n));
  return [...new Set(names)];
}

async function main() {
  const episodes = await api(
    'GET',
    '/items/episodes?limit=-1&fields=id,description&sort=id',
  );
  const existing = await api(
    'GET',
    '/versions?limit=-1&fields=id,item&filter[key][_eq]=draft&filter[collection][_eq]=episodes',
  );
  const draftByItem = new Map(existing.map((v) => [String(v.item), v.id]));

  for (const ep of episodes) {
    let id = draftByItem.get(String(ep.id));
    if (!id)
      id = (
        await api('POST', '/versions', {
          key: 'draft',
          name: 'Draft',
          collection: 'episodes',
          item: String(ep.id),
        })
      ).id;
    await api('POST', `/versions/${id}/save`, {
      guests: extractGuests(ep.description),
    });
  }

  console.log(JSON.stringify({ episodes: episodes.length, apiCalls: calls }));
}

if (import.meta.url === `file://${process.argv[1]}`) main();
