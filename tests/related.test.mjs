// Related-prompt ranking used on detail pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relatedImages, relatedVideos, relatedTexts } from '../src/lib/related.ts';

test('relatedImages prefers shared category and model', () => {
  const current = { slug: 'a', title: 'Coffee product shot', model: 'Nano Banana', cats: ['product-brand'], likes: 10 };
  const pool = [
    current,
    { slug: 'b', title: 'Tea can on marble', model: 'Nano Banana', cats: ['product-brand'], likes: 2 },
    { slug: 'c', title: 'Poster for a festival', model: 'GPT Image', cats: ['poster'], likes: 99 },
    { slug: 'd', title: 'Coffee bag flat lay', model: 'Seedream 4.5', cats: ['product-brand'], likes: 50 },
  ];
  const got = relatedImages(current, pool, 2).map((x) => x.slug);
  // Same category: b (same model) ranks above d (higher likes but different model? wait likes 50 vs model boost)
  // score b: 5 + 3 + log10(3)/2 ≈ 8.2
  // score d: 5 + 0 + log10(51)/2 ≈ 5.85
  assert.deepEqual(got, ['b', 'd']);
  assert.ok(!got.includes('c'));
});

test('relatedVideos falls back to same model', () => {
  const current = { slug: 'a', title: 'City night drive', model: 'Seedance', cats: [], likes: 1 };
  const pool = [
    current,
    { slug: 'b', title: 'Ocean waves', model: 'Seedance', cats: ['nature'], likes: 0 },
    { slug: 'c', title: 'Unrelated', model: 'Grok Imagine', cats: ['other'], likes: 50 },
  ];
  const got = relatedVideos(current, pool, 1);
  assert.equal(got[0].slug, 'b');
});

test('relatedTexts prefers same type then model', () => {
  const current = { slug: 'a', title: 'API designer agent', model: 'Claude', type: 'agent', forDevs: true };
  const pool = [
    current,
    { slug: 'b', title: 'Code review agent', model: 'Claude', type: 'agent', forDevs: true },
    { slug: 'c', title: 'Friendly chat', model: 'Claude', type: 'text', forDevs: false },
    { slug: 'd', title: 'Deploy agent', model: 'ChatGPT', type: 'agent', forDevs: true },
  ];
  const got = relatedTexts(current, pool, 2).map((x) => x.slug);
  assert.equal(got[0], 'b');
  assert.ok(got.includes('d') || got.includes('c'));
});

test('relatedTexts ranks shared rare words, then topic and type, and leaves out near copies', () => {
  const p = (slug, title, extra = {}) => ({ slug, title, desc: '', model: 'Any model', type: 'text', forDevs: false, source: 's1', ...extra });
  const current = p('a', 'Kubernetes cluster troubleshooting');
  const pool = [
    current,
    p('copy', 'Kubernetes Cluster Troubleshooting #2'), // same collection, near copy: left out
    p('k8s', 'Kubernetes deployment helper'),
    p('both', 'Troubleshooting a Kubernetes cluster upgrade', { source: 's2' }),
    p('cake', 'Birthday cake recipe'),
    p('other', 'Kubernetes cluster troubleshooting', { source: 's3' }), // same title as a pick already: left out after the first
    p('kube2', 'Kubernetes notes'),
    ...Array.from({ length: 3 }, (_, i) => p(`f${i}`, `Filler ${i} gardening`)),
  ];
  const got = relatedTexts(current, pool, 3).map((x) => x.slug);
  assert.equal(got[0], 'both', 'shares the most words');
  assert.ok(!got.includes('copy'), 'near copy from the same collection');
  assert.ok(!got.includes('cake'));
  assert.equal(new Set(got).size, got.length);
});

test('relatedTexts on the real text prompts: sensible matches for known prompts, fast enough for the build', async () => {
  const { readFileSync } = await import('node:fs');
  const { topicOf } = await import('../src/lib/text-topics.mjs');
  const texts = JSON.parse(readFileSync('src/data/text-prompts.json', 'utf8'));
  const topics = new Map(texts.map((t) => [t.slug, topicOf(t)]));
  const top = (t) => topics.get(t.slug);
  const t0 = Date.now();
  for (const t of texts) assert.ok(relatedTexts(t, texts, 6, top).length === 6, `${t.slug}: six related`);
  assert.ok(Date.now() - t0 < 15_000, `took ${Date.now() - t0} ms`);
  const titlesFor = (pick) => relatedTexts(texts.find(pick), texts, 6, top).map((x) => x.title.toLowerCase());
  assert.ok(titlesFor((t) => t.title === 'Cover Letter').some((x) => x.includes('cover letter')));
  assert.ok(titlesFor((t) => t.title === 'Linux Terminal').some((x) => x.includes('terminal')));
  assert.ok(titlesFor((t) => /^SQL Pro agent/.test(t.title)).some((x) => /sql|database|postgres/.test(x)));
  assert.ok(titlesFor((t) => t.title === 'Travel Guide').some((x) => x.includes('travel')));
});
