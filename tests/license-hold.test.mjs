import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkManifest } from '../scripts/license-check.mjs';
import { reportLicenseHolds } from '../scripts/license-hold-issues.mjs';
import { parseHeldSourceIds, retainHeldRows } from '../scripts/license-holds.mjs';
import { runImportRefresh } from '../scripts/import-refresh.mjs';

const jsonResponse = (data, status = 200) =>
  new Response(data === null ? '' : JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const licenseResponse = (spdxId) =>
  jsonResponse({ license: { spdx_id: spdxId } });

test('changed and unknown sources retain last-good rows while verified sources refresh', async () => {
  const manifest = {
    version: 1,
    sources: [
      { id: 'changed', repository: 'example/changed', expected: 'MIT', scope: ['prompts/'], detection: 'github-licensee' },
      { id: 'unknown', repository: 'example/unknown', expected: 'MIT', scope: ['prompts/'], detection: 'github-licensee' },
      { id: 'verified', repository: 'example/verified', expected: 'MIT', scope: ['prompts/'], detection: 'github-licensee' },
    ],
  };
  const lastGood = [
    { slug: 'changed-last-good', source: 'changed', prompt: 'old changed prompt' },
    { slug: 'unknown-last-good', source: 'unknown', prompt: 'old unknown prompt' },
    { slug: 'verified-last-good', source: 'verified', prompt: 'old verified prompt' },
  ];
  const imported = [
    { slug: 'changed-new', source: 'changed', prompt: 'new changed prompt' },
    { slug: 'unknown-new', source: 'unknown', prompt: 'new unknown prompt' },
    { slug: 'verified-new', source: 'verified', prompt: 'new verified prompt' },
  ];
  let calls = 0;
  let reported;
  let refreshed;
  const result = await runImportRefresh({
    manifest,
    repository: 'owner/site',
    check: (fixture) => checkManifest(fixture, {
      fetchImpl: async (url) => {
        if (url.includes('/example/changed/')) return licenseResponse('Apache-2.0');
        if (url.includes('/example/unknown/')) {
          calls++;
          return jsonResponse({ message: 'temporarily unavailable' }, 503);
        }
        return licenseResponse('MIT');
      },
      sleepFn: async () => {},
    }),
    reportHolds: async (results, options) => {
      reported = { results, options };
      return [...new Set(results.map((item) => item.sourceId))]
        .map((sourceId) => ({ sourceId, issueNumber: sourceId === 'changed' ? 10 : 11, action: 'created' }));
    },
    importSources: async (heldSourceIds) => {
      refreshed = heldSourceIds;
      return retainHeldRows(imported, lastGood, new Set(heldSourceIds));
    },
  });

  assert.equal(calls, 3);
  assert.deepEqual(result.heldSourceIds, ['changed', 'unknown']);
  assert.equal(result.verified, 1);
  assert.deepEqual(reported.options, { repository: 'owner/site' });
  assert.deepEqual(reported.results.map((item) => item.status), ['CHANGED', 'UNKNOWN']);
  assert.deepEqual(refreshed, ['changed', 'unknown']);
  assert.deepEqual(retainHeldRows(imported, lastGood, new Set(refreshed)), [
    imported[2],
    lastGood[0],
    lastGood[1],
  ]);
});

test('hold IDs are validated before the importer can refresh', () => {
  assert.deepEqual([...parseHeldSourceIds('["changed","unknown"]')], ['changed', 'unknown']);
  assert.throws(() => parseHeldSourceIds('{"source":"changed"}'), /JSON array/);
  assert.throws(() => parseHeldSourceIds('["../other"]'), /source IDs/);
});

test('issue reporting creates one marked issue and is idempotent on a repeated hold', async () => {
  const issues = [];
  const labels = new Set();
  const calls = [];
  let nextNumber = 20;
  const fetchImpl = async (url, options = {}) => {
    const parsed = new URL(url);
    const route = parsed.pathname;
    const method = options.method || 'GET';
    calls.push(`${method} ${route}`);
    if (route.endsWith('/labels/license-hold') && method === 'GET') {
      return labels.has('license-hold')
        ? jsonResponse({ name: 'license-hold' })
        : jsonResponse({ message: 'Not Found' }, 404);
    }
    if (route.endsWith('/labels') && method === 'POST') {
      labels.add(JSON.parse(options.body).name);
      return jsonResponse({ name: 'license-hold' }, 201);
    }
    if (route.endsWith('/issues') && method === 'GET') return jsonResponse(issues);
    if (route.endsWith('/issues') && method === 'POST') {
      const payload = JSON.parse(options.body);
      const issue = { ...payload, number: nextNumber++, state: 'open' };
      issues.push(issue);
      return jsonResponse(issue, 201);
    }
    throw new Error(`Unexpected request: ${method} ${url}`);
  };
  const results = [{
    id: 'changed',
    sourceId: 'changed',
    repository: 'example/changed',
    expected: 'MIT',
    detected: 'Apache-2.0',
    status: 'CHANGED',
    reason: 'detected SPDX expression differs from the manifest',
  }];
  const options = { repository: 'owner/site', token: 'test-token', fetchImpl };
  const first = await reportLicenseHolds(results, options);
  const second = await reportLicenseHolds(results, options);

  assert.deepEqual(first.map((item) => item.action), ['created']);
  assert.deepEqual(second.map((item) => item.action), ['unchanged']);
  assert.equal(issues.length, 1);
  assert.match(issues[0].body, /fillprompt-license-hold:v1 source=changed/);
  assert.equal(calls.filter((call) => call === 'POST /repos/owner/site/issues').length, 1);
});

test('a later hold reopens its issue and preserves labels', async () => {
  const marker = '<!-- fillprompt-license-hold:v1 source=changed -->';
  let patched;
  const fetchImpl = async (url, options = {}) => {
    const parsed = new URL(url);
    const route = parsed.pathname;
    const method = options.method || 'GET';
    if (route.endsWith('/labels/license-hold')) return jsonResponse({ name: 'license-hold' });
    if (route.endsWith('/issues') && method === 'GET') {
      return jsonResponse([{
        number: 31,
        title: 'Old title',
        body: marker,
        state: 'closed',
        labels: [{ name: 'triaged' }, { name: 'license-hold' }],
      }]);
    }
    if (route.endsWith('/issues/31') && method === 'PATCH') {
      patched = JSON.parse(options.body);
      return jsonResponse({ ...patched, number: 31 });
    }
    throw new Error(`Unexpected request: ${method} ${url}`);
  };
  const outcomes = await reportLicenseHolds([{
    id: 'changed',
    sourceId: 'changed',
    repository: 'example/changed',
    expected: 'MIT',
    detected: 'Apache-2.0',
    status: 'CHANGED',
    reason: 'license differs',
  }], { repository: 'owner/site', token: 'test-token', fetchImpl });
  assert.deepEqual(outcomes.map((item) => item.action), ['updated']);
  assert.deepEqual(patched.labels, ['triaged', 'license-hold']);
  assert.equal(patched.state, 'open');
});

test('issue-reporting failure blocks the importer and is not reported as success', async () => {
  let imported = false;
  await assert.rejects(runImportRefresh({
    manifest: { version: 1, sources: [] },
    check: async () => ({
      results: [{ sourceId: 'unknown', id: 'unknown', status: 'UNKNOWN' }],
    }),
    reportHolds: async () => {
      throw new Error('issue write denied');
    },
    importSources: async () => {
      imported = true;
    },
  }), /issue write denied/);
  assert.equal(imported, false);
});

test('missing issue confirmation blocks the importer', async () => {
  let imported = false;
  await assert.rejects(runImportRefresh({
    manifest: { version: 1, sources: [] },
    check: async () => ({
      results: [{ sourceId: 'unknown', id: 'unknown', status: 'UNKNOWN' }],
    }),
    reportHolds: async () => [],
    importSources: async () => {
      imported = true;
    },
  }), /not confirmed/);
  assert.equal(imported, false);
});

test('a failed preflight without per-source results blocks every refresh', async () => {
  let imported = false;
  await assert.rejects(runImportRefresh({
    manifest: { version: 1, sources: [] },
    check: async () => ({ ok: false, results: [] }),
    importSources: async () => {
      imported = true;
    },
  }), /without source-level results/);
  assert.equal(imported, false);
});

test('a clean preflight refreshes all sources without issue writes', async () => {
  let reported = false;
  let imported;
  await runImportRefresh({
    manifest: { version: 1, sources: [] },
    check: async () => ({
      ok: true,
      results: [{ sourceId: 'verified', id: 'verified', status: 'VERIFIED' }],
    }),
    reportHolds: async () => {
      reported = true;
      return [];
    },
    importSources: async (heldSourceIds) => {
      imported = heldSourceIds;
    },
  });
  assert.equal(reported, false);
  assert.deepEqual(imported, []);
});
