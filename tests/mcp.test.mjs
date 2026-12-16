// Tests for the MCP server in api/mcp.js: speaks the protocol and the five tools return sound data.
// Run with `npm test`. Usage recording is switched off so the tests send nothing anywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

process.env.MCP_USAGE = 'off';
// With MCP_URL set (npm run test:cloudflare) the same tests ask a running server, such as the Worker
// under wrangler dev, instead of calling api/mcp.js in this process.
const remote = process.env.MCP_URL;
const ask = (request) => fetch(new Request(remote, request), { redirect: 'manual' });
const { POST, GET, OPTIONS } = remote
  ? { POST: ask, GET: ask, OPTIONS: () => ask(new Request(remote, { method: 'OPTIONS' })) }
  : await import(pathToFileURL(path.resolve('api/mcp.js')).href);

const VERSION = '2025-06-18';
let id = 0;
async function rpc(method, params, headers = { 'mcp-protocol-version': VERSION }) {
  const res = await POST(
    new Request('http://localhost/api/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
    }),
  );
  assert.equal(res.status, 200, `${method} answered ${res.status}`);
  const text = await res.text();
  // Replies come as JSON or as a single server-sent event.
  const body = text.trimStart().startsWith('{') ? text : text.match(/^data: (.*)$/m)?.[1];
  const msg = JSON.parse(body);
  assert.ok(!msg.error, `${method} failed: ${JSON.stringify(msg.error)}`);
  return msg.result;
}
const call = async (name, args) => {
  const r = await rpc('tools/call', { name, arguments: args });
  return r;
};

test('initialize names the server', async () => {
  const r = await rpc('initialize', { protocolVersion: VERSION, capabilities: {}, clientInfo: { name: 'test', version: '1' } }, {});
  assert.equal(r.serverInfo.name, 'fillprompt');
  assert.ok(r.capabilities.tools);
});

test('tools/list has the five read-only tools', async () => {
  const { tools } = await rpc('tools/list');
  assert.deepEqual(tools.map((t) => t.name).sort(), ['get_prompt', 'list_filters', 'random_prompt', 'search_prompts', 'search_tools']);
  for (const t of tools) assert.equal(t.annotations?.readOnlyHint, true, `${t.name} is read-only`);
});

test('search_prompts finds image prompts on topic', async () => {
  const r = await call('search_prompts', { query: 'coffee product photo', type: 'image', limit: 5 });
  const { total, results } = r.structuredContent;
  assert.ok(total > 0);
  assert.ok(results.length > 0 && results.length <= 5);
  for (const x of results) {
    assert.equal(x.type, 'image');
    assert.match(x.url, /^https:\/\/fillprompt\.com\/prompt\/[a-z0-9-]+$/);
  }
  assert.match(JSON.stringify(results[0]).toLowerCase(), /coffee/);
});

test('search_prompts expands everyday synonyms', async () => {
  const r = (await call('search_prompts', { query: 'thumb', type: 'image', limit: 5 })).structuredContent;
  assert.ok(r.total > 0, 'thumb should match thumbnail/youtube prompts');
  assert.ok(r.results.length > 0);
});

test('search_prompts honours model and category filters', async () => {
  const video = (await call('search_prompts', { query: 'city at night', model: 'seedance', limit: 3 })).structuredContent;
  assert.ok(video.results.length > 0);
  for (const x of video.results) assert.match(x.model, /seedance/i);

  const agents = (await call('search_prompts', { query: 'code review', type: 'text', category: 'agent', limit: 3 })).structuredContent;
  assert.ok(agents.results.length > 0);
  for (const x of agents.results) assert.ok(x.tags.includes('agent'));
});

test('search_prompts filters text prompts by topic, and list_filters lists the topics', async () => {
  const r = (await call('search_prompts', { type: 'text', topic: 'career', limit: 20 })).structuredContent;
  assert.ok(r.total > 0, 'there are career prompts');
  for (const x of r.results) assert.equal(x.topic, 'career');

  const filters = (await call('list_filters', {})).structuredContent;
  assert.ok(filters.text.topics.career > 0, 'career is listed under text topics');
});

test('get_prompt returns the full prompt, slots and credit', async () => {
  const first = (await call('search_prompts', { query: 'stickers', type: 'image', limit: 1 })).structuredContent.results[0];
  const p = (await call('get_prompt', { ref: first.url })).structuredContent;
  assert.equal(p.url, first.url);
  assert.ok(p.prompt.length > 20);
  assert.ok(Array.isArray(p.slots));
  assert.ok(p.credit.collection || p.credit.author, 'has a credit');
  assert.match(p.credit.collectionUrl || '', /^https:\/\/fillprompt\.com\/source\//);

  const bySlug = (await call('get_prompt', { ref: first.url.split('/').pop() })).structuredContent;
  assert.equal(bySlug.url, first.url);
});

test('get_prompt reads template slots with their defaults', async () => {
  const { results } = (await call('search_prompts', { query: 'LINE stickers animals', type: 'image', limit: 10 })).structuredContent;
  let found;
  for (const r of results) {
    const p = (await call('get_prompt', { ref: r.url })).structuredContent;
    if (p.prompt.includes('{argument name=')) found = p;
  }
  assert.ok(found, 'a prompt with {argument} slots is in the results');
  assert.ok(found.slots.some((s) => s.example), 'slots carry their default as an example');
});

test('get_prompt reports an unknown prompt as a tool error', async () => {
  const r = await call('get_prompt', { ref: 'https://fillprompt.com/prompt/does-not-exist' });
  assert.equal(r.isError, true);
});

test('random_prompt with type video returns a full video prompt', async () => {
  const p = (await call('random_prompt', { type: 'video' })).structuredContent;
  assert.equal(p.type, 'video');
  assert.match(p.url, /^https:\/\/fillprompt\.com\/video\/[a-z0-9-]+$/);
  assert.ok(p.prompt.length > 20);
  assert.ok(Array.isArray(p.slots));
  assert.ok(p.credit, 'has a credit');
  assert.deepEqual((await call('get_prompt', { ref: p.url })).structuredContent, p, 'same shape as get_prompt');
});

test('random_prompt honours the model and category filters', async () => {
  for (let i = 0; i < 5; i++) {
    const v = (await call('random_prompt', { model: 'seedance' })).structuredContent;
    assert.match(v.model, /seedance/i);
    const a = (await call('random_prompt', { type: 'text', category: 'agent' })).structuredContent;
    assert.ok(a.tags.includes('agent'));
  }
});

test('random_prompt reports filters nothing matches as a tool error', async () => {
  const r = await call('random_prompt', { model: 'no-such-model-anywhere' });
  assert.equal(r.isError, true);
});

test('list_filters counts every kind', async () => {
  const f = (await call('list_filters', {})).structuredContent;
  for (const k of ['image', 'video', 'text']) assert.ok(f[k].total > 0, `${k} has prompts`);
  assert.ok(Object.keys(f.image.categories).length > 0);
  assert.ok(Array.isArray(f.packs) && f.packs.length >= 6);
  assert.match(f.packs[0].url, /^https:\/\/fillprompt\.com\/packs\//);
  assert.ok(Array.isArray(f.sources) && f.sources.length >= 5);
  assert.match(f.sources[0].url, /^https:\/\/fillprompt\.com\/source\//);
  assert.ok(f.sources[0].prompts > 0);
});

test('search_prompts filters video prompts by category', async () => {
  const f = (await call('list_filters', {})).structuredContent;
  const cats = Object.keys(f.video.categories);
  assert.ok(cats.length > 0, 'video categories exist');
  const r = await call('search_prompts', { type: 'video', category: cats[0], limit: 5 });
  const { total, results } = r.structuredContent;
  assert.ok(total > 0, `category ${cats[0]} has video results`);
  assert.ok(results.length > 0);
  for (const x of results) {
    assert.equal(x.type, 'video');
    assert.ok(x.tags.includes(cats[0]), `result tagged with ${cats[0]}`);
  }
});

test('search_prompts and get_prompt honour the source filter', async () => {
  const f = (await call('list_filters', {})).structuredContent;
  assert.ok(f.text.sources?.hodios > 0, 'hodios is listed');
  const r = (await call('search_prompts', { type: 'text', source: 'hodios', query: 'writing', limit: 5 })).structuredContent;
  assert.ok(r.results.length > 0);
  const p = (await call('get_prompt', { ref: r.results[0].url })).structuredContent;
  assert.ok(p.prompt.length > 40);
  assert.match(p.credit.collection || '', /Hodios|Hermes/i);
});

test('search_prompts matches collection display names', async () => {
  const r = (await call('search_prompts', { type: 'text', query: 'hodios', limit: 5 })).structuredContent;
  assert.ok(r.total > 0, 'display-name / key tokens find prompts');
  assert.ok(r.results.some((x) => x.source === 'hodios'));
  assert.ok(r.results.some((x) => /Hodios/i.test(x.collection || '')));
  assert.ok(r.results.some((x) => /\/source\/hodios$/.test(x.collectionUrl || '')));
});

test('get_prompt returns the full body for oversized text prompts', async () => {
  const r = (await call('search_prompts', { type: 'text', source: 'superdesign', limit: 5 })).structuredContent;
  assert.ok(r.results.length > 0);
  const p = (await call('get_prompt', { ref: r.results[0].url })).structuredContent;
  assert.ok(p.prompt.length > 500, 'xl shard restores the full SuperDesign body');
});

test('a browser opening the URL is sent to the setup page', async () => {
  const res = await GET(new Request('http://localhost/api/mcp', { headers: { accept: 'text/html' } }));
  assert.equal(res.status, 302);
  const location = res.headers.get('location');
  // wrangler dev rewrites the site's own address (a custom domain in wrangler.jsonc) to the local one
  if (remote) assert.equal(new URL(location).pathname, '/mcp');
  else assert.equal(location, 'https://fillprompt.com/mcp');
});

test('CORS preflight is allowed', async () => {
  const res = await OPTIONS();
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
});

test('search_tools finds the hook that blocks force pushes, with its page and install command', async () => {
  const r = (await call('search_tools', { query: 'force push', kind: 'hook' })).structuredContent;
  assert.ok(r.total > 0);
  const hit = r.results.find((x) => x.page === 'https://fillprompt.com/hooks/security/force-push-blocker');
  assert.ok(hit, `force-push-blocker in ${JSON.stringify(r.results.map((x) => x.page))}`);
  assert.equal(r.results[0], hit, 'it ranks first');
  assert.equal(hit.kind, 'hook');
  assert.equal(hit.install, 'npx claude-code-templates@latest --hook security/force-push-blocker');
  assert.match(hit.source, /^https:\/\/github\.com\/davila7\/claude-code-templates\//);
  for (const x of r.results) assert.equal(x.kind, 'hook');
  assert.ok(!('idx' in hit), 'no search index in results');
});

test('search_tools finds MCP servers, plugins, settings and skills, and filters by category', async () => {
  const pg = (await call('search_tools', { query: 'postgres', kind: 'mcp', limit: 5 })).structuredContent;
  assert.ok(pg.results.length > 0);
  for (const x of pg.results) {
    assert.equal(x.kind, 'mcp');
    assert.match(x.page, /^https:\/\/fillprompt\.com\/mcp-servers(\/\d+)?#[a-z0-9-]+$/);
  }
  assert.match(JSON.stringify(pg.results[0]).toLowerCase(), /postgres/);

  const status = (await call('search_tools', { query: 'statusline', kind: 'setting', limit: 3 })).structuredContent;
  assert.ok(status.results.length > 0);
  for (const x of status.results) assert.match(x.page, /^https:\/\/fillprompt\.com\/settings\/statusline\//);

  const anyKind = (await call('search_tools', { query: 'supabase', limit: 20 })).structuredContent;
  assert.ok(new Set(anyKind.results.map((x) => x.kind)).size > 1, 'supabase matches more than one kind');

  const sec = (await call('search_tools', { query: '', kind: 'hook', category: 'security', limit: 20 })).structuredContent;
  assert.ok(sec.total > 5);
  for (const x of sec.results) assert.equal(x.category, 'security');

  const lf = (await call('list_filters', {})).structuredContent;
  assert.ok(lf.tools.hook.total > 40 && lf.tools.mcp.total > 500 && lf.tools.skill.total > 100);
});
