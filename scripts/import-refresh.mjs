import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkManifest } from './license-check.mjs';
import { reportLicenseHolds } from './license-hold-issues.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST_PATH = path.join(ROOT, 'scripts', 'license-manifest.json');
const IMPORT_PATH = path.join(ROOT, 'scripts', 'import.mjs');

function runImporter(heldSourceIds) {
  execFileSync(process.execPath, [IMPORT_PATH, '--fetch'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: {
      ...process.env,
      FILLPROMPT_LICENSE_HOLD_SOURCES: JSON.stringify(heldSourceIds),
    },
  });
}

export async function runImportRefresh({
  manifest,
  check = checkManifest,
  reportHolds = reportLicenseHolds,
  importSources = runImporter,
  repository = process.env.GITHUB_REPOSITORY || '',
} = {}) {
  if (!manifest) manifest = JSON.parse(await readFile(MANIFEST_PATH, 'utf8'));
  const report = await check(manifest);
  if (!Array.isArray(report?.results)) throw new Error('License preflight returned no result list');
  const invalid = report.results.find((result) => !result.sourceId || !['VERIFIED', 'CHANGED', 'UNKNOWN'].includes(result.status));
  if (invalid) throw new Error(`License preflight returned an invalid result: ${JSON.stringify(invalid)}`);

  const heldResults = report.results.filter((result) => result.status !== 'VERIFIED');
  if (report.results.length === 0 || (report.ok === false && heldResults.length === 0)) {
    throw new Error('License preflight failed without source-level results; refusing to refresh any source');
  }
  const heldSourceIds = [...new Set(heldResults.map((result) => result.sourceId))];

  if (heldSourceIds.length) {
    const outcomes = await reportHolds(heldResults, { repository });
    const confirmed = new Set((outcomes || [])
      .filter((outcome) =>
        Number.isInteger(outcome.issueNumber)
        && outcome.issueNumber > 0
        && ['created', 'updated', 'unchanged'].includes(outcome.action),
      )
      .map((outcome) => outcome.sourceId));
    const missing = heldSourceIds.filter((sourceId) => !confirmed.has(sourceId));
    if (missing.length) {
      throw new Error(`Issue reporting was not confirmed for held source(s): ${missing.join(', ')}`);
    }
    for (const outcome of outcomes) {
      console.log(`License hold issue ${outcome.action}: ${outcome.sourceId} (#${outcome.issueNumber})`);
    }
  }

  await importSources(heldSourceIds);
  return { heldResults, heldSourceIds, verified: report.results.length - heldResults.length };
}

async function main() {
  const result = await runImportRefresh();
  console.log(`Import refresh complete: ${result.verified} checks verified; ${result.heldSourceIds.length} source(s) held.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`import:refresh failed: ${error.message}`);
    process.exitCode = 1;
  });
}
