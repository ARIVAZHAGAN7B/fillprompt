<div align="center">

<a href="https://fillprompt.com"><img src="public/favicon.svg" width="72" height="72" alt="fillprompt logo"></a>

# fillprompt

**Free, ready-to-copy AI prompts for images, video and text, each with a sample result.**<br>
Pick one, fill in the blanks, paste it into ChatGPT, Gemini, Claude or your video model. No account, no ads, no paywall.

[![CI](https://github.com/haritel97/fillprompt/actions/workflows/ci.yml/badge.svg)](https://github.com/haritel97/fillprompt/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-ffd83d.svg)](LICENSE)
[![MCP Registry](https://img.shields.io/badge/MCP_Registry-com.fillprompt%2Ffillprompt-151412.svg)](https://registry.modelcontextprotocol.io/v0/servers?search=fillprompt)
[![fillprompt MCP connector](https://glama.ai/mcp/connectors/com.fillprompt/fillprompt/badges/score.svg)](https://glama.ai/mcp/connectors/com.fillprompt/fillprompt)
[![Sponsor on GitHub](https://img.shields.io/badge/sponsor-GitHub-ea4aaa.svg?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/haritel97)
[![Support on Ko-fi](https://img.shields.io/badge/support-Ko--fi-ff6433.svg?logo=kofi&logoColor=white)](https://ko-fi.com/mwrazzuwan)

[**Website**](https://fillprompt.com) · [**MCP server**](https://fillprompt.com/mcp) · [Image prompts](https://fillprompt.com/images) · [Video prompts](https://fillprompt.com/videos) · [Text prompts](https://fillprompt.com/text) · [Agent skills](https://fillprompt.com/skills) · [**♥ Sponsor**](#support)

<a href="https://fillprompt.com"><img src=".github/assets/home.jpg" alt="The fillprompt.com home page: AI prompts for product shots, ready to copy" width="100%"></a>

</div>

## What's inside

| | Count | Written for |
|---|---:|---|
| Image prompts | 6,521 | Nano Banana, Nano Banana Pro, GPT Image, GPT Image 1.5, GPT Image 2, GPT Image 2.5, Seedream 4.5, Seedream 5.0 Pro and any image model |
| Video prompts | 2,095 | Seedance, Seedance 2.0 and 2.5, Wan 3.0, HappyHorse, Gemini Omni, MiniMax Hailuo 3, Grok Imagine |
| Text prompts | 10,334 | ChatGPT, Claude, Gemini, any model (roles, system prompts, agents), sorted into 11 topics such as coding, marketing, writing and career |
| Website templates | 1,271 | Hugo, Jekyll, Astro, Next.js, Gatsby, HTML and more (links to their own repositories) |
| MCP servers | 1,050 | Claude, Cursor, ChatGPT and other MCP clients, in 49 categories (links to their own repositories) |
| Claude Code plugins | 606 | Claude Code, from the official marketplace, NVIDIA, Trail of Bits and four more open-source marketplaces, with install commands |
| Claude Code hooks | 61 | Claude Code, in 11 categories such as security, formatting and notifications, with the JSON and install command of each |
| Claude Code settings | 90 | Claude Code: status lines, permission sets, models, telemetry and providers, with the JSON and install command of each |
| Claude Code agents | 422 | Claude Code subagents in 28 categories such as security, DevOps, data and AI and research teams, with the tools and model of each and its install command |
| Claude Code commands | 343 | Claude Code slash commands in 24 categories such as git workflow, testing, deployment and Google Workspace, with how to call each and its install command |
| Agent skills | 238 | Claude Code, Codex and other agents, in 7 groups such as coding, design, motion, marketing and research (links to their own repositories) |
| Companies | 16 | What Google, NVIDIA, Anthropic, OpenAI, AWS and others publish for AI agents, with the prompts for their models ([fillprompt.com/companies](https://fillprompt.com/companies)) |

- **Sample results.** Image and video prompts show the output they produced, loaded from the original collection.
- **Fill in the blanks.** Placeholders such as `[OBJECT]` or `{argument name="subject"}` become input fields, and the copy button gives the finished prompt.
- **Credit on every prompt.** Each one names the collection it came from and its license, and its author and original post wherever the collection records them.
- **Built for agents too.** A free MCP server and a Claude Code plugin let your AI assistant search the library and fill a prompt in for you.
- **Fast and light.** A static site of about 19,000 pages, with a sitemap per content type and `llms.txt` for AI search.

## Use it from your AI assistant (MCP)

fillprompt runs a free, read-only remote MCP server, so Claude, Cursor, VS Code, ChatGPT and other MCP clients can search every prompt and fill one in for you. No account or API key.

```
https://fillprompt.com/api/mcp
```

[![Add to Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/en/install-mcp?name=fillprompt&config=eyJ1cmwiOiJodHRwczovL2ZpbGxwcm9tcHQuY29tL2FwaS9tY3AifQ==)
[![Install in VS Code](https://img.shields.io/badge/VS_Code-Install_MCP_server-0098FF?logo=visualstudiocode&logoColor=white)](https://insiders.vscode.dev/redirect/mcp/install?name=fillprompt&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Ffillprompt.com%2Fapi%2Fmcp%22%7D)

**Claude Code**

```bash
claude mcp add --transport http fillprompt https://fillprompt.com/api/mcp
```

Or install the plugin, which adds the server plus a `fillprompt` skill:

```
/plugin marketplace add haritel97/fillprompt
/plugin install fillprompt@fillprompt
```

**Cursor** (`~/.cursor/mcp.json`)

```json
{ "mcpServers": { "fillprompt": { "url": "https://fillprompt.com/api/mcp" } } }
```

<img src=".github/assets/mcp.jpg" alt="The fillprompt MCP setup page" width="100%">

Tools: `search_prompts`, `get_prompt` (full text, fill-in slots, samples and author credit), `list_filters`, `random_prompt` (one prompt at random, with the same filters as the search) and `search_tools` (the MCP servers, Claude Code plugins, hooks, settings, agents, commands and agent skills the site lists, with each one's install command and page; for example `{ "query": "force push", "kind": "hook" }`). Usage is counted per day, tool and prompt type only (no queries or client details) in Cloudflare D1; `npm run stats:mcp` prints the last 30 days. Setup for other clients: [fillprompt.com/mcp](https://fillprompt.com/mcp). The server lives in [`api/`](api) and the plugin in [`plugins/fillprompt`](plugins/fillprompt).

## Stack

- [Astro](https://astro.build) static site
- One Cloudflare Worker for `/api/*`: the MCP server ([`mcp-handler`](https://www.npmjs.com/package/mcp-handler) on the MCP SDK) and the counters
- [Tailwind CSS](https://tailwindcss.com) v4
- Hosted on [Cloudflare Workers](https://workers.cloudflare.com) (static assets plus the Worker)
- Copy counter and MCP usage counts in [Cloudflare D1](https://developers.cloudflare.com/d1/) (optional, see below)

## Getting started

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

The site runs at http://localhost:4321. The prompt data is already in `src/data/`, so no import step is needed to run it.

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Build the static site into `dist/` |
| `npm run preview` | Serve the built site locally |
| `npm run import` | Rebuild `src/data/*.json` from the files cached in `sources/` |
| `npm run import:fresh` | Run the guarded refresh: check licenses, report holds, download sources, and retain last-good rows for held sources |
| `npm run import:refresh` | Same guarded weekly refresh as `npm run import:fresh` |
| `npm run license:check` | Compare the imported prompt repositories' detected SPDX licenses with `scripts/license-manifest.json`; does not refresh data |
| `npm run templates` | Rebuild `src/data/templates.json` (website templates) from Hugo Themes, Start Bootstrap, HTML5 UP and GitHub topics; needs a GitHub token (`GITHUB_TOKEN` or `gh auth login`) |
| `npm run tools` | Rebuild `src/data/mcp-servers.json` and `src/data/plugins.json` from awesome-mcp-servers and the official Claude Code plugin marketplace; needs a GitHub token |
| `npm run claude-config` | Rebuild `src/data/claude-config.json` (Claude Code hooks, settings, agents and commands) from davila7/claude-code-templates; needs a GitHub token |
| `npm run catalogs` | Run `tools`, `claude-config` and `templates` one after another; a catalog that fails or would lose more than 20% of its entries keeps its old file. Pass a file name to write the per-catalog summary there |
| `npm run mcp:catalog` | Rebuild the gzipped MCP search/full catalogs |
| `npm run media:check` | HEAD-check a sample of image and video preview URLs |
| `npm run brand` | Regenerate the share image, touch icon and the Ko-fi profile and cover images |
| `npm test` | Data checks and MCP server tests |
| `npm run test:e2e` | Browser tests with Playwright (search, fill-in fields, copy buttons, the small-screen menu, the 404 page) against the built site: run `npm run build` first, and once `npx playwright install chromium` |
| `npm run stats:mcp` | MCP usage for the last 30 days |
| `npm run cf:build` | Build the site and the Worker's files for Cloudflare |
| `npm run cf:preview` | Serve that build locally with `wrangler dev` |
| `npm run test:cloudflare` | Run the MCP and site tests against `wrangler dev` |
| `npm run cf:deploy` | Build and deploy by hand (normally not needed, see below) |
| `npm run cf:migrate` | Apply new D1 migrations from `cloudflare/migrations` |

**Deploying.** Cloudflare Workers Builds is connected to this repository: every push to `main` runs `npm run cf:build` and `npx wrangler deploy`, and shows up as the "Workers Builds: fillprompt" check on the commit. So a merged pull request is live a minute or two later. Builds do not apply D1 migrations, so a pull request that adds one needs `npm run cf:migrate` before it is merged.

Scheduled GitHub Actions: **CI** on every push (tests, the build, and the Playwright browser tests in Chromium), **Media freshness** (weekly sample URL check + MCP smoke), and **Import refresh** (weekly `npm run catalogs`, then a license preflight with idempotent issue reporting for held sources and `import:refresh`, then a PR when anything changed, with entries added and removed per catalog and any catalog that was not refreshed). Changed or unknown prompt-source licenses retain their last-good prompt rows while verified sources refresh. For Import refresh PRs, enable **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests**.

## Project layout

```
api/                  MCP server and the prompt search behind it
plugins/fillprompt/   Claude Code plugin: MCP config and the fillprompt skill
.claude-plugin/       Marketplace file, so `/plugin marketplace add haritel97/fillprompt` works
tests/                Data and MCP tests (node:test)
cloudflare/           Worker, build step for Cloudflare, counters and their D1 migrations
scripts/import.mjs    Downloads the source collections and writes src/data/*.json
scripts/og.mjs        Renders brand images
src/data/             Generated prompt data (committed, so the site builds without an import)
src/i18n.ts           Every interface string
src/lib/              Data access, route helpers, structured data, copy counter config
src/components/       Cards, prompt box, filters, pagination, logo
src/views/            Page bodies
src/pages/            Routes; each file picks a view and its static paths
src/styles/global.css Design tokens, light and dark themes
public/               Static files
vercel.json           Redirects and response headers (cloudflare/build.mjs turns them into _redirects and _headers)
```

## Content sources

Defined in `scripts/import.mjs` (`SOURCES`) and listed on the site's Credits page.
The weekly `npm run import:refresh` preflights the prompt-repository subset recorded in `scripts/license-manifest.json`. Changed or unknown sources get an idempotent hold issue and keep their last-good prompt rows while verified sources refresh. The standalone `npm run license:check` uses GitHub's Licensee-backed license endpoint, exact SPDX expression parsing, and explicitly scoped license-file or README evidence where a repository has multiple or unrecognized licenses; it does not search arbitrary text for license names. A detected mismatch or an unknown result exits non-zero. The standalone check only reads license evidence and does not download prompts or change `src/data/`.

| Collection | License | Used for |
|---|---|---|
| [jau123/nanobanana-trending-prompts](https://github.com/jau123/nanobanana-trending-prompts) | CC BY 4.0 | image prompts |
| [YouMind-OpenLab/awesome-nano-banana-pro-prompts](https://github.com/YouMind-OpenLab/awesome-nano-banana-pro-prompts) | CC BY 4.0 | image prompts |
| [ZeroLu/awesome-nanobanana-pro](https://github.com/ZeroLu/awesome-nanobanana-pro) | MIT | image prompts |
| [PicoTrex/Awesome-Nano-Banana-images](https://github.com/PicoTrex/Awesome-Nano-Banana-images) | Apache 2.0 | image prompts (Nano Banana and Nano Banana Pro, English edition; posts already listed from another collection are skipped) |
| [freestylefly/awesome-gpt-image-2](https://github.com/freestylefly/awesome-gpt-image-2) | MIT | image prompts |
| [ZeroLu/awesome-gpt-image](https://github.com/ZeroLu/awesome-gpt-image) | MIT | image prompts (GPT Image 2; the GPT Image picture of each comparison) |
| [Evolink-AI/awesome-gpt-image-2-API-Prompts](https://github.com/Evolink-AI/awesome-gpt-image-2-API-Prompts) | CC0 1.0 | image prompts |
| [YouMind-OpenLab/awesome-gpt-image-2](https://github.com/YouMind-OpenLab/awesome-gpt-image-2) | CC BY 4.0 | image prompts |
| [YouMind-OpenLab/awesome-gpt-image-1.5](https://github.com/YouMind-OpenLab/awesome-gpt-image-1.5) | CC BY 4.0 | image prompts |
| [YouMind-OpenLab/awesome-seedream-4.5](https://github.com/YouMind-OpenLab/awesome-seedream-4.5) | CC BY 4.0 | image prompts (Seedream) |
| [devanshug2307/Awesome-AI-Image-Prompts](https://github.com/devanshug2307/Awesome-AI-Image-Prompts) | MIT | image prompts |
| [YouMind-OpenLab/ai-image-prompts-skill](https://github.com/YouMind-OpenLab/ai-image-prompts-skill) | MIT | image prompts (7 of its categories) |
| [LearnPrompt/awesome-seedance](https://github.com/LearnPrompt/awesome-seedance) | MIT | video prompts |
| [ZeroLu/awesome-seedance](https://github.com/ZeroLu/awesome-seedance) | MIT | video prompts (Seedance 2.0) |
| [ZeroLu/awesome-seedance-2.5](https://github.com/ZeroLu/awesome-seedance-2.5) | MIT | video prompts (Seedance 2.5, English prompts) |
| [opensource-works/awesome-seedance-prompts](https://github.com/opensource-works/awesome-seedance-prompts) | MIT | video prompts |
| [YouMind-OpenLab/awesome-seedance-2-prompts](https://github.com/YouMind-OpenLab/awesome-seedance-2-prompts) | CC BY 4.0 | video prompts |
| [YouMind-OpenLab/awesome-grok-imagine-prompts](https://github.com/YouMind-OpenLab/awesome-grok-imagine-prompts) | CC BY 4.0 | video prompts |
| [Evolink-AI/awesome-minimax-H3-prompts](https://github.com/Evolink-AI/awesome-minimax-H3-prompts) | CC BY 4.0 | video prompts (text to video only) |
| [AtlasCloudAI/awesome-gemini-omni-prompts](https://github.com/AtlasCloudAI/awesome-gemini-omni-prompts) | CC0 1.0 | video prompts (its own text-to-video examples only) |
| [AtlasCloudAI/awesome-wan-3.0-prompts](https://github.com/AtlasCloudAI/awesome-wan-3.0-prompts) | CC BY 4.0 | video prompts (Wan 3.0, text to video only) |
| [AtlasCloudAI/awesome-minimax-h3-prompts](https://github.com/AtlasCloudAI/awesome-minimax-h3-prompts) | CC BY 4.0 | video prompts (MiniMax Hailuo 3, text to video only) |
| [AtlasCloudAI/awesome-seedance-2-prompts](https://github.com/AtlasCloudAI/awesome-seedance-2-prompts) | CC BY 4.0 | video prompts (Seedance 2.0, text to video only) |
| [AtlasCloudAI/awesome-seedance-2.5-prompts-skills](https://github.com/AtlasCloudAI/awesome-seedance-2.5-prompts-skills) | CC BY 4.0 | video prompts (Seedance 2.5, text to video only) |
| [AtlasCloudAI/awesome-happy-horse-prompts](https://github.com/AtlasCloudAI/awesome-happy-horse-prompts) | CC BY 4.0 | video prompts (HappyHorse, text to video only) |
| [AtlasCloudAI/awesome-gpt-image-2.5-prompts](https://github.com/AtlasCloudAI/awesome-gpt-image-2.5-prompts) | CC BY 4.0 | image prompts (GPT Image 2.5, text to image only) |
| [AtlasCloudAI/awesome-seedream-5-pro-prompts](https://github.com/AtlasCloudAI/awesome-seedream-5-pro-prompts) | CC BY 4.0 | image prompts (Seedream 5.0 Pro, text to image only) |
| [f/prompts.chat](https://github.com/f/prompts.chat) | CC0 1.0 (prompts) | text prompts (ChatGPT) |
| [mustvlad/ChatGPT-System-Prompts](https://github.com/mustvlad/ChatGPT-System-Prompts) | MIT | text prompts (ChatGPT) |
| [VoltAgent/awesome-claude-code-subagents](https://github.com/VoltAgent/awesome-claude-code-subagents) | MIT | agent prompts (Claude) |
| [wshobson/agents](https://github.com/wshobson/agents) | MIT | agent and command prompts (Claude) |
| [JosephHampton/awesome-gemini-cli-subagents](https://github.com/JosephHampton/awesome-gemini-cli-subagents) | CC0 1.0 | agent prompts (Gemini) |
| [YouMind-OpenLab/awesome-gemini-3-prompts](https://github.com/YouMind-OpenLab/awesome-gemini-3-prompts) | CC BY 4.0 | text prompts (Gemini) |
| [danielmiessler/Fabric](https://github.com/danielmiessler/Fabric) | MIT | text prompts (any model) |
| [abilzerian/LLM-Prompt-Library](https://github.com/abilzerian/LLM-Prompt-Library) | MIT | text prompts (any model) |
| [superdesigndev/superdesign-prompts](https://github.com/superdesigndev/superdesign-prompts) | MIT | text prompts (UI / design systems) |
| [zsky-ai/zsky-prompt-library](https://github.com/zsky-ai/zsky-prompt-library) | MIT | text prompts (any model) |
| [samuxbuilds/awesome-prompts](https://github.com/samuxbuilds/awesome-prompts) | MIT | image prompts |
| [hermes-hq/hodios-dist](https://github.com/hermes-hq/hodios-dist) | CC0 1.0 | text prompts (curated) |
| [wuyoscar/GPT-Image2-Skill](https://github.com/wuyoscar/GPT-Image2-Skill) | MIT | image prompts (GPT Image 2 and 2.6, credited prompts only) |
| [songtianlun/awesome-prompts](https://github.com/songtianlun/awesome-prompts) | MIT | image prompts (Nano Banana, GPT Image 2, text to image only) |
| [ImgEdify/Awesome-GPT4o-Image-Prompts](https://github.com/ImgEdify/Awesome-GPT4o-Image-Prompts) | MIT | image prompts (GPT-4o) |
| [VigoZhao/AI-Visual-Prompt-Cookbook](https://github.com/VigoZhao/AI-Visual-Prompt-Cookbook) | CC BY 4.0 (prompt content), by [@VigoCreativeAI](https://x.com/VigoCreativeAI) | image prompts (GPT Image 2), one per visual style; sample pictures are linked, not copied |
| [yaojingang/yao-open-prompts](https://github.com/yaojingang/yao-open-prompts) | CC BY 4.0 | text prompts (any model, English edition) |
| [VoltAgent/awesome-codex-subagents](https://github.com/VoltAgent/awesome-codex-subagents) | MIT | agent prompts (Codex) |
| [0xfurai/claude-code-subagents](https://github.com/0xfurai/claude-code-subagents) | MIT | agent prompts (Claude) |
| [lst97/claude-code-sub-agents](https://github.com/lst97/claude-code-sub-agents) | MIT | agent prompts (Claude) |
| [mustafakendiguzel/claude-code-ui-agents](https://github.com/mustafakendiguzel/claude-code-ui-agents) | MIT | agent prompts (Claude, UI design) |
| [adedayoagarau/content-design-prompt-library](https://github.com/adedayoagarau/content-design-prompt-library) | MIT | text prompts (content design, UX writing) |
| [AICMO/AiCMO-Marketing-Prompt-Collection](https://github.com/AICMO/AiCMO-Marketing-Prompt-Collection) | Apache 2.0 | text prompts (marketing) |
| [sanjeed5/awesome-cursor-rules-mdc](https://github.com/sanjeed5/awesome-cursor-rules-mdc) | CC0 1.0 | Cursor rules (one per library or framework) |
| [PatrickJS/awesome-cursorrules](https://github.com/PatrickJS/awesome-cursorrules) | CC0 1.0 | Cursor rules (one per stack or way of working) |
| [github/awesome-copilot](https://github.com/github/awesome-copilot) | MIT | GitHub Copilot custom instructions (coding rules) and custom agents |
| [anthropics/skills](https://github.com/anthropics/skills) | per skill | links only |

The Skills page also links to community skill repositories; only their names, descriptions and licenses are shown.

**MCP servers and plugins.** The MCP servers page lists servers from [punkpeye/awesome-mcp-servers](https://github.com/punkpeye/awesome-mcp-servers) (MIT) under its categories, keeping only those with an open-source license, at least 30 stars, an English description and a repository that is not archived; stars, license and language come from GitHub. The plugins page lists the [official Claude Code plugin marketplace](https://github.com/anthropics/claude-plugins-official) and six open-source ones, [NVIDIA](https://github.com/NVIDIA/skills) (Apache-2.0), [wshobson/agents](https://github.com/wshobson/agents), [alirezarezvani/claude-skills](https://github.com/alirezarezvani/claude-skills), [Trail of Bits](https://github.com/trailofbits/skills) (CC-BY-SA-4.0), [karanb192/claude-code-hooks](https://github.com/karanb192/claude-code-hooks) and [obra/superpowers-marketplace](https://github.com/obra/superpowers-marketplace) (MIT), with each plugin's install command and, for the others, the command that adds its marketplace. A plugin two marketplaces list shows once. A few official servers from Google's own GitHub organisations are added by hand in `scripts/tools.mjs`. The companies pages gather these catalogs by GitHub organisation, as set in [`src/lib/company-rules.mjs`](src/lib/company-rules.mjs). Both are rebuilt with `npm run tools` and link to each project's own repository.

**Hooks, settings, agents and commands.** The hooks and settings pages list the hook and setting components of [davila7/claude-code-templates](https://github.com/davila7/claude-code-templates) (MIT): the description, the JSON each one adds to `settings.json`, any script it installs beside it, and its `npx claude-code-templates` install command. Each hook and setting has its own page (`/hooks/<category>/<name>`) that shows the text of its scripts, so you can read them before you install it; scripts are shown, never run. Example credentials in them are placeholders. The agents and commands pages list its agent and command components: each one's description, the tools it may use, its model or how to call it, and its install command, with a link to the Markdown file; the prompts themselves stay in that repository. All four are rebuilt with `npm run claude-config`.

**Website templates.** The Templates page lists open-source templates and themes as link cards (name, license, stars, screenshot, demo and code links), gathered by `npm run templates` from the [Hugo theme directory](https://themes.gohugo.io/) (`theme.toml` and the theme's own screenshot), [Start Bootstrap](https://startbootstrap.com/) (MIT), [HTML5 UP](https://html5up.net/) (CC BY 3.0, credit @ajlkn) and GitHub topics such as `website-template`, `astro-theme`, `jekyll-theme`, `nextjs-template` and `admin-dashboard-template`. A GitHub repository is listed only when it has an open-source license, at least 20 stars, an English description and a screenshot, and is not archived, a fork, or someone's own site. Screenshots load from each template's own repository or site.

### How content is handled

- Sample images and video clips are loaded from the original collections' servers. This repository and the site store no copies of them.
- Prompt text is unchanged. Some titles are shortened and categories regrouped.
- AI makers' logos beside model names (OpenAI, Claude, Gemini, Nano Banana, ByteDance, Grok, MiniMax, Alibaba, HappyHorse) come from [LobeHub Icons](https://github.com/lobehub/lobe-icons) (MIT) and live in `src/assets/models/`. Each logo is a trademark of its owner and is used only to name the model.
- A video prompt is listed only when it has both a playable clip and its prompt.
- The import applies a keyword filter (`BLOCK` in `scripts/import.mjs`) to keep the site family-friendly. It is deliberately strict and reads prompt text only, not images.
- Titles for the jau123 collection are derived from the first line of each prompt.
- A few generated Cursor rules files stop in the middle of a code example; those end before that example.
- AiCMO prompts are the "Quick Copy-Paste Version" of each file, and their long titles are cut to the name before the subtitle.

## Tests

`npm test` checks the data (unique slugs, required fields, valid redirects) and calls every MCP tool through the real handler. GitHub Actions runs the tests and a full build on every push and pull request.

## Copy counter

The "prompts copied" numbers are kept in a Cloudflare D1 database and served by the Worker at `/api/copies` (`cloudflare/counters.js`; the page side is `src/lib/counter.ts`). A copy is counted only for a prompt page that exists, at most 30 a minute from one address. To run your own copy, create a D1 database, put its id in `wrangler.jsonc` and run `npm run cf:migrate`; without it the site works and simply shows no counts.

## Content removal

If you own a prompt or image shown on the site and want it removed, see https://fillprompt.com/credits#removal or open a [content removal issue](../../issues/new?template=content-removal.yml).

## Contributing

**Have an open-source prompt collection?** [Share it](../../issues/new?template=collection.yml): it gets credited by name on every prompt, on the Credits page and in this README, with a link back to your repository.

Bug reports, fixes and suggestions for new open-source prompt collections are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [roadmap](https://github.com/haritel97/fillprompt/discussions/8). Everyone taking part is expected to follow the [code of conduct](CODE_OF_CONDUCT.md). To report a security problem privately, see [SECURITY.md](SECURITY.md).

### Help wanted

Open issues are labelled by difficulty, from a first contribution to research-sized problems. The full list is in [Help wanted](https://github.com/haritel97/fillprompt/discussions/70).

| Level | What it takes | Examples |
|---|---|---|
| [`good first issue`](https://github.com/haritel97/fillprompt/labels/good%20first%20issue) | An afternoon; the files and checks are spelled out | topic keywords, `aria-current` on chips, tests for `modelLogoKey()` |
| [`difficulty: medium`](https://github.com/haritel97/fillprompt/labels/difficulty%3A%20medium) | A few days, more than one part of the site | tools in site search, a `search_tools` MCP tool, refreshing every catalog weekly |
| [`difficulty: hard`](https://github.com/haritel97/fillprompt/labels/difficulty%3A%20hard) | Performance, design choices, many files | related prompts across 9,667 pages, near-duplicate detection, Playwright tests |
| [`difficulty: very hard`](https://github.com/haritel97/fillprompt/labels/difficulty%3A%20very%20hard) | Research first, measured results | search ranking with an evaluation set, semantic search, perceptual hashing of sample images, license change detection |

Comment on an issue before you start, with a short plan for the harder ones.

### Contributors

<a href="https://github.com/haritel97/fillprompt/graphs/contributors"><img src="https://contrib.rocks/image?repo=haritel97/fillprompt" alt="Contributors to fillprompt"></a>

## Support

fillprompt.com is free, with no account, no ads and no paywall, and it is built and run by one person. Sponsorship is what keeps it that way. It pays for:

- hosting, the domain and the Cloudflare services behind the site and the MCP server
- time to add new open-source collections, check sample images and videos, and remove dead links
- new features such as the MCP server, the Claude Code plugin and the catalogs of MCP servers, plugins, skills and templates

If fillprompt saves you or your team time, you can support it:

- [Sponsor on GitHub](https://github.com/sponsors/haritel97), once or every month
- [Buy a coffee on Ko-fi](https://ko-fi.com/mwrazzuwan)
- [Ko-fi or PayPal on the donate page](https://fillprompt.com/donate)

<a href="https://ko-fi.com/mwrazzuwan"><img src="https://storage.ko-fi.com/cdn/kofi3.png?v=6" height="36" alt="Buy me a coffee at ko-fi.com"></a>

Support never changes which prompts are shown or how they are ranked.

## License

The source code is released under the [MIT License](LICENSE). The prompt data in `src/data/` keeps the license of the collection it came from (see [Content sources](#content-sources)). The fillprompt name, logo and brand files are not licensed for reuse.
