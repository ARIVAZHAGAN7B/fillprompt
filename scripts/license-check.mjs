import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import parseSpdx from 'spdx-expression-parse';

const MANIFEST_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'license-manifest.json');
const CONCURRENCY = 5;
const MAX_RETRIES = 2;
const API = 'https://api.github.com';

function canonicalExpressionNode(node) {
  if (node.license) {
    return JSON.stringify({
      license: node.license,
      exception: node.exception || null,
    });
  }
  const terms = [canonicalExpressionNode(node.left), canonicalExpressionNode(node.right)].sort();
  return JSON.stringify({ operator: node.conjunction, terms });
}

export function normalizeSpdxExpression(expression) {
  if (typeof expression !== 'string' || !expression.trim()) {
    throw new TypeError('SPDX expression must be a non-empty string');
  }
  return canonicalExpressionNode(parseSpdx(expression.trim()));
}

export function extractSpdxDeclaration(text) {
  const declarations = [...text.matchAll(/^[ \t]*SPDX-License-Identifier:[ \t]*(\S(?:.*\S)?)[ \t]*$/gim)]
    .map((match) => match[1]);
  if (declarations.length !== 1) return null;
  return declarations[0];
}

export function identifySpdxFromLicenseTitle(text) {
  const head = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^#+\s*/, ''))
    .filter(Boolean)
    .slice(0, 5)
    .join(' ')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const titles = [
    ['creative commons attribution 4 0 international license', 'CC-BY-4.0'],
    ['creative commons attribution 4 0 international', 'CC-BY-4.0'],
    ['creative commons legal code cc0 1 0 universal', 'CC0-1.0'],
    ['cc0 1 0 universal', 'CC0-1.0'],
    ['mit license', 'MIT'],
    ['apache license version 2 0', 'Apache-2.0'],
    ['apache license 2 0', 'Apache-2.0'],
  ];
  return titles.find(([title]) => head === title || head.startsWith(`${title} `))?.[1] || null;
}

export function extractScopedReadmeLicense(text, scopeLabel) {
  if (!scopeLabel) return null;
  const labelPattern = new RegExp(`(^|[^\\p{L}\\p{N}])${scopeLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}\\p{N}]|$)`, 'iu');
  const ids = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (!labelPattern.test(line)) continue;
    for (const match of line.matchAll(/\[[^\]]+\]\((https?:\/\/[^)\s]+)\)/g)) {
      try {
        const url = new URL(match[1]);
        const host = url.hostname.toLowerCase();
        const pathname = url.pathname.replace(/\/+$/, '');
        if (host === 'creativecommons.org' && pathname === '/licenses/by/4.0') ids.add('CC-BY-4.0');
        if (host === 'creativecommons.org' && pathname === '/licenses/by-sa/4.0') ids.add('CC-BY-SA-4.0');
        if (host === 'creativecommons.org' && pathname === '/publicdomain/zero/1.0') ids.add('CC0-1.0');
      } catch {
        continue;
      }
    }
  }
  return ids.size === 1 ? [...ids][0] : null;
}

function decodeGitHubContent(content, encoding) {
  if (typeof content !== 'string') return '';
  if (encoding === 'base64') return Buffer.from(content.replace(/\s/g, ''), 'base64').toString('utf8');
  return content;
}

function responseBytes(body) {
  return Buffer.byteLength(body, 'utf8');
}

function retryDelay(response, attempt) {
  const retryAfter = Number(response.headers.get('retry-after'));
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(retryAfter * 1000, 30_000);
  const reset = Number(response.headers.get('x-ratelimit-reset'));
  if (response.headers.get('x-ratelimit-remaining') === '0' && Number.isFinite(reset)) {
    return Math.min(Math.max(0, reset * 1000 - Date.now()), 30_000);
  }
  return Math.min(1000 * (2 ** attempt), 10_000);
}

async function requestText(url, { fetchImpl, headers, metrics, sleepFn, retries = MAX_RETRIES }) {
  for (let attempt = 0; ; attempt++) {
    metrics.requests++;
    let response;
    try {
      response = await fetchImpl(url, { headers });
    } catch (error) {
      if (attempt < retries) {
        await sleepFn(Math.min(1000 * (2 ** attempt), 10_000));
        continue;
      }
      return { ok: false, status: 0, error: `network error: ${error.message}` };
    }

    const body = await response.text();
    metrics.bytes += responseBytes(body);
    const rateLimited = response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0';
    const retryable = response.status === 429 || (response.status >= 500 && response.status <= 599) || rateLimited;
    if (retryable && attempt < retries) {
      await sleepFn(retryDelay(response, attempt));
      continue;
    }
    return { ok: response.ok, status: response.status, body };
  }
}

function githubHeaders(token, accept = 'application/vnd.github+json') {
  return {
    Accept: accept,
    'User-Agent': 'fillprompt-license-check',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function detectLicense(source, options) {
  const { fetchImpl, token, metrics, sleepFn } = options;
  let url;
  let headers;
  if (source.detection === 'github-licensee') {
    url = `${API}/repos/${source.repository}/license`;
    headers = githubHeaders(token);
  } else if (source.detection === 'spdx-declaration' || source.detection === 'license-file' || source.detection === 'readme-license-link') {
    if (!source.evidencePath) {
      return { status: 'UNKNOWN', reason: `${source.detection} requires evidencePath` };
    }
    const encodedPath = source.evidencePath.split('/').map(encodeURIComponent).join('/');
    url = `${API}/repos/${source.repository}/contents/${encodedPath}`;
    headers = githubHeaders(token, 'application/vnd.github.raw+json');
  } else {
    return { status: 'UNKNOWN', reason: `unsupported detection strategy: ${source.detection}` };
  }

  const response = await requestText(url, { fetchImpl, headers, metrics, sleepFn });
  if (!response.ok) {
    const reason = response.status === 404 || response.status === 403
      ? 'repository or evidence is not accessible'
      : response.error || `GitHub API returned HTTP ${response.status}`;
    return { status: 'UNKNOWN', reason };
  }

  let detected;
  if (source.detection === 'github-licensee') {
    let licenseData;
    try {
      licenseData = JSON.parse(response.body);
    } catch {
      return { status: 'UNKNOWN', reason: 'GitHub returned invalid license metadata' };
    }
    detected = licenseData.license?.spdx_id;
    if (!detected || detected === 'NOASSERTION') {
      const text = decodeGitHubContent(licenseData.content, licenseData.encoding);
      detected = extractSpdxDeclaration(text) || identifySpdxFromLicenseTitle(text);
    }
    if (!detected || detected === 'NOASSERTION') return { status: 'UNKNOWN', reason: 'GitHub Licensee did not identify a repository license' };
  } else {
    detected = source.detection === 'readme-license-link'
      ? extractScopedReadmeLicense(response.body, source.scopeLabel)
      : extractSpdxDeclaration(response.body) || identifySpdxFromLicenseTitle(response.body);
    if (!detected) {
      return { status: 'UNKNOWN', reason: `no SPDX declaration, recognized title, or scoped license link in ${source.evidencePath}` };
    }
  }

  try {
    const same = normalizeSpdxExpression(detected) === normalizeSpdxExpression(source.expected);
    return same
      ? { status: 'VERIFIED', detected }
      : { status: 'CHANGED', detected, reason: 'detected SPDX expression differs from the manifest' };
  } catch (error) {
    return { status: 'UNKNOWN', reason: `unparseable SPDX expression: ${error.message}`, detected };
  }
}

function validateManifest(manifest) {
  if (manifest.version !== 1 || !Array.isArray(manifest.sources) || manifest.sources.length === 0) {
    throw new Error('license manifest must have version 1 and a non-empty sources array');
  }
  const ids = new Set();
  for (const source of manifest.sources) {
    if (!source.id || !source.repository || (!Array.isArray(source.scope) && !Array.isArray(source.checks))) {
      throw new Error(`invalid license manifest entry: ${JSON.stringify(source)}`);
    }
    if (ids.has(source.id)) throw new Error(`duplicate license manifest id: ${source.id}`);
    ids.add(source.id);
    const checks = source.checks || [source];
    if (!checks.length) throw new Error(`license manifest entry ${source.id} has no checks`);
    const checkIds = new Set();
    for (const check of checks) {
      if (!Array.isArray(check.scope) || !check.scope.length || !check.expected) {
        throw new Error(`invalid license check in ${source.id}: ${JSON.stringify(check)}`);
      }
      if (check.id && checkIds.has(check.id)) throw new Error(`duplicate check id ${check.id} in ${source.id}`);
      if (check.id) checkIds.add(check.id);
      normalizeSpdxExpression(check.expected);
    }
  }
}

async function mapConcurrent(items, limit, callback) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await callback(items[index]);
    }
  }));
  return results;
}

export async function checkManifest(manifest, {
  fetchImpl = globalThis.fetch,
  token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '',
  concurrency = CONCURRENCY,
  sleepFn = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  validateManifest(manifest);
  const started = performance.now();
  const metrics = { requests: 0, bytes: 0 };
  const options = { fetchImpl, token, metrics, sleepFn };
  const checks = manifest.sources.flatMap((source) => (source.checks || [source]).map((check) => ({
    ...source,
    ...check,
    id: source.checks ? `${source.id}:${check.id}` : source.id,
    sourceId: source.id,
    repository: source.repository,
  })));
  const results = await mapConcurrent(checks, concurrency, async (source) => ({
    id: source.id,
    sourceId: source.sourceId,
    repository: source.repository,
    expected: source.expected,
    ...(await detectLicense(source, options)),
  }));
  const summary = {
    verified: results.filter((result) => result.status === 'VERIFIED').length,
    changed: results.filter((result) => result.status === 'CHANGED').length,
    unknown: results.filter((result) => result.status === 'UNKNOWN').length,
    requests: metrics.requests,
    bytes: metrics.bytes,
    elapsedMs: Math.round(performance.now() - started),
  };
  return { ok: summary.changed === 0 && summary.unknown === 0, results, summary };
}

async function main() {
  const manifest = JSON.parse(await readFile(MANIFEST_PATH, 'utf8'));
  const report = await checkManifest(manifest);
  for (const result of report.results) {
    const detail = result.detected ? ` detected=${result.detected}` : '';
    const reason = result.reason ? ` (${result.reason})` : '';
    console.log(`${result.status.padEnd(8)} ${result.id} ${result.repository} expected=${result.expected}${detail}${reason}`);
  }
  const { verified, changed, unknown, requests, bytes, elapsedMs } = report.summary;
  console.log(`Summary: ${verified} verified, ${changed} changed, ${unknown} unknown; ${requests} requests, ${bytes} bytes, ${elapsedMs} ms`);
  if (!report.ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`license:check failed: ${error.message}`);
    process.exitCode = 1;
  });
}
