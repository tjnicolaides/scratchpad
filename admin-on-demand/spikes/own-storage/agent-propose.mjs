import { connect } from '../directus/mcp.mjs';
import { guestsChangeset } from './db.mjs';

const mcp = await connect('http://localhost:8788/mcp', 'os-agent-token');
const episodes = await mcp.call('get_entries', { collection: 'episodes' });
console.log(
  JSON.stringify(await mcp.call('propose_changes', guestsChangeset(episodes))),
);
