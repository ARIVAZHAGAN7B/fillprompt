// Refresh the catalogs the prompt import does not cover: MCP servers and plugins (npm run tools),
// Claude Code hooks, settings, agents and commands (npm run claude-config) and website templates
// (npm run templates). Used by the weekly Import refresh workflow.
// - One failing catalog does not stop the others: its old files are kept and the reason is reported.
// - Bad upstream data is caught: a catalog that would lose more than 20% of the entries of any of its
//   lists keeps its old files.
// - Writes a Markdown summary (entries added and removed per list, and what failed) to the file given as
//   the first argument, or prints it.
// Usage: node scripts/refresh-catalogs.mjs [summary.md]
import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'src', 'data');

/** Largest share of a list's entries a refresh may drop before it is refused. */
export const MAX_LOSS = 0.2;
/** A catalog script that runs longer than this is stopped and counts as failed (CATALOG_TIMEOUT_MS). */
const TIMEOUT_MS = Number(process.env.CATALOG_TIMEOUT_MS) || 15 * 60_000;

/** Each catalog: the script that rebuilds it, its files, and the lists in them (with each entry's key). */
export const CATALOGS = [
  {
    name: 'MCP servers and plugins',
    script: 'scripts/tools.mjs',
    files: ['mcp-servers.json', 'plugins.json'],
    lists: [
      ['MCP servers', 'mcp-servers.json', (d) => d.servers],
      ['Plugins', 'plugins.json', (d) => d.plugins],
    ],
  },
  {
    name: 'Claude Code hooks, settings, agents and commands',
    script: 'scripts/claude-config.mjs',
    files: ['claude-config.json'],
    lists: ['hooks', 'settings', 'agents', 'commands'].map((k) => [k[0].toUpperCase() + k.slice(1), 'claude-config.json', (d) => d[k]]),
  },
  {
    name: 'Website templates',
    script: 'scripts/templates.mjs',
    files: ['templates.json'],
    lists: [['Templates', 'templates.json', (d) => d]],
  },
];

const keyOf = (x) => x.slug ?? x.url ?? JSON.stringify(x);

/** Added and removed keys between two versions of one list. */
export function diffList(before = [], after = []) {
  const old = new Set(before.map(keyOf));
  const now = new Set(after.map(keyOf));
  return {
    before: old.size,
    after: now.size,
    added: [...now].filter((k) => !old.has(k)),
    removed: [...old].filter((k) => !now.has(k)),
  };
}

/** Why a refresh must be refused, or '' when it may be kept. */
export function guard(diffs) {
  for (const [label, d] of diffs) {
    if (!d.after) return `${label}: the new data has no entries`;
    if (d.before && d.removed.length / d.before > MAX_LOSS) {
      return `${label}: would lose ${d.removed.length} of ${d.before} entries (${Math.round((100 * d.removed.length) / d.before)}%, more than ${MAX_LOSS * 100}%)`;
    }
  }
  return '';
}

function run(script) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const timer = setTimeout(() => {
      out += `\nstopped after ${Math.round(TIMEOUT_MS / 60_000)} min`;
      child.kill('SIGKILL');
    }, TIMEOUT_MS);
    const keep = (b) => {
      process.stdout.write(b);
      out = (out + b).slice(-4000);
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, out });
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      resolve({ code: 1, out: String(e) });
    });
  });
}

/** The last useful line of a failed run's output, for the PR body. */
const lastError = (out) =>
  out
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => !/^at |^Node\.js v\d/.test(l))
    .slice(-2)
    .join(' ')
    .slice(0, 300) || 'no output';

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** Refresh one catalog; restores its files on failure. `runScript` is replaceable for tests. */
export async function refresh(catalog, { dir = DATA, runScript = run } = {}) {
  const saved = Object.fromEntries(await Promise.all(catalog.files.map(async (f) => [f, await readFile(path.join(dir, f), 'utf8')])));
  const restore = () => Promise.all(Object.entries(saved).map(([f, text]) => writeFile(path.join(dir, f), text)));
  const { code, out } = await runScript(catalog.script);
  if (code !== 0) {
    await restore();
    return { name: catalog.name, status: 'failed', reason: `\`${catalog.script}\` exited with ${code}: ${lastError(out)}` };
  }
  const diffs = [];
  for (const [label, file, pick] of catalog.lists) {
    const after = parse(await readFile(path.join(dir, file), 'utf8'));
    if (!after || !Array.isArray(pick(after))) {
      await restore();
      return { name: catalog.name, status: 'failed', reason: `${file} is not valid catalog JSON` };
    }
    diffs.push([label, diffList(pick(parse(saved[file])), pick(after))]);
  }
  const refused = guard(diffs);
  if (refused) {
    await restore();
    return { name: catalog.name, status: 'kept', reason: refused, diffs };
  }
  return { name: catalog.name, status: 'updated', diffs };
}

const sample = (keys) => (keys.length ? ` (${keys.slice(0, 5).map((k) => `\`${k}\``).join(', ')}${keys.length > 5 ? ', …' : ''})` : '');

export function summary(results) {
  const lines = ['### Other catalogs', ''];
  const rows = results.flatMap((r) =>
    (r.diffs || []).map(([label, d]) => {
      const after = r.status === 'updated' ? d.after : `${d.before} (kept)`;
      return `| ${label} | ${d.before} | ${after} | +${d.added.length}${sample(d.added)} | −${d.removed.length}${sample(d.removed)} |`;
    }),
  );
  if (rows.length) lines.push('| List | Before | After | Added | Removed |', '|---|---:|---:|---:|---:|', ...rows);
  const problems = results.filter((r) => r.status !== 'updated');
  lines.push('');
  if (problems.length) {
    lines.push('**Not refreshed (old files kept):**', '');
    for (const r of problems) lines.push(`- ${r.name}: ${r.reason}`);
  } else {
    lines.push('Every catalog refreshed.');
  }
  return lines.join('\n') + '\n';
}

async function main() {
  const results = [];
  for (const c of CATALOGS) {
    console.log(`\n== ${c.name}`);
    const r = await refresh(c);
    console.log(`== ${c.name}: ${r.status}${r.reason ? ` (${r.reason})` : ''}`);
    results.push(r);
  }
  const md = summary(results);
  if (process.argv[2]) await writeFile(process.argv[2], md);
  else console.log('\n' + md);
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isCli) await main();
