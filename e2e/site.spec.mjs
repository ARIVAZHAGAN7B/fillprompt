// The features a broken script would take down without any data test noticing.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const images = JSON.parse(readFileSync('src/data/image-prompts.json', 'utf8'));
// An image prompt with {argument name="…" default="…"} blanks, and its first blank.
const ARG = /\{argument name="([^"]+)" default="([^"]*)"\}/;
const withBlanks = images.find((p) => {
  const n = new Set([...p.prompt.matchAll(new RegExp(ARG, 'g'))].map((m) => m[0])).size;
  return n > 0 && n <= 12 && !/\[[A-Z][A-Z0-9 _/&-]{1,40}\]/.test(p.prompt);
});
const plugins = JSON.parse(readFileSync('src/data/plugins.json', 'utf8')).plugins;

/** What the page put on the clipboard. Headless Chromium keeps it, once the page may read it. */
const clipboard = (page) => page.evaluate(() => navigator.clipboard.readText());

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

test('search: typing a query shows results', async ({ page }) => {
  await page.goto('/search');
  await page.locator('#q').fill('coffee');
  await expect(page.locator('#res-i a').first()).toBeVisible();
  await expect(page).toHaveURL(/\?q=coffee/);
  await page.locator('#q').fill('statusline');
  await expect(page.locator('#res-x a[href^="/settings/statusline/"]').first()).toBeVisible();
});

test('search: a query with no results suggests other searches', async ({ page }) => {
  await page.goto('/search?q=qqzzxxnothing');
  await expect(page.locator('#status')).toContainText('No results for');
  await expect(page.locator('#suggest button').first()).toBeVisible();
  await expect(page.locator('#suggest a[href="/packs"]')).toBeVisible();
  // A suggestion runs its search.
  await page.locator('#suggest button').first().click();
  await expect(page.locator('#status')).not.toContainText('No results for');
});

test('fill-in fields change the prompt and what the copy button copies', async ({ page }) => {
  expect(withBlanks, 'an image prompt with {argument} blanks').toBeTruthy();
  await page.goto(`/prompt/${withBlanks.slug}`);
  const box = page.locator('.prompt-box').first();
  const field = box.locator('.var-list input').first();
  await expect(field).toBeVisible();
  await field.fill('ZEBRA-TEST-VALUE');
  await expect(box.locator('.out')).toContainText('ZEBRA-TEST-VALUE');
  await box.locator('button.copy').click();
  await expect(box.locator('button.copy')).not.toHaveText('Copy');
  const copied = await clipboard(page);
  expect(copied).toContain('ZEBRA-TEST-VALUE');
  expect(copied).not.toMatch(ARG);
});

test('CopyCommand on /plugins copies the install command', async ({ page }) => {
  await page.goto('/plugins');
  // The first plugin's row: its install command is the last copy box in it.
  const button = page.locator(`li[id="${plugins[0].slug}"] .copy-cmd button`).last();
  await expect(button).toHaveAttribute('data-cmd', plugins[0].install);
  await button.click();
  await expect.poll(() => clipboard(page)).toBe(plugins[0].install);
});

test.describe('on a small screen', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('the sidebar menu opens and closes', async ({ page }) => {
    await page.goto('/');
    const drawer = page.locator('#site-drawer');
    await expect(drawer).toBeHidden();
    await page.locator('#menu-open').click();
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('link', { name: /Images/ }).first()).toBeVisible();
    await page.locator('#menu-close').click();
    await expect(drawer).toBeHidden();
    // Escape closes it too.
    await page.locator('#menu-open').click();
    await expect(drawer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
  });
});

test('a missing page returns the 404 page', async ({ page }) => {
  const res = await page.goto('/prompt/no-such-prompt-anywhere');
  expect(res.status()).toBe(404);
  await expect(page.locator('h1')).toBeVisible();
  // The way back: home and search buttons.
  await expect(page.locator('main a[href="/search"]').first()).toBeVisible();
  await expect(page.locator('main a[href="/"]').first()).toBeVisible();
});

test('a hook page shows its install command and script', async ({ page }) => {
  await page.goto('/hooks/security/secret-scanner');
  await expect(page.locator('h1')).toHaveText('Secret Scanner');
  await expect(page.locator('figure figcaption')).toContainText('secret-scanner.py');
  await page.locator('.copy-cmd button').click();
  await expect.poll(() => clipboard(page)).toBe('npx claude-code-templates@latest --hook security/secret-scanner');
});
