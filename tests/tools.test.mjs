// The MCP server, plugin, hook and setting catalogs: every entry links out and has what its row shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = async (f) => JSON.parse(await readFile(new URL(`../src/data/${f}`, import.meta.url), 'utf8'));
const mcp = await read('mcp-servers.json');
const { plugins, marketplace } = await read('plugins.json');

test('MCP servers have a repository, license, stars and a known category', () => {
  assert.ok(mcp.servers.length > 500, `only ${mcp.servers.length} servers`);
  const cats = new Set(mcp.categories.map((c) => c.slug));
  for (const s of mcp.servers) {
    assert.match(s.slug, /^[a-z0-9-]+$/, s.slug);
    assert.match(s.url, /^https:\/\/github\.com\//, `${s.slug}: url`);
    assert.ok(s.license && s.desc && s.stars >= 30, `${s.slug}: license, desc, stars`);
    assert.ok(s.categories.length && s.categories.every((c) => cats.has(c)), `${s.slug}: categories`);
  }
  assert.equal(new Set(mcp.servers.map((s) => s.slug)).size, mcp.servers.length);
});

test('plugins have an install command for their marketplace', () => {
  assert.ok(plugins.length > 100, `only ${plugins.length} plugins`);
  for (const p of plugins) {
    assert.equal(p.install, `/plugin install ${p.name}@${p.marketplace}`);
    // Plugins from another marketplace say how to add it; the official one is already in Claude Code.
    if (p.marketplace === marketplace) assert.equal(p.addMarketplace, '', `${p.name}: addMarketplace`);
    else assert.match(p.addMarketplace, /^\/plugin marketplace add [\w.-]+\/[\w.-]+$/, `${p.name}: addMarketplace`);
    assert.match(p.url, /^https:\/\//, `${p.name}: url`);
    assert.ok(p.desc && p.category, `${p.name}: desc and category`);
  }
  assert.equal(new Set(plugins.map((p) => p.slug)).size, plugins.length);
});

test('plugins come from every marketplace in MARKETS, each plugin once', async () => {
  const src = await readFile(new URL('../scripts/tools.mjs', import.meta.url), 'utf8');
  const markets = [...src.match(/const MARKETS = \[([^\]]+)\]/)[1].matchAll(/'([\w.-]+\/[\w.-]+)'/g)].map((m) => m[1]);
  assert.ok(markets.length >= 7, `only ${markets.length} marketplaces`);
  const added = new Set(plugins.map((p) => p.addMarketplace.replace('/plugin marketplace add ', '')));
  for (const repo of markets.slice(1)) assert.ok(added.has(repo), `no plugins from ${repo}`);
  // A plugin two marketplaces list shows once, from the first of them.
  const code = plugins.map((p) => p.url.toLowerCase().replace(/\/tree\/[^/]+/, ''));
  assert.equal(new Set(code).size, code.length);
});

test('hooks and settings have an install command, the JSON they add and a source link', async () => {
  const cfg = await read('claude-config.json');
  assert.ok(cfg.hooks.length > 40, `only ${cfg.hooks.length} hooks`);
  assert.ok(cfg.settings.length > 60, `only ${cfg.settings.length} settings`);
  for (const [kind, flag, list, cats] of [
    ['hooks', 'hook', cfg.hooks, cfg.hookCategories],
    ['settings', 'setting', cfg.settings, cfg.settingCategories],
  ]) {
    const known = new Set(cats.map((c) => c.slug));
    for (const e of list) {
      assert.equal(e.id, `${e.category}/${e.slug.slice(e.category.length + 2)}`, `${e.slug}: id`);
      assert.equal(e.install, `npx claude-code-templates@latest --${flag} ${e.id}`);
      assert.ok(e.url.startsWith(`https://github.com/davila7/claude-code-templates/blob/main/cli-tool/components/${kind}/`), `${e.slug}: url`);
      assert.ok(known.has(e.category) && e.desc, `${e.slug}: category and desc`);
      const config = JSON.parse(e.config);
      if (kind === 'hooks') assert.ok(e.events.length && Object.keys(config.hooks).length, `${e.slug}: events`);
      else assert.deepEqual(e.keys, Object.keys(config));
      // Example credentials stay placeholders.
      assert.doesNotMatch(e.config, /sk-[a-z0-9-]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[A-Z0-9]{16}/, `${e.slug}: secret`);
    }
    assert.equal(new Set(list.map((e) => e.slug)).size, list.length);
  }
});

test('agents and commands have an install command, a description and a source link', async () => {
  const cfg = await read('claude-config.json');
  assert.ok(cfg.agents.length > 300, `only ${cfg.agents.length} agents`);
  assert.ok(cfg.commands.length > 200, `only ${cfg.commands.length} commands`);
  for (const [kind, flag, list, cats] of [
    ['agents', 'agent', cfg.agents, cfg.agentCategories],
    ['commands', 'command', cfg.commands, cfg.commandCategories],
  ]) {
    const known = new Set(cats.map((c) => c.slug));
    for (const e of list) {
      assert.equal(e.slug, e.id.replaceAll('/', '--'), `${e.slug}: slug`);
      assert.equal(e.install, `npx claude-code-templates@latest --${flag} ${e.id}`);
      assert.equal(e.url, `https://github.com/davila7/claude-code-templates/blob/main/cli-tool/components/${kind}/${e.id}.md`);
      assert.ok(known.has(e.category), `${e.slug}: category`);
      // One readable line: no YAML markers, worked examples or cut-off lead-ins.
      assert.ok(e.desc.length >= 10 && e.desc.length <= 402, `${e.slug}: desc length`);
      assert.doesNotMatch(e.desc, /^[|>][+-]?$|<example>|\n|:$/, `${e.slug}: desc`);
      assert.ok(Array.isArray(e.tools), `${e.slug}: tools`);
      if (kind === 'commands') assert.match(e.usage, /^\/[\w.-]+( .+)?$/, `${e.slug}: usage`);
    }
    assert.equal(new Set(list.map((e) => e.slug)).size, list.length);
  }
});

test('hooks and settings keep the text of their scripts, and each has a page', async () => {
  const cfg = await read('claude-config.json');
  const pageSrc = async (kind) => readFile(new URL(`../src/pages/${kind}/[cat]/[name].astro`, import.meta.url), 'utf8');
  let shown = 0;
  for (const kind of ['hooks', 'settings']) {
    assert.match(await pageSrc(kind), new RegExp(`configEntryPaths\\('${kind}'\\)`), `${kind}: page route`);
    for (const e of cfg[kind]) {
      assert.ok(Array.isArray(e.files) && Array.isArray(e.scripts), `${e.slug}: files and scripts`);
      // The id is <category>/<name>, the two path segments of its page.
      assert.match(e.id, /^[a-z0-9-]+\/[a-z0-9._-]+$/, `${e.slug}: id`);
      for (const s of e.scripts) {
        assert.ok(e.files.includes(s.file), `${e.slug}: ${s.file} is one of its files`);
        assert.ok(typeof s.text === 'string' && s.text.length > 0 && s.text.length <= 30_000, `${e.slug}: ${s.file} text`);
        assert.doesNotMatch(s.text, /\0/, `${e.slug}: ${s.file} is text`);
        assert.doesNotMatch(s.text, /sk-[a-z0-9-]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[A-Z0-9]{16}/, `${e.slug}: ${s.file} secret`);
        shown++;
      }
      // HTML and other non-script files are listed by name only.
      assert.ok(e.scripts.every((s) => !/\.html?$/i.test(s.file)), `${e.slug}: only scripts`);
    }
  }
  assert.ok(shown >= 20, `only ${shown} scripts kept`);
  const scanner = cfg.hooks.find((e) => e.id === 'security/secret-scanner');
  assert.ok(scanner?.scripts.some((s) => s.file === 'secret-scanner.py'), 'secret-scanner.py is shown');
});
