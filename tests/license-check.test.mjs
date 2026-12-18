import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  checkManifest,
  extractSpdxDeclaration,
  extractScopedReadmeLicense,
  identifySpdxFromLicenseTitle,
  normalizeSpdxExpression,
} from '../scripts/license-check.mjs';

const manifest = JSON.parse(readFileSync('scripts/license-manifest.json', 'utf8'));
const metadata = JSON.parse(readFileSync('src/data/meta.json', 'utf8'));
const promptSourceIds = new Set(
  ['image-prompts.json', 'video-prompts.json', 'text-prompts.json']
    .flatMap((file) => JSON.parse(readFileSync(`src/data/${file}`, 'utf8')).map((prompt) => prompt.source)),
);

const response = (body, status = 200, headers = {}) =>
  new Response(body, { status, headers: { 'content-type': 'application/json', ...headers } });
const licenseeResponse = (spdxId) =>
  response(JSON.stringify({ license: spdxId ? { spdx_id: spdxId } : { spdx_id: 'NOASSERTION' } }));
const declarationSource = (id, evidencePath, expected) => ({
  id,
  repository: 'example/licenses',
  expected,
  scope: [evidencePath],
  evidencePath,
  detection: 'spdx-declaration',
});

test('manifest covers the imported prompt sources and excludes non-prompt skills', () => {
  const ids = manifest.sources.map((source) => source.id).sort();
  const importedIds = Object.keys(metadata.sources).filter((id) => id !== 'anthropic').sort();
  assert.equal(manifest.sources.length, 53);
  assert.equal(manifest.sources.reduce((count, source) => count + (source.checks?.length || 1), 0), 54);
  assert.deepEqual(ids, importedIds);
  assert.deepEqual(ids, [...promptSourceIds].sort());
  for (const source of manifest.sources) {
    const repository = new URL(metadata.sources[source.id].url).pathname.split('/').filter(Boolean).slice(0, 2).join('/');
    assert.equal(source.repository, repository, `${source.id} repository`);
    assert.ok(source.scope?.length || source.checks?.every((check) => check.scope.length), `${source.id} has a content scope`);
  }
});

test('PatrickJS manifest scope matches top-level .mdc import files', () => {
  const patrickjs = manifest.sources.find((source) => source.id === 'patrickjs');
  assert.deepEqual(patrickjs.scope, ['rules/*.mdc']);
});

test('SPDX expressions compare semantically and reject unknown identifiers', () => {
  assert.equal(
    normalizeSpdxExpression('MIT OR Apache-2.0'),
    normalizeSpdxExpression('Apache-2.0 OR MIT'),
  );
  assert.notEqual(
    normalizeSpdxExpression('MIT OR Apache-2.0'),
    normalizeSpdxExpression('MIT AND Apache-2.0'),
  );
  assert.throws(() => normalizeSpdxExpression('MIT OR not-a-real-license'));
});

test('canonical license-title matching tolerates formatting but rejects body mentions', () => {
  assert.equal(
    identifySpdxFromLicenseTitle('\uFEFFCreative Commons Attribution 4.0 International License (CC BY 4.0)\nCopyright 2026'),
    'CC-BY-4.0',
  );
  assert.equal(
    identifySpdxFromLicenseTitle('Creative Commons Legal Code\nCC0 1.0 Universal'),
    'CC0-1.0',
  );
  assert.equal(identifySpdxFromLicenseTitle('This project mentions the MIT License in its README.'), null);
});

test('README-only SPDX declarations verify without matching arbitrary prose', async () => {
  const source = declarationSource('readme', 'README.md', 'CC-BY-4.0');
  const report = await checkManifest({ version: 1, sources: [source] }, {
    fetchImpl: async (url) => {
      assert.match(url, /contents\/README\.md$/);
      return new Response('# Project\n\nSPDX-License-Identifier: CC-BY-4.0\n');
    },
    sleepFn: async () => {},
  });
  assert.equal(extractSpdxDeclaration('This project mentions MIT in its README.'), null);
  assert.equal(report.ok, true);
  assert.equal(report.results[0].status, 'VERIFIED');
});

test('README license links are tied to an explicit imported content scope', async () => {
  const source = {
    id: 'readme-scope',
    repository: 'example/readme-scope',
    expected: 'CC-BY-4.0',
    scope: ['styles/*/style.json'],
    detection: 'readme-license-link',
    evidencePath: 'README.md',
    scopeLabel: '`style.json` prompt content',
  };
  const report = await checkManifest({ version: 1, sources: [source] }, {
    fetchImpl: async () => new Response('The `style.json` prompt content is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).'),
    sleepFn: async () => {},
  });
  assert.equal(report.results[0].status, 'VERIFIED');
  assert.equal(extractScopedReadmeLicense('The docs mention [MIT](https://example.com/license).', 'docs'), null);
});

test('dual-license declarations are parsed as SPDX expressions', async () => {
  const source = declarationSource('dual', 'README.md', 'Apache-2.0 OR MIT');
  const report = await checkManifest({ version: 1, sources: [source] }, {
    fetchImpl: async () => new Response('SPDX-License-Identifier: MIT OR Apache-2.0'),
    sleepFn: async () => {},
  });
  assert.equal(report.results[0].status, 'VERIFIED');
});

test('nested per-item scopes are checked independently', async () => {
  const sources = [
    declarationSource('skill-a', 'skills/a/LICENSE', 'MIT'),
    declarationSource('skill-b', 'skills/b/LICENSE', 'Apache-2.0'),
  ];
  const report = await checkManifest({ version: 1, sources }, {
    fetchImpl: async (url) => {
      if (url.endsWith('/skills/a/LICENSE')) return new Response('SPDX-License-Identifier: MIT');
      if (url.endsWith('/skills/b/LICENSE')) return new Response('SPDX-License-Identifier: Apache-2.0');
      throw new Error(`unexpected URL ${url}`);
    },
    sleepFn: async () => {},
  });
  assert.equal(report.ok, true);
  assert.deepEqual(report.results.map((result) => result.status), ['VERIFIED', 'VERIFIED']);
  assert.equal(report.summary.requests, 2);
});

test('Licensee NOASSERTION can use an exact canonical license title from its license file', async () => {
  const source = { id: 'cc-by', repository: 'example/cc-by', expected: 'CC-BY-4.0', scope: ['prompts/'], detection: 'github-licensee' };
  const content = Buffer.from('Creative Commons Attribution 4.0 International License (CC BY 4.0)\nCopyright 2026').toString('base64');
  const report = await checkManifest({ version: 1, sources: [source] }, {
    fetchImpl: async (url) => {
      assert.equal(url, 'https://api.github.com/repos/example/cc-by/license');
      return response(JSON.stringify({ license: { spdx_id: 'NOASSERTION' }, content, encoding: 'base64' }));
    },
    sleepFn: async () => {},
  });
  assert.equal(report.results[0].status, 'VERIFIED');
  assert.equal(report.results[0].detected, 'CC-BY-4.0');
});

test('a per-content license file can be checked separately from a dual-licensed repository', async () => {
  const source = {
    id: 'prompts-chat',
    repository: 'example/prompts-chat',
    expected: 'CC0-1.0',
    scope: ['prompts.csv'],
    detection: 'license-file',
    evidencePath: 'LICENSE-CC0',
  };
  const report = await checkManifest({ version: 1, sources: [source] }, {
    fetchImpl: async (url) => {
      assert.equal(url, 'https://api.github.com/repos/example/prompts-chat/contents/LICENSE-CC0');
      return new Response('Creative Commons Legal Code\nCC0 1.0 Universal');
    },
    sleepFn: async () => {},
  });
  assert.equal(report.results[0].status, 'VERIFIED');
});

test('Licensee metadata verifies exact SPDX IDs and flags a changed license', async () => {
  const sources = [
    { id: 'same', repository: 'example/same', expected: 'MIT', scope: ['prompts/'], detection: 'github-licensee' },
    { id: 'changed', repository: 'example/changed', expected: 'MIT', scope: ['prompts/'], detection: 'github-licensee' },
  ];
  const report = await checkManifest({ version: 1, sources }, {
    fetchImpl: async (url) => url.includes('/example/same/')
      ? licenseeResponse('MIT')
      : licenseeResponse('Apache-2.0'),
    sleepFn: async () => {},
  });
  assert.equal(report.ok, false);
  assert.deepEqual(report.results.map((result) => result.status), ['VERIFIED', 'CHANGED']);
});

test('deleted repositories and unrecognized licenses remain explicitly unknown', async () => {
  const sources = [
    { id: 'deleted', repository: 'example/deleted', expected: 'MIT', scope: ['prompts/'], detection: 'github-licensee' },
    { id: 'unrecognized', repository: 'example/unrecognized', expected: 'MIT', scope: ['prompts/'], detection: 'github-licensee' },
  ];
  const report = await checkManifest({ version: 1, sources }, {
    fetchImpl: async (url) => url.includes('/example/deleted/license')
      ? response('not found', 404)
      : licenseeResponse(null),
    sleepFn: async () => {},
  });
  assert.equal(report.ok, false);
  assert.deepEqual(report.results.map((result) => result.status), ['UNKNOWN', 'UNKNOWN']);
  assert.match(report.results[0].reason, /not accessible/);
  assert.match(report.results[1].reason, /did not identify/);
});

test('transient API failures retry and still expose request and byte measurements', async () => {
  const source = { id: 'retry', repository: 'example/retry', expected: 'MIT', scope: ['prompts/'], detection: 'github-licensee' };
  let calls = 0;
  const report = await checkManifest({ version: 1, sources: [source] }, {
    fetchImpl: async () => {
      calls++;
      return calls === 1 ? response('temporary failure', 503) : licenseeResponse('MIT');
    },
    sleepFn: async () => {},
  });
  assert.equal(report.ok, true);
  assert.equal(report.summary.requests, 2);
  assert.ok(report.summary.bytes > 0);
});

test('GitHub rate limits retry with a bounded Retry-After delay', async () => {
  const source = { id: 'rate-limit', repository: 'example/rate-limit', expected: 'MIT', scope: ['prompts/'], detection: 'github-licensee' };
  const delays = [];
  let calls = 0;
  const report = await checkManifest({ version: 1, sources: [source] }, {
    fetchImpl: async () => {
      calls++;
      return calls === 1
        ? response('rate limited', 403, { 'x-ratelimit-remaining': '0', 'retry-after': '2' })
        : licenseeResponse('MIT');
    },
    sleepFn: async (delay) => delays.push(delay),
  });
  assert.equal(report.ok, true);
  assert.equal(report.summary.requests, 2);
  assert.deepEqual(delays, [2000]);
});

test('exhausted transient failures are unknown and make the check fail', async () => {
  const source = { id: 'offline', repository: 'example/offline', expected: 'MIT', scope: ['prompts/'], detection: 'github-licensee' };
  const report = await checkManifest({ version: 1, sources: [source] }, {
    fetchImpl: async () => response('unavailable', 503),
    sleepFn: async () => {},
  });
  assert.equal(report.ok, false);
  assert.equal(report.results[0].status, 'UNKNOWN');
  assert.equal(report.summary.requests, 3);
});
