// Second agent pass: studio guests for the call-in episodes the editor left out of the first review.
import { connect } from '../directus/mcp.mjs';

const mcp = await connect('http://localhost:8788/mcp', 'os-agent-token');
const episodes = await mcp.call('get_entries', { collection: 'episodes' });
const left = episodes.filter((e) => /call-in/.test(e.description) && !e.guests);

const out = await mcp.call('propose_changes', {
  title: 'Add studio guests to call-in episodes',
  rationale:
    'You left these out of the first pass. This time I include only the studio guests, not the caller.',
  acting_for: 'editor',
  changes: left.map((e) => ({
    kind: 'update',
    collection: 'episodes',
    item: String(e.id),
    expected: { guests: null },
    patch: {
      guests: /^(.+?) and (.+?) join us/.exec(e.description).slice(1, 3),
    },
    rule: 'Guests are the two people who "join us"; the caller is left out',
    confidence: 0.95,
  })),
});
console.log(JSON.stringify(out));
