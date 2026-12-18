// The copy counter and the MCP usage counts, kept in D1 (binding DB, schema in cloudflare/migrations).
//   GET  /api/copies          {"total": n}   all copies, for the home page
//   GET  /api/copies?k=i:slug {"n": n}       one prompt
//   POST /api/copies {"k": "i:slug"} -> {"n": n}  add one copy (rate limited per address)
//   GET  /api/mcp-stats?days=30 -> [{day, tool, kind, calls, empty}]  for npm run stats:mcp

const TOTAL = '*'; // the row that holds the sum of all the others
const KEY = /^[ivt]:[a-z0-9][a-z0-9-]{0,199}$/;
const TOOLS = new Set(['search_prompts', 'get_prompt', 'list_filters', 'random_prompt', 'search_tools']);
// Prompt types, and the tool kinds search_tools takes.
const KINDS = new Set(['', 'image', 'video', 'text', 'mcp', 'plugin', 'hook', 'setting', 'agent', 'command', 'skill']);

const json = (body, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
  });

const count = async (db, k) => (await db.prepare('SELECT n FROM copies WHERE k = ?').bind(k).first('n')) ?? 0;

// Where each kind of prompt has its page
const PAGES = { i: '/prompt/', v: '/video/', t: '/text-prompt/' };

/** A key counts only when its prompt page exists, so the table cannot fill with made-up keys. */
async function promptExists(env, k) {
  const res = await env.ASSETS.fetch(new Request(`https://assets.local${PAGES[k[0]]}${k.slice(2)}`, { method: 'HEAD' }));
  return res.status === 200;
}

export async function copies(request, env) {
  const db = env.DB;
  if (request.method === 'GET') {
    const k = new URL(request.url).searchParams.get('k');
    if (k === null) return json({ total: await count(db, TOTAL) }, 200, 'public, max-age=30');
    if (!KEY.test(k)) return json({ error: 'bad key' }, 400);
    return json({ n: await count(db, k) }, 200, 'public, max-age=30');
  }
  if (request.method === 'POST') {
    let k;
    try {
      ({ k } = await request.json());
    } catch {
      return json({ error: 'bad body' }, 400);
    }
    if (typeof k !== 'string' || !KEY.test(k)) return json({ error: 'bad key' }, 400);
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    if (env.COPY_LIMIT && !(await env.COPY_LIMIT.limit({ key: ip })).success) return json({ error: 'slow down' }, 429);
    if (!(await promptExists(env, k))) return json({ error: 'no such prompt' }, 404);
    const up = 'INSERT INTO copies (k, n) VALUES (?, 1) ON CONFLICT (k) DO UPDATE SET n = n + 1 RETURNING n';
    const [one] = await db.batch([db.prepare(up).bind(k), db.prepare(up).bind(TOTAL)]);
    return json({ n: one.results[0].n });
  }
  return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, POST' } });
}

/** Add one MCP tool call. Unknown tool or type names are ignored. */
export function recordMcpCall(db, tool, kind = '', zero = false) {
  kind ||= '';
  if (!TOOLS.has(tool) || !KINDS.has(kind)) return Promise.resolve();
  const day = new Date().toISOString().slice(0, 10);
  return db
    .prepare(
      `INSERT INTO mcp_usage (day, tool, kind, calls, empty) VALUES (?, ?, ?, 1, ?)
       ON CONFLICT (day, tool, kind) DO UPDATE SET calls = calls + 1, empty = empty + excluded.empty`,
    )
    .bind(day, tool, kind, zero ? 1 : 0)
    .run();
}

export async function mcpStats(request, env) {
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET' } });
  const days = Math.min(Math.max(Number(new URL(request.url).searchParams.get('days')) || 30, 1), 366);
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const { results } = await env.DB.prepare(
    'SELECT day, tool, kind, calls, empty FROM mcp_usage WHERE day > ? ORDER BY day DESC, tool, kind',
  )
    .bind(since)
    .all();
  return json(results, 200, 'public, max-age=300');
}
