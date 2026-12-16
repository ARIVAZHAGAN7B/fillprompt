// One flat list of every tool the site lists — MCP servers, Claude Code plugins, hooks, settings, agents,
// commands and community agent skills — with the fillprompt page that shows each one.
// Shared by the site search (src/pages/search/[kind].json.ts) and the MCP server's search_tools
// (scripts/mcp-catalog.mjs), so both always point at the same pages.
// Plain JS so Node scripts can import it as well as Astro.

/** Rows per page on the tool list pages (/mcp-servers/2, /hooks/3…). */
export const TOOL_PAGE = 60;

export const TOOL_KINDS = ['mcp', 'plugin', 'hook', 'setting', 'agent', 'command', 'skill'];

export const PLUGIN_CATEGORY_LABELS = {
  development: 'Development',
  productivity: 'Productivity',
  database: 'Databases',
  monitoring: 'Monitoring',
  security: 'Security',
  design: 'Design',
  deployment: 'Deployment',
  automation: 'Automation',
  learning: 'Learning',
  testing: 'Testing',
  location: 'Location',
  math: 'Math',
  migration: 'Migration',
  other: 'Other',
};

/** Community skill groups on /skills, in page order. The labels match ui.en.skills.topics. */
export const SKILL_TOPIC_LABELS = {
  coding: 'Coding & engineering',
  design: 'Interface & visual design',
  motion: 'Motion design & video',
  marketing: 'Marketing, business & product',
  writing: 'Writing & documents',
  research: 'Research & learning',
  more: 'Collections',
};

/** The anchor of a community skill's row on /skills. */
export const skillAnchor = (s) => 'skill-' + `${s.by}-${s.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The list page that holds the i-th entry of a list: /base, /base/2… */
const listPage = (base, i) => (i < TOOL_PAGE ? base : `${base}/${Math.floor(i / TOOL_PAGE) + 1}`);

/**
 * Every tool as { kind, slug, name, by, category, categoryLabel, desc, install, path, url, stars }.
 * `path` is the fillprompt page (with #anchor where the entry is a row on a list page), `url` its own
 * repository or source file.
 */
export function toolRows({ mcpServers, plugins, claudeConfig, communitySkills }) {
  const rows = [];
  const mcpLabel = Object.fromEntries(mcpServers.categories.map((c) => [c.slug, c.label]));
  mcpServers.servers.forEach((s, i) =>
    rows.push({
      kind: 'mcp',
      slug: s.slug,
      name: s.name,
      by: s.by,
      category: s.categories[0] || '',
      categoryLabel: mcpLabel[s.categories[0]] || '',
      desc: s.desc,
      install: s.install || '',
      path: `${listPage('/mcp-servers', i)}#${s.slug}`,
      url: s.url,
      stars: s.stars || 0,
    }),
  );
  plugins.plugins.forEach((p, i) =>
    rows.push({
      kind: 'plugin',
      slug: p.slug,
      name: p.name,
      by: p.by,
      category: p.category,
      categoryLabel: PLUGIN_CATEGORY_LABELS[p.category] || p.category,
      desc: p.desc,
      install: p.addMarketplace ? `${p.addMarketplace}\n${p.install}` : p.install,
      path: `${listPage('/plugins', i)}#${p.slug}`,
      url: p.url,
      stars: p.stars || 0,
    }),
  );
  for (const [kind, key, own] of [
    ['hook', 'hooks', true],
    ['setting', 'settings', true],
    ['agent', 'agents', false],
    ['command', 'commands', false],
  ]) {
    const label = Object.fromEntries(claudeConfig[`${kind}Categories`].map((c) => [c.slug, c.label]));
    claudeConfig[key].forEach((e, i) =>
      rows.push({
        kind,
        slug: e.slug,
        name: e.name,
        by: '',
        category: e.category,
        categoryLabel: label[e.category] || e.category,
        desc: e.desc,
        install: e.install,
        // Hooks and settings have a page each; agents and commands are rows on their list pages.
        path: own ? `/${key}/${e.id}` : `${listPage(`/${key}`, i)}#${e.slug}`,
        url: e.url,
        stars: 0,
      }),
    );
  }
  for (const s of communitySkills) {
    rows.push({
      kind: 'skill',
      slug: skillAnchor(s).slice(6),
      name: s.name,
      by: s.by,
      category: s.topic,
      categoryLabel: SKILL_TOPIC_LABELS[s.topic] || s.topic,
      desc: s.description,
      install: '',
      path: `/skills#${skillAnchor(s)}`,
      url: s.url,
      stars: s.stars || 0,
    });
  }
  return rows;
}

// The site search's tool index (/search/x.json): small enough to download whole (under 300 KB), so it
// keeps a short description and leaves out each page path, which toolSearchPath() rebuilds from the
// name, category and list page. A slug that does not follow from the name is kept in the row.
//   { cats: [[kindCode, categorySlug, categoryLabel]…], rows: [[name, kindCode, catIndex, desc, by, page, slug]…] }
// Trailing empty fields are dropped from each row.
export const TOOL_CODES = { mcp: 'm', plugin: 'p', hook: 'h', setting: 's', agent: 'a', command: 'c', skill: 'k' };

/**
 * The fillprompt page of one tool search row. Self-contained (no outside names), because the search page
 * inlines its source for the browser.
 */
export function toolSearchPath(row, cats) {
  const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const [name, code, cat, , by = '', page = 0, slug = ''] = row;
  const catSlug = cats[cat][1];
  const list = (base, def) => base + (page > 1 ? '/' + page : '') + '#' + (slug || def);
  if (code === 'm') return list('/mcp-servers', slugify(by + '-' + name));
  if (code === 'p') return list('/plugins', slugify(name));
  if (code === 'a') return list('/agents', catSlug + '--' + slugify(name));
  if (code === 'c') return list('/commands', catSlug + '--' + slugify(name));
  if (code === 'h') return '/hooks/' + catSlug + '/' + (slug || slugify(name));
  if (code === 's') return '/settings/' + catSlug + '/' + (slug || slugify(name));
  return '/skills#skill-' + slugify(by + '-' + name);
}

const shortDesc = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : t.slice(0, n - 1).trimEnd() + '…';
};

export function toolSearchIndex(rows, descChars = 60) {
  const cats = [];
  const catAt = new Map();
  const out = rows.map((x) => {
    const code = TOOL_CODES[x.kind];
    const key = code + ':' + x.category;
    if (!catAt.has(key)) {
      catAt.set(key, cats.length);
      cats.push([code, x.category, x.categoryLabel]);
    }
    // MCP servers and skills show their author; the list page number comes from the path.
    const by = x.kind === 'mcp' || x.kind === 'skill' ? x.by : '';
    const page = Number(x.path.match(/^\/[a-z-]+\/(\d+)#/)?.[1] || 0);
    const row = [x.name, code, catAt.get(key), shortDesc(x.desc, descChars), by, page, ''];
    if (toolSearchPath(row, cats) !== x.path) {
      row[6] = x.kind === 'hook' || x.kind === 'setting' ? x.path.split('/').pop() : x.path.split('#')[1];
      if (toolSearchPath(row, cats) !== x.path) throw new Error(`tool search path for ${x.kind} ${x.slug}`);
    }
    while (row.length > 4 && !row[row.length - 1]) row.pop();
    return row;
  });
  return { cats, rows: out };
}
