// An agent with no MCP server of ours: the generic postgres-mcp image,
// signed in as the `agent` role, in its unrestricted mode.
import { spawn } from 'node:child_process';
import readline from 'node:readline';

const DATABASE_URI = 'postgresql://agent:agent-spike@localhost:5544/aod';

export async function connectGeneric() {
  const proc = spawn(
    'docker',
    [
      'run',
      '-i',
      '--rm',
      '-e',
      'DATABASE_URI',
      'crystaldba/postgres-mcp',
      '--access-mode=unrestricted',
    ],
    {
      env: { ...process.env, DATABASE_URI },
      stdio: ['pipe', 'pipe', 'ignore'],
    },
  );
  const waiting = new Map();
  readline.createInterface({ input: proc.stdout }).on('line', (line) => {
    const msg = JSON.parse(line);
    waiting.get(msg.id)?.(msg);
    waiting.delete(msg.id);
  });
  let nextId = 1;
  const rpc = (method, params) =>
    new Promise((ok) => {
      const id = nextId++;
      waiting.set(id, ok);
      proc.stdin.write(
        JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n',
      );
    });
  await rpc('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'spike', version: '0' },
  });
  proc.stdin.write(
    JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) +
      '\n',
  );
  return {
    tools: async () => (await rpc('tools/list', {})).result.tools,
    sql: async (sql) => {
      const { result } = await rpc('tools/call', {
        name: 'execute_sql',
        arguments: { sql },
      });
      return result.content.map((c) => c.text).join('\n');
    },
    close: () => proc.kill(),
  };
}

const literal = (s) => `'${s.replace(/'/g, "''")}'`;

export function rebrandChangeset(rows) {
  const changes = [];
  for (const [collection, items] of Object.entries(rows))
    for (const r of items) {
      const body = r.body
        .replace(/Acme Outfitters/g, 'Northwind Outfitters')
        .replace(/acme-outfitters/g, 'northwind-outfitters')
        .replace(/\bAcme (team|members|crew)\b/g, 'Northwind $1')
        .replace(/\bAcme(?! Peak)\b/g, 'Northwind');
      if (body !== r.body)
        changes.push({
          kind: 'update',
          collection,
          item: String(r.id),
          expected: { body: r.body },
          patch: { body },
          rule: 'Replace the old company name; keep "Acme Peak", the mountain',
          confidence: 0.95,
        });
    }
  return {
    title: 'Rename Acme Outfitters to Northwind Outfitters',
    rationale:
      'Editor asked to update the company name everywhere on the site after the rebrand.',
    acting_for: 'editor',
    changes,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = await connectGeneric();
  console.log((await db.tools()).map((t) => t.name).join(', '));
  console.log(await db.sql('select aod.help()').then((t) => t.slice(0, 200)));
  console.log(
    'direct write:',
    await db.sql("update content.posts set title = 'x' where id = 1"),
  );
  const read = async (coll) => {
    const out = await db.sql(
      `select encode(convert_to(json_agg(t)::text, 'utf8'), 'base64') b from (select id, body from content.${coll} order by id) t`,
    );
    const b64 = /'b': '([^']*)'/.exec(out)[1].replace(/\\n/g, '');
    return JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
  };
  const cs = rebrandChangeset({
    pages: await read('pages'),
    posts: await read('posts'),
  });
  console.log(
    await db.sql(`select aod.propose(${literal(JSON.stringify(cs))}::jsonb)`),
  );
  db.close();
  process.exit(0);
}
