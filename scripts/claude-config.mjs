// Collect Claude Code hooks, settings, agents and commands into src/data/claude-config.json.
// Source: davila7/claude-code-templates (MIT), cli-tool/components/{hooks,settings,agents,commands}.
// Hooks and settings keep their description, the JSON they add to settings.json, the files they ship
// beside it with the text of each script (so people can read it before they install it; never run),
// the command that installs them and a link to the source file. Agents and commands are
// Markdown files with front matter: each keeps its description, tools, model or argument hint, the
// install command and the link; the prompt itself stays in the source repository.
// Needs a GitHub token for the tree listing: GITHUB_TOKEN, else the one `gh auth token` prints.
// Usage: node scripts/claude-config.mjs
import { writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src', 'data', 'claude-config.json');
const TOKEN = process.env.GITHUB_TOKEN || execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
const REPO = 'davila7/claude-code-templates';
const BASE = 'cli-tool/components/';
const RAW = `https://raw.githubusercontent.com/${REPO}/main/`;
const BLOB = `https://github.com/${REPO}/blob/main/`;
const TREE = `https://github.com/${REPO}/tree/main/`;

// Categories that are about one company's service, not Claude Code itself.
const DROP_HOOK_CATS = new Set(['doordash']);
const DROP_COMMAND_CATS = new Set(['doordash']);

// Front matter of a Markdown file: simple `key: value` lines, values optionally quoted.
function frontMatter(md) {
  const m = md.replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const out = {};
  if (!m) return out;
  const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^([\w-]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    // A block scalar (| or >): the indented lines that follow, joined.
    if (/^[|>][+-]?$/.test(v)) {
      const block = [];
      while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || lines[i + 1].trim() === '')) block.push(lines[++i].trim());
      out[kv[1]] = block.join('\n').trim();
      continue;
    }
    if (/^".*"$/.test(v)) {
      try {
        v = JSON.parse(v);
      } catch {
        v = v.slice(1, -1);
      }
    } else if (/^'.*'$/.test(v)) v = v.slice(1, -1).replace(/''/g, "'");
    out[kv[1]] = v;
  }
  return out;
}
// A description without its worked examples, on one line and at most about 400 characters.
function cleanDesc(s) {
  let d = s.split(/<example>|\n\s*\n|\\n\\n|Examples?:/i)[0].replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim();
  // A lead-in to a list that was cut off ("…regression testing. Specifically:") goes too.
  if (d.endsWith(':') && /[.!?]\s/.test(d)) d = d.slice(0, d.search(/[.!?]\s[^.!?]*:$/) + 1);
  if (d.length > 400) d = d.slice(0, 400).replace(/\s+\S*$/, '') + '…';
  return d;
}
const splitList = (s) =>
  String(s)
    .replace(/^\[|\]$/g, '')
    .split(/,\s*/)
    .map((x) => x.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, json = true) {
  for (let attempt = 0; ; attempt++) {
    // The token goes only to the GitHub API host itself.
    const res = await fetch(url, { headers: new URL(url).hostname === 'api.github.com' ? { authorization: `bearer ${TOKEN}` } : {} });
    if (res.ok) return json ? res.json() : res.text();
    if (attempt >= 3) throw new Error(`${res.status} ${url}`);
    await sleep(2000 * (attempt + 1));
  }
}

const titleCase = (s) =>
  s
    .split('-')
    .map((w) => (/^(api|mcp|aws|ci|pr|tdd|ui|cli|json|ssh|llm|ai|glm|rpg|fps)$/i.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(' ')
    .replace(/^Agents Md\b/, 'AGENTS.md')
    .replace(/\bNpm\b/g, 'npm')
    .replace(/^Env File\b/, '.env File');
const catLabel = (s) =>
  ({ 'google-workspace': 'Google Workspace', 'nextjs-vercel': 'Next.js & Vercel', 'ai-specialists': 'AI specialists', 'data-ai': 'Data & AI', 'api-graphql': 'API & GraphQL', 'blockchain-web3': 'Blockchain & Web3', 'business-marketing': 'Business & marketing', 'devops-infrastructure': 'DevOps & infrastructure', 'ffmpeg-clip-team': 'FFmpeg clip team', 'mcp-dev-team': 'MCP dev team', 'ocr-extraction-team': 'OCR extraction team', 'ui-analysis': 'UI analysis', 'pre-tool': 'Before a tool runs', 'post-tool': 'After a tool runs', 'quality-gates': 'Quality gates', 'git-workflow': 'Git workflow', 'development-tools': 'Developer tools', mcp: 'MCP', api: 'API providers' })[s] ??
  titleCase(s);

// Secrets in examples are placeholders already; this keeps it that way if one ever slips in.
const SECRET = /(sk-[a-z0-9-]{16,}|ghp_[A-Za-z0-9]{20,}|xox[bap]-[A-Za-z0-9-]{10,}|AKIA[A-Z0-9]{16})/;

// Companion scripts kept as text: plain script files up to 30 KB. Anything else (HTML, images, big
// bundles) is listed by name only and read on GitHub.
const SCRIPT_EXT = /\.(py|sh|bash|zsh|fish|js|mjs|cjs|ts|rb|pl|ps1)$/i;
const SCRIPT_MAX = 30_000;
async function scriptText(file, size) {
  if (!SCRIPT_EXT.test(file) || size > SCRIPT_MAX) return;
  const text = await get(RAW + file, false);
  if (text.length > SCRIPT_MAX || text.includes('\0') || SECRET.test(text)) return;
  return text.replace(/\r\n/g, '\n');
}

async function main() {
  const { tree } = await get(`https://api.github.com/repos/${REPO}/git/trees/main?recursive=1`);
  const blobs = tree.filter((f) => f.type === 'blob' && f.path.startsWith(BASE));
  const files = blobs.map((f) => f.path);
  const sizeOf = new Map(blobs.map((f) => [f.path, f.size ?? 0]));

  const out = { source: REPO, license: 'MIT', hooks: [], settings: [] };
  for (const kind of ['hooks', 'settings']) {
    const re = new RegExp(`^${BASE}${kind}/([^/]+)/([^/]+)\\.json$`);
    const entries = files.map((f) => [f, f.match(re)]).filter(([, m]) => m);
    for (const [file, [, cat, name]] of entries) {
      if (kind === 'hooks' && DROP_HOOK_CATS.has(cat)) continue;
      const raw = await get(RAW + file, false);
      if (SECRET.test(raw)) {
        console.warn(`skip ${file}: looks like it holds a secret`);
        continue;
      }
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        console.warn(`skip ${file}: not JSON`);
        continue;
      }
      const { description = '', ...config } = data;
      if (!description.trim()) continue;
      // Scripts shipped beside the JSON: <name>.py / <name>.sh, or a folder named after it.
      const dir = `${BASE}${kind}/${cat}/`;
      const extras = files
        .filter((f) => f.startsWith(dir) && f !== file && (f.slice(dir.length).startsWith(`${name}.`) || f.slice(dir.length).startsWith(`${name}/`)))
        .map((f) => f.slice(dir.length));
      const scripts = [];
      for (const rel of extras) {
        const text = await scriptText(dir + rel, sizeOf.get(dir + rel));
        if (text !== undefined) scripts.push({ file: rel, text });
      }
      const entry = {
        slug: `${cat}--${name}`,
        name: titleCase(name),
        id: `${cat}/${name}`,
        category: cat,
        desc: description.trim().replace(/\s+/g, ' '),
        install: `npx claude-code-templates@latest --${kind === 'hooks' ? 'hook' : 'setting'} ${cat}/${name}`,
        url: BLOB + file,
        files: extras,
        scripts,
        config: JSON.stringify(config, null, 2),
      };
      if (kind === 'hooks') {
        const hooks = config.hooks || {};
        entry.events = Object.keys(hooks);
        entry.matchers = [...new Set(Object.values(hooks).flat().map((h) => h?.matcher).filter(Boolean))];
      } else {
        entry.keys = Object.keys(config);
      }
      out[kind].push(entry);
    }
    out[kind].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  }
  const cats = (list) =>
    [...new Set(list.map((e) => e.category))].sort().map((slug) => ({ slug, label: catLabel(slug), count: list.filter((e) => e.category === slug).length }));
  for (const kind of ['agents', 'commands']) {
    // <category>/<name>.md, or <category>/<group>/<name>.md (Google Workspace personas and recipes).
    const re = new RegExp(`^${BASE}${kind}/([^/]+)/((?:[^/]+/)?[^/]+)\\.md$`);
    const entries = files.map((f) => [f, f.match(re)]).filter(([, m]) => m && !/(^|\/)README$/i.test(m[2]));
    const list = (out[kind] = []);
    for (const [file, [, cat, rel]] of entries) {
      const name = rel.split('/').pop();
      if (kind === 'commands' && DROP_COMMAND_CATS.has(cat)) continue;
      const fm = frontMatter(await get(RAW + file, false));
      const desc = cleanDesc(fm.description || '');
      if (!desc) {
        console.warn(`skip ${file}: no description`);
        continue;
      }
      const hint = (fm['argument-hint'] || '').trim();
      list.push({
        slug: `${cat}--${rel.replaceAll('/', '--')}`,
        name: titleCase(name),
        id: `${cat}/${rel}`,
        category: cat,
        desc,
        install: `npx claude-code-templates@latest --${kind === 'agents' ? 'agent' : 'command'} ${cat}/${rel}`,
        url: BLOB + file,
        tools: splitList(fm.tools || fm['allowed-tools'] || ''),
        ...(kind === 'agents' ? { model: (fm.model || '').trim() } : { usage: hint ? `/${name} ${hint}` : `/${name}` }),
      });
    }
    list.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  }
  out.hookCategories = cats(out.hooks);
  out.settingCategories = cats(out.settings);
  out.agentCategories = cats(out.agents);
  out.commandCategories = cats(out.commands);
  out.tree = TREE + BASE;
  await writeFile(OUT, JSON.stringify(out, null, 1) + '\n');
  console.log(
    `${out.hooks.length} hooks, ${out.settings.length} settings, ${out.agents.length} agents in ${out.agentCategories.length} categories, ${out.commands.length} commands in ${out.commandCategories.length} categories -> ${path.relative(ROOT, OUT)}`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
