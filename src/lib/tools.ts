// MCP servers and Claude Code plugins, gathered by scripts/tools.mjs into src/data/.
// Each entry links to its own repository; nothing is copied, and each keeps its license.
import mcpRaw from '../data/mcp-servers.json';
import pluginRaw from '../data/plugins.json';
import configRaw from '../data/claude-config.json';

export interface McpServer {
  slug: string;
  name: string;
  by: string;
  desc: string;
  url: string;
  license: string;
  stars: number;
  lang: string;
  /** Where it runs: on your machine, as a cloud service, or either. */
  scope: '' | 'local' | 'cloud' | 'both';
  official: boolean;
  install: string;
  categories: string[];
  updated: string;
}
export interface Plugin {
  slug: string;
  name: string;
  by: string;
  desc: string;
  category: string;
  url: string;
  homepage: string;
  install: string;
  /** The marketplace the install command names. */
  marketplace: string;
  /** The command that adds that marketplace, or '' for the official one. */
  addMarketplace: string;
  stars: number;
  license: string;
}

export const TOOL_PAGE = 60;

export const mcpServers = mcpRaw.servers as McpServer[];
export const mcpCategories = mcpRaw.categories.map((c) => ({ ...c, count: mcpServers.filter((s) => s.categories.includes(c.slug)).length }));
export const mcpCategoryLabel = (slug: string) => mcpCategories.find((c) => c.slug === slug)?.label ?? slug;

export const plugins = pluginRaw.plugins as Plugin[];
export const PLUGIN_MARKETPLACE = pluginRaw.marketplace;
export const PLUGIN_CATEGORY_LABELS: Record<string, string> = {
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
export const pluginCategories = Object.keys(PLUGIN_CATEGORY_LABELS)
  .map((slug) => ({ slug, label: PLUGIN_CATEGORY_LABELS[slug], count: plugins.filter((p) => p.category === slug).length }))
  .filter((c) => c.count);
export const pluginCategoryLabel = (slug: string) => PLUGIN_CATEGORY_LABELS[slug] ?? slug;

export const mcpListPaths = (paginate: any) => paginate(mcpServers, { pageSize: TOOL_PAGE });
export const mcpCategoryPaths = (paginate: any) =>
  mcpCategories.flatMap((c) =>
    paginate(
      mcpServers.filter((s) => s.categories.includes(c.slug)),
      { params: { cat: c.slug }, pageSize: TOOL_PAGE },
    ),
  );
export const pluginListPaths = (paginate: any) => paginate(plugins, { pageSize: TOOL_PAGE });
export const pluginCategoryPaths = (paginate: any) =>
  pluginCategories.flatMap((c) =>
    paginate(
      plugins.filter((p) => p.category === c.slug),
      { params: { cat: c.slug }, pageSize: TOOL_PAGE },
    ),
  );

export const starsShort = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));

// Claude Code hooks, settings, agents and commands, gathered by scripts/claude-config.mjs from davila7/claude-code-templates (MIT).

export type ConfigKind = 'hooks' | 'settings' | 'agents' | 'commands';
export const CONFIG_KINDS: ConfigKind[] = ['agents', 'commands', 'hooks', 'settings'];
export interface ConfigEntry {
  slug: string;
  name: string;
  /** `<category>/<name>`, as the install command takes it. */
  id: string;
  category: string;
  desc: string;
  install: string;
  url: string;
  /** Hooks and settings: scripts installed beside the JSON, relative to its folder. */
  files?: string[];
  /** Hooks and settings: the text of each plain script among `files` (up to 30 KB), shown, never run. */
  scripts?: { file: string; text: string }[];
  /** Hooks and settings: the JSON the entry adds to settings.json, without its description. */
  config?: string;
  /** Agents and commands: the tools they may use. */
  tools?: string[];
  /** Agents: the model they ask for ('sonnet', 'inherit'…), or ''. */
  model?: string;
  /** Commands: how to call them, with the arguments they take. */
  usage?: string;
  /** Hooks: the events they run on and the tools they match. */
  events?: string[];
  matchers?: string[];
  /** Settings: the top-level keys they set. */
  keys?: string[];
}
export const CONFIG_SOURCE = configRaw.source;
export const CONFIG_TREE = configRaw.tree;
export const claudeConfig: Record<ConfigKind, { entries: ConfigEntry[]; categories: { slug: string; label: string; count: number }[] }> = {
  hooks: { entries: configRaw.hooks as ConfigEntry[], categories: configRaw.hookCategories },
  settings: { entries: configRaw.settings as ConfigEntry[], categories: configRaw.settingCategories },
  agents: { entries: configRaw.agents as ConfigEntry[], categories: configRaw.agentCategories },
  commands: { entries: configRaw.commands as ConfigEntry[], categories: configRaw.commandCategories },
};
export const claudeHooks = claudeConfig.hooks.entries;
export const claudeSettings = claudeConfig.settings.entries;
export const claudeAgents = claudeConfig.agents.entries;
export const claudeCommands = claudeConfig.commands.entries;
export const configCategoryLabel = (kind: ConfigKind, slug: string) => claudeConfig[kind].categories.find((c) => c.slug === slug)?.label ?? slug;
export const configListPaths = (kind: ConfigKind) => (paginate: any) => paginate(claudeConfig[kind].entries, { pageSize: TOOL_PAGE });
export const configCategoryPaths = (kind: ConfigKind) => (paginate: any) =>
  claudeConfig[kind].categories.flatMap((c) =>
    paginate(
      claudeConfig[kind].entries.filter((e) => e.category === c.slug),
      { params: { cat: c.slug }, pageSize: TOOL_PAGE },
    ),
  );

/** Hooks and settings have a page each, at /<kind>/<category>/<name> (the id the install command takes). */
export type PagedConfigKind = 'hooks' | 'settings';
export const PAGED_CONFIG_KINDS: PagedConfigKind[] = ['hooks', 'settings'];
export const configEntryPath = (kind: ConfigKind, e: ConfigEntry) =>
  (PAGED_CONFIG_KINDS as ConfigKind[]).includes(kind) ? `/${kind}/${e.id}` : `/${kind}/category/${e.category}#${e.slug}`;
export const configEntryPaths = (kind: PagedConfigKind) => () =>
  claudeConfig[kind].entries.map((e) => {
    const [cat, name] = e.id.split('/');
    const more = claudeConfig[kind].entries.filter((x) => x.category === e.category && x.slug !== e.slug).slice(0, 8);
    return { params: { cat, name }, props: { entry: e, more } };
  });
