// Minimal MCP client over streamable HTTP: node mcp.mjs <token> list | <tool> '<json args>'
const [token, tool, args = '{}'] = process.argv.slice(2);
const URL = 'http://localhost:8055/mcp';
let session;
let nextId = 1;

async function rpc(method, params, notify = false) {
  const res = await fetch(URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${token}`,
      ...(session ? { 'mcp-session-id': session } : {}),
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      method,
      params,
      ...(notify ? {} : { id: nextId++ }),
    }),
  });
  session = res.headers.get('mcp-session-id') ?? session;
  const text = await res.text();
  if (notify || !text) return null;
  const line = text.startsWith('{')
    ? text
    : text
        .split('\n')
        .find((l) => l.startsWith('data:'))
        .slice(5);
  const msg = JSON.parse(line);
  if (msg.error) throw new Error(JSON.stringify(msg.error));
  return msg.result;
}

await rpc('initialize', {
  protocolVersion: '2025-06-18',
  capabilities: {},
  clientInfo: { name: 'spike', version: '0' },
});
await rpc('notifications/initialized', {}, true);

const out =
  tool === 'list'
    ? (await rpc('tools/list', {})).tools.map((t) => ({
        name: t.name,
        description: t.description,
        input: t.inputSchema,
      }))
    : await rpc('tools/call', { name: tool, arguments: JSON.parse(args) });
console.log(JSON.stringify(out, null, 1));
