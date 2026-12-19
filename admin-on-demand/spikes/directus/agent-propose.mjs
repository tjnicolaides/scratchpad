// Plays the agent through the proposal gateway. It holds only a gateway token, no Directus credentials.
// Extraction is the same regex stand-in as agent-fill-guests.mjs, with lower confidence where a
// model would be unsure (call-ins, rebroadcasts).
import { connect } from './mcp.mjs';
import { extractGuests } from './agent-fill-guests.mjs';

const gw = await connect('http://localhost:8787/mcp', 'gw-agent-token');
const episodes = await gw.call('get_entries', {
  collection: 'episodes',
  fields: ['id', 'description'],
});

const changes = episodes.map((ep) => {
  const unsure = /call-in|revisit/i.test(ep.description);
  return {
    item: ep.id,
    patch: { guests: extractGuests(ep.description) },
    confidence: unsure ? 0.6 : 0.95,
    note: unsure ? 'Includes a caller or a rebroadcast interview' : undefined,
  };
});

const out = await gw.call('propose_changes', {
  title: 'Fill in guests from episode descriptions',
  rationale:
    'Editor asked to add guests to every episode, extracted from the description.',
  acting_for: 'editor@example.com',
  collection: 'episodes',
  changes,
});
console.log(JSON.stringify(out));
