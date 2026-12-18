// scripts/refresh-catalogs.mjs: a failing or shrinking catalog keeps its old file, and the summary says so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { refresh, summary, diffList, guard, CATALOGS } from '../scripts/refresh-catalogs.mjs';

const list = (n, prefix = 'x') => Array.from({ length: n }, (_, i) => ({ slug: `${prefix}${i}` }));
const catalog = { name: 'Fixture', script: 'fixture.mjs', files: ['a.json'], lists: [['Things', 'a.json', (d) => d.items]] };

async function withDir(run) {
  const dir = await mkdtemp(path.join(tmpdir(), 'catalogs-'));
  try {
    await writeFile(path.join(dir, 'a.json'), JSON.stringify({ items: list(10) }));
    return await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
const writes = (dir, data, code = 0, out = '') => async () => {
  if (data !== undefined) await writeFile(path.join(dir, 'a.json'), typeof data === 'string' ? data : JSON.stringify(data));
  return { code, out };
};
const items = async (dir) => JSON.parse(await readFile(path.join(dir, 'a.json'), 'utf8')).items.length;

test('a refresh that works is kept, with what it added and removed', () =>
  withDir(async (dir) => {
    const next = { items: [...list(9), { slug: 'new' }] };
    const r = await refresh(catalog, { dir, runScript: writes(dir, next) });
    assert.equal(r.status, 'updated');
    const [[label, d]] = r.diffs;
    assert.equal(label, 'Things');
    assert.deepEqual([d.before, d.after, d.added, d.removed], [10, 10, ['new'], ['x9']]);
    assert.equal(await items(dir), 10);
    assert.match(summary([r]), /\| Things \| 10 \| 10 \| \+1 \(`new`\) \| −1 \(`x9`\) \|/);
    assert.match(summary([r]), /Every catalog refreshed/);
  }));

test('a failing script keeps the old file and the summary says why', () =>
  withDir(async (dir) => {
    const r = await refresh(catalog, { dir, runScript: writes(dir, { items: [] }, 1, 'Error: 403 https://api.github.com/graphql\n    at get (x.mjs:1:1)') });
    assert.equal(r.status, 'failed');
    assert.equal(await items(dir), 10, 'old file restored');
    const md = summary([r]);
    assert.match(md, /Not refreshed/);
    assert.match(md, /Fixture: `fixture\.mjs` exited with 1: Error: 403 https:\/\/api\.github\.com\/graphql/);
  }));

test('broken JSON is refused', () =>
  withDir(async (dir) => {
    const r = await refresh(catalog, { dir, runScript: writes(dir, '{"items": [') });
    assert.equal(r.status, 'failed');
    assert.equal(await items(dir), 10);
  }));

test('a catalog that would lose more than 20% of its entries keeps the old file', () =>
  withDir(async (dir) => {
    const r = await refresh(catalog, { dir, runScript: writes(dir, { items: list(7) }) });
    assert.equal(r.status, 'kept');
    assert.match(r.reason, /Things: would lose 3 of 10 entries \(30%/);
    assert.equal(await items(dir), 10);
    assert.match(summary([r]), /\| Things \| 10 \| 10 \(kept\) \|/);
  }));

test('losing 20% exactly is allowed, an empty list never is', () => {
  assert.equal(guard([['T', diffList(list(10), list(8))]]), '');
  assert.match(guard([['T', diffList(list(10), [])]]), /no entries/);
});

test('every catalog names a script that exists and files in src/data', async () => {
  for (const c of CATALOGS) {
    await readFile(new URL(`../${c.script}`, import.meta.url));
    for (const [, file, pick] of c.lists) {
      assert.ok(c.files.includes(file));
      const data = JSON.parse(await readFile(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
      assert.ok(Array.isArray(pick(data)) && pick(data).length > 0, `${c.name}: ${file}`);
    }
  }
});

test('the weekly workflow refreshes these catalogs and puts the summary in the PR', async () => {
  const yml = await readFile(new URL('../.github/workflows/import-refresh.yml', import.meta.url), 'utf8');
  assert.match(yml, /npm run catalogs -- /);
  assert.match(yml, /body-path:/);
});
