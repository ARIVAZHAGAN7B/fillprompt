# Changelog

Notable changes to [fillprompt.com](https://fillprompt.com) and this repository. Every merge to `main` deploys, so the site changes between releases; a release groups those changes. Full notes for each release are on the [releases page](https://github.com/haritel97/fillprompt/releases).

## Unreleased

- **Tests:** browser tests with Playwright for search, the fill-in fields, copy buttons, the small-screen menu and the 404 page, run in CI on every pull request (#63).
- **Weekly refresh:** also rebuilds the MCP server, plugin, Claude Code and template catalogs; a catalog that fails or would lose more than 20% of its entries keeps its old data, and the PR says what changed in each (#57).
- **Search:** MCP servers, plugins, skills, hooks, settings, agents and commands show up in search too, in their own group (#58).
- **Text prompts:** each page ends with six related prompts on the same topic that share words with it, picked with a word index at build time (#61).
- **MCP:** a `search_tools` tool finds the MCP servers, Claude Code plugins, hooks, settings, agents, commands and agent skills the site lists, with the install command and page of each (#60).
- **Hooks and settings:** a page for each one, with the JSON it adds and the text of every script it installs, so you can read it before you install it (#59).

- **More free sites:** MyBoard, the free whiteboard at [myislebox.com/myboard](https://myislebox.com/myboard/), in the top bar and the footer.
- **Cursor rules:** 242 rules from [PatrickJS/awesome-cursorrules](https://github.com/PatrickJS/awesome-cursorrules) (CC0), one per stack or way of working (for example HTMX with Django, Cypress e2e testing, anti-overengineering). A stack the library rules also cover is marked "(stack)".
- **ZeroLu:** 45 GPT Image 2 prompts from [awesome-gpt-image](https://github.com/ZeroLu/awesome-gpt-image) and 32 Seedance videos from [awesome-seedance](https://github.com/ZeroLu/awesome-seedance) and [awesome-seedance-2.5](https://github.com/ZeroLu/awesome-seedance-2.5) (MIT); prompts already listed from another collection are skipped.
- **Nano Banana:** 130 image prompts from [PicoTrex/Awesome-Nano-Banana-images](https://github.com/PicoTrex/Awesome-Nano-Banana-images) (Apache 2.0), each with its result picture and credit to the X post it came from.
- **GitHub Copilot:** 417 text prompts from GitHub's [awesome-copilot](https://github.com/github/awesome-copilot) (MIT): 191 custom instructions (coding rules for a language, framework or task) and 226 custom agents.
- **Plugins:** 606 Claude Code plugins (from 320) from seven marketplaces: the official one, NVIDIA, wshobson/agents, alirezarezvani/claude-skills, Trail of Bits, karanb192/claude-code-hooks and obra/superpowers-marketplace.
- **Companies:** a Trail of Bits page with its security plugins and skills.
- **Skills:** Trail of Bits skills and Every's Compound Engineering plugin in the community skills.
- **MCP:** `search_prompts` and `random_prompt` filter text prompts by topic (#87, thanks @jay23606); five text prompts moved to the right topic (#88).

## 1.2.0 (9 December 2026)

Pages by company, Claude Code agents and commands, and the first outside contributions since 1.1.0. [Release notes](https://github.com/haritel97/fillprompt/releases/tag/v1.2.0).

- **Companies:** `/companies` with a page each for Google, NVIDIA, Anthropic, OpenAI, AWS and 10 more: their MCP servers, Claude Code plugins, agent skills and prompts for their models.
- **Google and NVIDIA sources:** six official Google Cloud MCP servers, NVIDIA's Claude Code plugin marketplace (BioNeMo, DOCA, FLARE, TAO) and skill repositories from Google Gemini and NVIDIA.
- **Catalogs:** 422 Claude Code agents (`/agents`) and 343 slash commands (`/commands`) with install commands; 1,050 MCP servers, 320 plugins and 236 skills.
- **Navigation and look:** tabs across the tool catalogs, a Claude Code group in the sidebar, links from MCP servers and plugins to their company, a tidier header, sidebar and footer, and the light theme by default.
- **Accessibility:** the selected filter chip is announced to screen readers on every list page.
- **Pages:** About, Privacy and this changelog; the 404 page links to the main sections.
- **Project:** three CodeQL alerts fixed; tests for model logos.

Thanks to @CYQ111999 for their first contributions.

## 1.1.0 (7 December 2026)

Nearly three times as many prompts, catalogs of AI tooling, a sidebar layout and a move to Cloudflare Workers. [Release notes](https://github.com/haritel97/fillprompt/releases/tag/v1.1.0).

- **Library:** 17,800+ prompts (from 6,700) from 47 collections; text prompt topics; video prompt categories; an Editorial image category; a Website & UI page and a Cursor rules type; AI makers' logos beside model names.
- **Catalogs:** 1,044 MCP servers, 315 Claude Code plugins, 61 hooks, 90 settings, 230 agent skills and 1,271 website templates, with install commands.
- **Search and accessibility:** suggestions when a search finds nothing; fill-in fields that work with a keyboard and screen readers.
- **MCP server:** a `random_prompt` tool, setup guides for Windsurf, Zed and Cline, and usage counts in Cloudflare D1.
- **Hosting:** Cloudflare Workers, cookie-free Cloudflare Web Analytics, a left sidebar.
- **Project:** donations and sponsor slots, and open issues sorted by difficulty.

Thanks to @anubhavaanand and @sarankumar1325.

## 1.0.0 (11 November 2026)

The first public release. [Release notes](https://github.com/haritel97/fillprompt/releases/tag/v1.0.0).

- 2,149 image, 906 video and 3,657 text prompts, and 67 agent skills, each crediting its author and license.
- Fill-in fields for placeholders.
- The MCP server at `https://fillprompt.com/api/mcp` (`search_prompts`, `get_prompt`, `list_filters`), listed in the official MCP Registry, and a Claude Code plugin.
- A static Astro site of about 7,000 pages with tests run on every push.
