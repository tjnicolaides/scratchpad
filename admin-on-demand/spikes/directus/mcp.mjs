// Minimal MCP client over streamable HTTP.
// CLI: MCP_URL=... node mcp.mjs <token> list | <tool> '<json args>'
export async function connect(url, token) {
  let session;
  let nextId = 1;

  async function rpc(method, params, notify = false) {
    const res = await fetch(url, {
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

  return {
    list: async () => (await rpc('tools/list', {})).tools,
    call: async (name, args) => {
      const result = await rpc('tools/call', { name, arguments: args });
      const text = result.content[0].text;
      if (result.isError) throw new Error(text);
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    },
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [token, tool, args = '{}'] = process.argv.slice(2);
  const client = await connect(
    process.env.MCP_URL ?? 'http://localhost:8055/mcp',
    token,
  );
  const out =
    tool === 'list'
      ? (await client.list()).map((t) => ({
          name: t.name,
          description: t.description,
          input: t.inputSchema,
        }))
      : await client.call(tool, JSON.parse(args));
  console.log(JSON.stringify(out, null, 1));
}
