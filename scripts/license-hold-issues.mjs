const LABEL = 'license-hold';
const API = 'https://api.github.com';

class GitHubApiError extends Error {
  constructor(status, message) {
    super(`GitHub API returned HTTP ${status}: ${message}`);
    this.status = status;
  }
}

async function request(fetchImpl, url, token, { method = 'GET', body } = {}) {
  const response = await fetchImpl(url, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'fillprompt-license-hold-reporter',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    throw new GitHubApiError(response.status, data?.message || text || 'empty response');
  }
  return data;
}

function safeText(value) {
  return String(value ?? 'not available').replace(/[\r\n`]/g, ' ');
}

function sourceGroups(results) {
  const groups = new Map();
  for (const result of results) {
    if (!result.sourceId || !['CHANGED', 'UNKNOWN'].includes(result.status)) continue;
    const group = groups.get(result.sourceId) || [];
    group.push(result);
    groups.set(result.sourceId, group);
  }
  return groups;
}

function marker(sourceId) {
  return `<!-- fillprompt-license-hold:v1 source=${sourceId} -->`;
}

function issueBody(sourceId, results) {
  const repository = safeText(results[0].repository);
  const details = results.map((result) => [
    `- Check \`${safeText(result.id)}\`: **${safeText(result.status)}**`,
    `  - Expected: \`${safeText(result.expected)}\``,
    `  - Detected: \`${safeText(result.detected)}\``,
    `  - Reason: ${safeText(result.reason)}`,
  ].join('\n')).join('\n');
  return [
    marker(sourceId),
    `The weekly import is holding prompt source \`${safeText(sourceId)}\` from \`${repository}\` because license verification changed or could not be completed.`,
    '',
    'The refresh keeps the last-good prompt rows for this source and skips its newly fetched rows until the license is reviewed.',
    '',
    details,
  ].join('\n');
}

async function ensureLabel(fetchImpl, repository, token, apiBase) {
  const endpoint = `${apiBase}/repos/${repository}/labels/${LABEL}`;
  try {
    await request(fetchImpl, endpoint, token);
  } catch (error) {
    if (!(error instanceof GitHubApiError) || error.status !== 404) throw error;
    await request(fetchImpl, `${apiBase}/repos/${repository}/labels`, token, {
      method: 'POST',
      body: {
        name: LABEL,
        color: 'b60205',
        description: 'Prompt source held by license preflight',
      },
    });
  }
}

async function listHoldIssues(fetchImpl, repository, token, apiBase) {
  const issues = [];
  for (let page = 1; ; page++) {
    const url = new URL(`${apiBase}/repos/${repository}/issues`);
    url.search = new URLSearchParams({ state: 'all', per_page: '100', page: String(page) });
    const batch = await request(fetchImpl, url, token);
    if (!Array.isArray(batch)) throw new Error('GitHub returned an invalid license-hold issue list');
    issues.push(...batch.filter((item) => !item.pull_request));
    if (batch.length < 100) return issues;
  }
}

export async function reportLicenseHolds(results, {
  repository = process.env.GITHUB_REPOSITORY || '',
  token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '',
  apiBase = process.env.GITHUB_API_URL || API,
  fetchImpl = globalThis.fetch,
} = {}) {
  const groups = sourceGroups(results);
  if (!groups.size) return [];
  if (!/^[^/]+\/[^/]+$/.test(repository)) {
    throw new Error('GITHUB_REPOSITORY must be set to owner/repository when reporting license holds');
  }
  if (!token) throw new Error('GITHUB_TOKEN or GH_TOKEN is required to report license holds');

  const encodedRepo = repository.split('/').map(encodeURIComponent).join('/');
  const base = apiBase.replace(/\/+$/, '');
  await ensureLabel(fetchImpl, encodedRepo, token, base);
  const issues = await listHoldIssues(fetchImpl, encodedRepo, token, base);
  const outcomes = [];

  for (const [sourceId, sourceResults] of groups) {
    const issueMarker = marker(sourceId);
    const title = `License hold: ${sourceId}`;
    const body = issueBody(sourceId, sourceResults);
    const existing = issues.find((issue) => issue.body?.includes(issueMarker));
    if (!existing) {
      const created = await request(fetchImpl, `${base}/repos/${encodedRepo}/issues`, token, {
        method: 'POST',
        body: { title, body, labels: [LABEL] },
      });
      if (!Number.isInteger(created?.number) || created.number < 1 || !created.body?.includes(issueMarker)) {
        throw new Error(`GitHub did not confirm a license-hold issue for ${sourceId}`);
      }
      outcomes.push({ sourceId, issueNumber: created.number, action: 'created' });
      continue;
    }

    if (existing.title === title && existing.body === body && existing.state === 'open') {
      outcomes.push({ sourceId, issueNumber: existing.number, action: 'unchanged' });
      continue;
    }
    const labels = [...new Set([
      ...(existing.labels || []).map((label) => typeof label === 'string' ? label : label.name),
      LABEL,
    ])];
    const updated = await request(fetchImpl, `${base}/repos/${encodedRepo}/issues/${existing.number}`, token, {
      method: 'PATCH',
      body: { title, body, labels, state: 'open' },
    });
    if (updated?.number !== existing.number || updated.body !== body || updated.state !== 'open') {
      throw new Error(`GitHub did not confirm updating the license-hold issue for ${sourceId}`);
    }
    outcomes.push({ sourceId, issueNumber: updated.number, action: 'updated' });
  }
  return outcomes;
}
