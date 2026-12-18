// Import prompt & skill data from open-source repos into src/data/*.json
// Usage: node scripts/import.mjs           (uses cached files in sources/)
//        node scripts/import.mjs --fetch   (re-downloads everything first)
import { readFile, writeFile, mkdir, readdir, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHeldSourceIds, retainHeldRows } from './license-holds.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'sources');
const OUT = path.join(ROOT, 'src', 'data');
const RAW = 'https://raw.githubusercontent.com';
const FETCH = process.argv.includes('--fetch');
const HOLD_SOURCES = parseHeldSourceIds(process.env.FILLPROMPT_LICENSE_HOLD_SOURCES);

// Categories taken from YouMind's ai-image-prompts-skill data, and the site category each maps to.
// The collection's larger categories (product marketing, avatars, social posts) are left for later.
const YM_SKILL_CATS = [
  ['app-web-design.json', 'infographic-ui'],
  ['comic-storyboard.json', 'comic-anime'],
  ['ecommerce-main-image.json', 'product-brand'],
  ['game-asset.json', 'illustration-3d'],
  ['infographic-edu-visual.json', 'infographic-ui'],
  ['poster-flyer.json', 'poster'],
  ['youtube-thumbnail.json', 'social-media'],
];

// Atlas Cloud's per-model collections share one data layout; each is read by importAtlas.
//   file in sources/, repository, English data file, kind, model shown on the site, source key, id prefix
const ATLAS = [
  ['atlas-wan3.json', 'AtlasCloudAI/awesome-wan-3.0-prompts', 'en.json', 'video', 'Wan 3.0', 'atlaswan3', 'w'],
  ['atlas-h3.json', 'AtlasCloudAI/awesome-minimax-h3-prompts', 'en.json', 'video', 'MiniMax Hailuo 3', 'atlash3', 'm'],
  ['atlas-seedance2.json', 'AtlasCloudAI/awesome-seedance-2-prompts', 'en.json', 'video', 'Seedance 2.0', 'atlasseedance2', 'd'],
  ['atlas-seedance25.json', 'AtlasCloudAI/awesome-seedance-2.5-prompts-skills', 'en.json', 'video', 'Seedance 2.5', 'atlasseedance25', 'e'],
  ['atlas-happyhorse.json', 'AtlasCloudAI/awesome-happy-horse-prompts', 'en-US.json', 'video', 'HappyHorse', 'atlashappyhorse', 'k'],
  ['atlas-gptimage25.json', 'AtlasCloudAI/awesome-gpt-image-2.5-prompts', 'en.json', 'image', 'GPT Image 2.5', 'atlasgptimage25', 'q'],
  ['atlas-seedream5.json', 'AtlasCloudAI/awesome-seedream-5-pro-prompts', 'en.json', 'image', 'Seedream 5.0 Pro', 'atlasseedream5', 'v'],
];

const FILES = {
  ...Object.fromEntries(ATLAS.map(([file, repo, data]) => [file, `${RAW}/${repo}/main/data/prompts_by_locale/${data}`])),
  'promptschat.csv': `${RAW}/f/prompts.chat/main/prompts.csv`,
  'jau123.json': `${RAW}/jau123/nanobanana-trending-prompts/main/prompts/prompts.json`,
  'youmind.md': `${RAW}/YouMind-OpenLab/awesome-nano-banana-pro-prompts/main/README.md`,
  'zerolu.md': `${RAW}/ZeroLu/awesome-nanobanana-pro/main/README.md`,
  'picotrex.md': `${RAW}/PicoTrex/Awesome-Nano-Banana-images/main/README_en.md`,
  'zerolu-gpt-image.md': `${RAW}/ZeroLu/awesome-gpt-image/main/README.md`,
  'zerolu-seedance.md': `${RAW}/ZeroLu/awesome-seedance/main/README.md`,
  'zerolu-seedance-2.5.md': `${RAW}/ZeroLu/awesome-seedance-2.5/main/README.md`,
  'freestylefly.json': `${RAW}/freestylefly/awesome-gpt-image-2/main/data/cases.json`,
  'evolink.md': `${RAW}/Evolink-AI/awesome-gpt-image-2-API-Prompts/main/README.md`,
  'learnprompt-seedance.json': `${RAW}/LearnPrompt/awesome-seedance/main/data/cases.json`,
  'youmind-seedance.md': `${RAW}/YouMind-OpenLab/awesome-seedance-2-prompts/main/README.md`,
  'youmind-seedance-videos.json': `${RAW}/YouMind-OpenLab/awesome-seedance-2-prompts/main/video-urls.json`,
  'osw-seedance.json': `${RAW}/opensource-works/awesome-seedance-prompts/main/data/posts.json`,
  'osw-mirror.json': `${RAW}/opensource-works/awesome-seedance-prompts/main/data/mirror.json`,
  'youmind-gemini3.md': `${RAW}/YouMind-OpenLab/awesome-gemini-3-prompts/main/README.md`,
  'youmind-gptimage2.md': `${RAW}/YouMind-OpenLab/awesome-gpt-image-2/main/README.md`,
  'youmind-gptimage15.md': `${RAW}/YouMind-OpenLab/awesome-gpt-image-1.5/main/README.md`,
  'youmind-seedream.md': `${RAW}/YouMind-OpenLab/awesome-seedream-4.5/main/README.md`,
  'devanshug.md': `${RAW}/devanshug2307/Awesome-AI-Image-Prompts/main/README.md`,
  'evolink-h3.md': `${RAW}/Evolink-AI/awesome-minimax-H3-prompts/main/README.md`,
  ...Object.fromEntries(
    YM_SKILL_CATS.map(([file]) => [`youmind-skill-${file}`, `${RAW}/YouMind-OpenLab/ai-image-prompts-skill/main/references/${file}`]),
  ),
  'atlas-omni.json': `${RAW}/AtlasCloudAI/awesome-gemini-omni-prompts/main/data/prompts_by_locale/en-US.json`,
  'youmind-grok.md': `${RAW}/YouMind-OpenLab/awesome-grok-imagine-prompts/main/README.md`,
  'youmind-grok-videos.json': `${RAW}/YouMind-OpenLab/awesome-grok-imagine-prompts/main/video-urls.json`,
  'superdesign.json': `${RAW}/superdesigndev/superdesign-prompts/main/prompts.json`,
};

// Community skill repositories shown on the Skills page as links. Name, description, license and
// stars are read from the GitHub API; a repository is listed only if its license is one of OPEN.
// Licenses GitHub cannot detect (it reports NOASSERTION), read from each repository's LICENSE file.
const LICENSE_FIX = {
  'Alisa0808/vibe-creating-skill': 'MIT',
  'Evolink-AI/Awesome-Blender-Seedance-Workflow-Usecases': 'CC-BY-4.0',
};

const COMMUNITY = {
  motion: [
    'greensock/gsap-skills',
    'Vincentwei1021/video-shotcraft',
    'oil-oil/oil-motion',
    'mromidev/claude-animated-shorts',
    'NiazMorshed2007/reanimate',
    'echris6/motion-video-kit',
    'haidrrrry/claude-remotion-skill',
    'howseen-ai/claude-motion-design',
    'rossark0/rossark-motion-skill',
    'lovisdotio/motion2code',
    'iart-ai/web-animation-skills',
    'EL4CTEO/blender-skills',
    'dexhunter/seedance2-skill',
    'jnMetaCode/ai-shortfilm-prompts',
    'Rylaispirit/cinematic-video-prompt-skill',
    'frankxai/awesome-motion-design-agent-skills',
    'heygen-com/hyperframes',
    'digitalsamba/claude-code-video-toolkit',
    'adithya-s-k/manim_skill',
    'Dakkshin/after-effects-mcp',
    'Yusuke710/manim-skill',
    'audrey-560/hyperframes-cinematic-caption',
    // Video: editors and render tools driven through MCP, and video prompting skills.
    'ahujasid/mcp-for-blender',
    'samuelgursky/davinci-resolve-mcp',
    'hetpatel-11/Adobe_Premiere_Pro_MCP',
    'leancoderkavy/premiere-pro-mcp',
    'SamurAIGPT/AI-Faceless-Video-Generator',
    'Moessif/code-video-showcase',
    'Evolink-AI/Awesome-Blender-Seedance-Workflow-Usecases',
    'KyaniteLabs/kinocut',
    'Square-Zero-Labs/video-prompting-skill',
    'Alisa0808/vibe-creating-skill',
    'video-creator/ffmpeg-mcp',
    'Melvynx/video-agent-skills',
    'mrbuslov/capcut-ai-editor',
    'zhouwei713/fpv-immersive-video-prompting',
    'anymotion-agent/anymotion',
    'kajisho5/ffmpeg-skill',
    'patch-gg/pixelfx',
    'kaomei/stickman-video-director',
    '0x0funky/agent-sprite-forge',
    'arjun988/blender-skills',
    'scenario-labs/skills',
    'LottieFiles/motion-design-skill',
    'bangtutorial/bang-motion',
    'Alisa0808/vox-director',
    'DozenTwelve/Papermorph',
    'nolangz/pixel2motion',
    'artemnovitckii/claude-animation-skills',
    'Tejashmakwana/motionmaxxing',
    'Agents365-ai/video-podcast-maker',
    'viettranx/3dviz-pro-max',
    'danielwh2/sprite-stacking',
    'JDhruv14/line-art-animation',
    'Moh4696/cinematic-skill',
  ],
  design: [
    'Nutlope/hallmark',
    'google-labs-code/stitch-skills',
    'plugin87/ux-ui-agent-skills',
    'oil-oil/oil-ui',
    'freshtechbro/claudedesignskills',
    'rohitg00/awesome-claude-design',
    'nicobailon/visual-explainer',
    'yanliudesign/mono-color-skill',
    'nextlevelbuilder/ui-ux-pro-max-skill',
    'Leonxlnx/taste-skill',
    'emilkowalski/skills',
    'zarazhangrui/frontend-slides',
    'wheresryan22/anatomy',
    'oso95/scroll-world',
    'Agents365-ai/drawio-skill',
    'MengTo/Skills',
    'kaankiziltug/logo-design-skill',
    'ningzimu/codex-ppt-skill',
    'Cocoon-AI/architecture-diagram-generator',
    'dickwu/apple-design-skill',
    'nateherkai/scroll-craft',
    'elvarofficial/teardown',
    'plannotator/effective-html',
    'erkamyaman/unslop-anything',
    'caru-ini/stack-diagram',
    'dominikmartn/nothing-design-skill',
    'Trystan-SA/product-engineer-skills',
    'juliobsz/skills',
    'hamen/material-3-skill',
    'imxv/Pretty-mermaid-skills',
    'lewislulu/html-ppt-skill',
    'bergside/awesome-design-skills',
  ],
  coding: [
    'google-gemini/gemini-skills',
    'google-gemini/demolab',
    'GoogleCloudPlatform/google-cloud-storage-plugin',
    'gamedev-skills/awesome-gamedev-agent-skills',
    'obra/superpowers',
    'addyosmani/agent-skills',
    'ayghri/i-have-adhd',
    'Donchitos/Claude-Code-Game-Studios',
    'janestreet/agent_skills',
    'nidhinjs/prompt-master',
    'Jeffallan/claude-skills',
    'EveryInc/compound-engineering-plugin',
    'trailofbits/skills',
    'huggingface/skills',
    'diet103/claude-code-infrastructure-showcase',
    'automazeio/ccpm',
    'tw93/Waza',
    'htdt/godogen',
    'uditgoenka/autoresearch',
    'SawyerHood/dev-browser',
    'czlonkowski/n8n-skills',
    'twostraws/SwiftUI-Agent-Skill',
    'dotnet/skills',
    'backnotprop/pstack',
    'DeadInternetStudios/100x-engineer-skill',
    'UditAkhourii/adhd',
    't3dotgg/tstack',
    'NVIDIA/skills',
    'rebelytics/one-skill-to-rule-them-all',
    'gotalab/cc-sdd',
    'lackeyjb/playwright-skill',
    'microsoft/skills',
    'supabase/agent-skills',
    'addyosmani/web-quality-skills',
    'yaojingang/yao-meta-skill',
    'amElnagdy/delegate-skills',
    'badlogic/pi-skills',
    'awesome-skills/code-review-skill',
    'Sahir619/fable-method',
    'codejunkie99/agentic-stack',
    'morganlinton/BeautifulRust',
    'AvdLee/Swift-Concurrency-Agent-Skill',
    'microsoft/azure-skills',
    'mikehasa/golive-skill',
    'hyhmrright/brooks-lint',
    'dzhng/skills',
    'first-fluke/oh-my-agent',
    'affaan-m/ECC',
    'Appllama/appllama-skills',
    'ciembor/agent-rules-books',
    'EricJujianZou/rederive',
    'daveebbelaar/bama',
    'yusufkaraaslan/Skill_Seekers',
    'revfactory/harness',
    'RinDig/icm-architect',
    'Forward-Future/loopy',
    'DenisSergeevitch/agents-best-practices',
    'aklofas/kicad-happy',
    'anthropics/launch-your-agent',
    'signerlabs/ShipSwift',
    'muratcankoylan/Agent-Skills-for-Context-Engineering',
    'antfu/skills',
    'samber/cc-skills-golang',
    'callstackincubator/agent-skills',
  ],
  marketing: [
    'coreyhaines31/marketingskills',
    'ReScienceLab/opc-skills',
    'mohitagw15856/pm-claude-skills',
    'AgriciDaniel/claude-seo',
    'zubair-trabzada/geo-seo-claude',
    'Ryze-AI-Adgent/open-seo-mcp-claude-skills',
    'AgriciDaniel/claude-ads',
    'ScrapeCreators/social-media-research-skills',
    'XBuilderLAB/cheat-on-content',
    'sergebulaev/linkedin-skills',
    'Jakeschincariol/founder-skill',
    'nowork-studio/notfair-plugin',
    'Jakeschincariol/linkedin-agent-skill',
    'aaron-he-zhu/aaron-marketing-skills',
    'wondelai/skills',
    'zubair-trabzada/ai-marketing-claude',
    'appeeky/aso-skills',
    'Illyism/seo-skills',
    'nexscope-ai/eCommerce-Skills',
    'Jakeschincariol/instagram-agent-skill',
    'Jakeschincariol/youtube-agent-skill',
    'RefoundAI/lenny-skills',
    'phuryn/pm-skills',
  ],
  writing: [
    'OpenSenseNova/SenseNova-Skills',
    'deusyu/translate-book',
    'blader/humanizer',
    'hardikpandya/stop-slop',
    'danyuchn/asd-ste100-skill',
    'Nanako0129/sepia',
    'devcelio/resume-template',
    'conorbronsdon/avoid-ai-writing',
    'Paramchoudhary/ResumeSkills',
  ],
  research: [
    'NVIDIA/nvidia-kaggle',
    'NVIDIA/GeoNeMo',
    'K-Dense-AI/scientific-agent-skills',
    'mvanhorn/last30days-skill',
    'obsidianmd/obsidian-skills',
    'virgiliojr94/book-to-skill',
    'wanshuiyin/Auto-claude-code-research-in-sleep',
    'Orchestra-Research/AI-Research-SKILLs',
    'aipoch/open-science',
    'axtonliu/axton-obsidian-visual-skills',
    'Haojae/scipilot-figure-skill',
    'Astro-Han/karpathy-llm-wiki',
    'Weizhena/Deep-Research-skills',
    'DrCatHicks/learning-opportunities',
    'DreambigOu/ELI5',
    'Gabberflast/academic-pptx-skill',
    'tjboudreaux/cc-thinking-skills',
    'huytieu/COG-second-brain',
    'lishix520/academic-paper-skills',
    'anysearch-ai/anysearch-skill',
    'Master-cai/Research-Paper-Writing-Skills',
    'himself65/finance-skills',
  ],
  more: [
    'NVIDIA/nurec-skills',
    'sickn33/agentic-awesome-skills',
    'github/awesome-copilot',
    'VoltAgent/awesome-agent-skills',
    'davila7/claude-code-templates',
    'alirezarezvani/claude-skills',
    'ConardLi/garden-skills',
    'davepoon/buildwithclaude',
    'jeremylongshore/tons-of-skills-marketplace',
    'rohitg00/awesome-claude-code-toolkit',
    'softaworks/agent-toolkit',
    'cbrock84/headcount',
    'LeoYeAI/agent-master-skills',
    'feiskyer/claude-code-settings',
    'hashgraph-online/awesome-codex-plugins',
    'daymade/claude-code-skills',
  ],
};
const OPEN = new Set(['MIT', 'Apache-2.0', 'CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC']);

export const SOURCES = {
  jau123: {
    name: 'NanoBanana Trending Prompts',
    by: 'MeiGen.ai',
    url: 'https://github.com/jau123/nanobanana-trending-prompts',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  youmind: {
    name: 'Awesome Nano Banana Pro Prompts',
    by: 'YouMind OpenLab',
    url: 'https://github.com/YouMind-OpenLab/awesome-nano-banana-pro-prompts',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  picotrex: {
    name: 'Awesome Nano Banana Images',
    by: 'PicoTrex',
    url: 'https://github.com/PicoTrex/Awesome-Nano-Banana-images',
    license: 'Apache 2.0',
    licenseUrl: 'https://github.com/PicoTrex/Awesome-Nano-Banana-images/blob/main/LICENSE',
  },
  zerolugptimage: {
    name: 'Awesome GPT Image',
    by: 'ZeroLu',
    url: 'https://github.com/ZeroLu/awesome-gpt-image',
    license: 'MIT',
    licenseUrl: 'https://github.com/ZeroLu/awesome-gpt-image/blob/main/LICENSE',
  },
  zeroluseedance: {
    name: 'Awesome Seedance',
    by: 'ZeroLu',
    url: 'https://github.com/ZeroLu/awesome-seedance',
    license: 'MIT',
    licenseUrl: 'https://github.com/ZeroLu/awesome-seedance/blob/main/LICENSE',
  },
  zeroluseedance25: {
    name: 'Awesome Seedance 2.5',
    by: 'ZeroLu',
    url: 'https://github.com/ZeroLu/awesome-seedance-2.5',
    license: 'MIT',
    licenseUrl: 'https://github.com/ZeroLu/awesome-seedance-2.5/blob/main/LICENSE',
  },
  zerolu: {
    name: 'Awesome Nano Banana Pro',
    by: 'ZeroLu',
    url: 'https://github.com/ZeroLu/awesome-nanobanana-pro',
    license: 'MIT',
    licenseUrl: 'https://github.com/ZeroLu/awesome-nanobanana-pro/blob/main/LICENSE',
  },
  freestylefly: {
    name: 'Awesome GPT Image 2',
    by: 'freestylefly',
    url: 'https://github.com/freestylefly/awesome-gpt-image-2',
    license: 'MIT',
    licenseUrl: 'https://github.com/freestylefly/awesome-gpt-image-2/blob/main/LICENSE',
  },
  evolink: {
    name: 'Awesome GPT Image 2 API & Prompts',
    by: 'EvoLink AI',
    url: 'https://github.com/Evolink-AI/awesome-gpt-image-2-API-Prompts',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  learnprompt: {
    name: 'Awesome Seedance',
    by: 'LearnPrompt',
    url: 'https://github.com/LearnPrompt/awesome-seedance',
    license: 'MIT',
    licenseUrl: 'https://github.com/LearnPrompt/awesome-seedance/blob/main/LICENSE',
  },
  youmindseedance: {
    name: 'Awesome Seedance 2 Prompts',
    by: 'YouMind OpenLab',
    url: 'https://github.com/YouMind-OpenLab/awesome-seedance-2-prompts',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  oswseedance: {
    name: 'Awesome Seedance Prompts',
    by: 'opensource-works',
    url: 'https://github.com/opensource-works/awesome-seedance-prompts',
    license: 'MIT',
    licenseUrl: 'https://github.com/opensource-works/awesome-seedance-prompts/blob/main/LICENSE',
  },
  youmindgrok: {
    name: 'Awesome Grok Imagine Prompts',
    by: 'YouMind OpenLab',
    url: 'https://github.com/YouMind-OpenLab/awesome-grok-imagine-prompts',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  youmindgptimage2: {
    name: 'Awesome GPT Image 2',
    by: 'YouMind OpenLab',
    url: 'https://github.com/YouMind-OpenLab/awesome-gpt-image-2',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  youmindgptimage15: {
    name: 'Awesome GPT Image 1.5',
    by: 'YouMind OpenLab',
    url: 'https://github.com/YouMind-OpenLab/awesome-gpt-image-1.5',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  youmindseedream: {
    name: 'Awesome Seedream 4.5',
    by: 'YouMind OpenLab',
    url: 'https://github.com/YouMind-OpenLab/awesome-seedream-4.5',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  devanshug: {
    name: 'Awesome AI Image Prompts',
    by: 'devanshug2307',
    url: 'https://github.com/devanshug2307/Awesome-AI-Image-Prompts',
    license: 'MIT',
    licenseUrl: 'https://github.com/devanshug2307/Awesome-AI-Image-Prompts/blob/main/LICENSE',
  },
  evolinkh3: {
    name: 'Awesome MiniMax H3 Prompts',
    by: 'EvoLink AI',
    url: 'https://github.com/Evolink-AI/awesome-minimax-H3-prompts',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  youmindskill: {
    name: 'AI Image Prompts',
    by: 'YouMind OpenLab',
    url: 'https://github.com/YouMind-OpenLab/ai-image-prompts-skill',
    license: 'MIT',
    licenseUrl: 'https://github.com/YouMind-OpenLab/ai-image-prompts-skill/blob/main/LICENSE',
  },
  atlasomni: {
    name: 'Awesome Gemini Omni Prompts',
    by: 'Atlas Cloud',
    url: 'https://github.com/AtlasCloudAI/awesome-gemini-omni-prompts',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  ...Object.fromEntries(
    ATLAS.map(([, repo, , , model, source]) => [
      source,
      {
        name: `Awesome ${model} Prompts`,
        by: 'Atlas Cloud',
        url: `https://github.com/${repo}`,
        license: 'CC BY 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      },
    ]),
  ),
  promptschat: {
    name: 'prompts.chat',
    by: 'Fatih Kadir Akın & contributors',
    url: 'https://github.com/f/prompts.chat',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  voltagent: {
    name: 'Awesome Claude Code Subagents',
    by: 'VoltAgent',
    url: 'https://github.com/VoltAgent/awesome-claude-code-subagents',
    license: 'MIT',
    licenseUrl: 'https://github.com/VoltAgent/awesome-claude-code-subagents/blob/main/LICENSE',
  },
  wshobson: {
    name: 'Claude Code Agents',
    by: 'Seth Hobson',
    url: 'https://github.com/wshobson/agents',
    license: 'MIT',
    licenseUrl: 'https://github.com/wshobson/agents/blob/main/LICENSE',
  },
  geminisubagents: {
    name: 'Awesome Gemini CLI Subagents',
    by: 'Joseph Hampton',
    url: 'https://github.com/JosephHampton/awesome-gemini-cli-subagents',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  youmindgemini: {
    name: 'Awesome Gemini 3 Prompts',
    by: 'YouMind OpenLab',
    url: 'https://github.com/YouMind-OpenLab/awesome-gemini-3-prompts',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  mustvlad: {
    name: 'ChatGPT System Prompts',
    by: 'mustvlad',
    url: 'https://github.com/mustvlad/ChatGPT-System-Prompts',
    license: 'MIT',
    licenseUrl: 'https://github.com/mustvlad/ChatGPT-System-Prompts/blob/main/LICENSE',
  },
  fabric: {
    name: 'Fabric patterns',
    by: 'Daniel Miessler',
    url: 'https://github.com/danielmiessler/Fabric',
    license: 'MIT',
    licenseUrl: 'https://github.com/danielmiessler/Fabric/blob/main/LICENSE',
  },
  llmpromptlibrary: {
    name: 'LLM Prompt Library',
    by: 'abilzerian',
    url: 'https://github.com/abilzerian/LLM-Prompt-Library',
    license: 'MIT',
    licenseUrl: 'https://github.com/abilzerian/LLM-Prompt-Library/blob/main/LICENSE',
  },
  superdesign: {
    name: 'SuperDesign Prompts',
    by: 'Superdesign',
    url: 'https://github.com/superdesigndev/superdesign-prompts',
    license: 'MIT',
    licenseUrl: 'https://github.com/superdesigndev/superdesign-prompts/blob/main/LICENSE',
  },
  zsky: {
    name: 'ZSky Prompt Library',
    by: 'ZSky AI',
    url: 'https://github.com/zsky-ai/zsky-prompt-library',
    license: 'MIT',
    licenseUrl: 'https://github.com/zsky-ai/zsky-prompt-library/blob/master/LICENSE',
  },
  samux: {
    name: 'Awesome Prompts',
    by: 'samuxbuilds',
    url: 'https://github.com/samuxbuilds/awesome-prompts',
    license: 'MIT',
    licenseUrl: 'https://github.com/samuxbuilds/awesome-prompts/blob/main/LICENSE',
  },
  hodios: {
    name: 'Hodios (curated)',
    by: 'Hermes IDE',
    url: 'https://github.com/hermes-hq/hodios-dist',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  wuyoscar: {
    name: 'GPT Image Prompt Gallery',
    by: 'Wuyoscar',
    url: 'https://github.com/wuyoscar/GPT-Image2-Skill',
    license: 'MIT',
    licenseUrl: 'https://github.com/wuyoscar/GPT-Image2-Skill/blob/main/LICENSE',
  },
  songtianlun: {
    name: 'Awesome Prompts',
    by: 'TianLun Song',
    url: 'https://github.com/songtianlun/awesome-prompts',
    license: 'MIT',
    licenseUrl: 'https://github.com/songtianlun/awesome-prompts/blob/main/LICENSE',
  },
  imgedify: {
    name: 'Awesome GPT-4o Image Prompts',
    by: 'ImgEdify',
    url: 'https://github.com/ImgEdify/Awesome-GPT4o-Image-Prompts',
    license: 'MIT',
    licenseUrl: 'https://github.com/ImgEdify/Awesome-GPT4o-Image-Prompts/blob/main/LICENSE',
  },
  vigocookbook: {
    name: 'AI Visual Prompt Cookbook',
    by: 'VigoZhao (@VigoCreativeAI)',
    url: 'https://github.com/VigoZhao/AI-Visual-Prompt-Cookbook',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  yao: {
    name: 'Yao Open Prompts',
    by: 'Yao Jingang',
    url: 'https://github.com/yaojingang/yao-open-prompts',
    license: 'CC BY 4.0',
    licenseUrl: 'https://github.com/yaojingang/yao-open-prompts/blob/main/LICENSE',
  },
  codexsubagents: {
    name: 'Awesome Codex Subagents',
    by: 'VoltAgent',
    url: 'https://github.com/VoltAgent/awesome-codex-subagents',
    license: 'MIT',
    licenseUrl: 'https://github.com/VoltAgent/awesome-codex-subagents/blob/main/LICENSE',
  },
  furai: {
    name: 'Claude Code Subagents',
    by: '0xfurai',
    url: 'https://github.com/0xfurai/claude-code-subagents',
    license: 'MIT',
    licenseUrl: 'https://github.com/0xfurai/claude-code-subagents/blob/main/LICENSE',
  },
  lst97: {
    name: 'Claude Code Sub-Agents',
    by: 'lst97',
    url: 'https://github.com/lst97/claude-code-sub-agents',
    license: 'MIT',
    licenseUrl: 'https://github.com/lst97/claude-code-sub-agents/blob/main/LICENSE',
  },
  uiagents: {
    name: 'Frontend UI Design Agents',
    by: 'Mustafa Kendigüzel',
    url: 'https://github.com/mustafakendiguzel/claude-code-ui-agents',
    license: 'MIT',
    licenseUrl: 'https://github.com/mustafakendiguzel/claude-code-ui-agents/blob/main/LICENSE',
  },
  contentdesign: {
    name: 'Content Design Prompt Library',
    by: 'Adedayo Agarau',
    url: 'https://github.com/adedayoagarau/content-design-prompt-library',
    license: 'MIT',
    licenseUrl: 'https://github.com/adedayoagarau/content-design-prompt-library/blob/main/LICENSE',
  },
  aicmo: {
    name: 'AiCMO Marketing Prompt Collection',
    by: 'AiCMO',
    url: 'https://github.com/AICMO/AiCMO-Marketing-Prompt-Collection',
    license: 'Apache 2.0',
    licenseUrl: 'https://github.com/AICMO/AiCMO-Marketing-Prompt-Collection/blob/main/LICENSE',
  },
  copilot: {
    name: 'Awesome GitHub Copilot',
    by: 'GitHub',
    url: 'https://github.com/github/awesome-copilot',
    license: 'MIT',
    licenseUrl: 'https://github.com/github/awesome-copilot/blob/main/LICENSE',
  },
  patrickjs: {
    name: 'Awesome CursorRules',
    by: 'PatrickJS',
    url: 'https://github.com/PatrickJS/awesome-cursorrules',
    license: 'CC0 1.0',
    licenseUrl: 'https://github.com/PatrickJS/awesome-cursorrules/blob/main/LICENSE',
  },
  cursorrules: {
    name: 'Awesome Cursor Rules (MDC)',
    by: 'sanjeed5',
    url: 'https://github.com/sanjeed5/awesome-cursor-rules-mdc',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  anthropic: {
    name: 'Anthropic Skills',
    by: 'Anthropic',
    url: 'https://github.com/anthropics/skills',
    license: 'Per-skill license',
    licenseUrl: 'https://github.com/anthropics/skills',
  },
};

// Unified category slugs for image prompts. Labels live in src/i18n.ts.
export const CATEGORIES = [
  'portrait-avatar',
  'photography',
  'product-brand',
  'food-drink',
  'poster',
  'social-media',
  'infographic-ui',
  'illustration-3d',
  'comic-anime',
  'editorial',
  'creative',
];

const CAT_RULES = [
  [/profile|avatar|portrait|selfie|headshot/i, 'portrait-avatar'],
  [/food|drink/i, 'food-drink'],
  [/product|brand|e-?commerce|fashion/i, 'product-brand'],
  [/poster|flyer/i, 'poster'],
  [/social|youtube|thumbnail/i, 'social-media'],
  [/editorial|magazine|zine|collage/i, 'editorial'],
  [/infographic|ui|app|web|diagram|education|knowledge|workplace|productivity|typography/i, 'infographic-ui'],
  [/comic|storyboard|anime|manga/i, 'comic-anime'],
  [/photo|cinematic|realis/i, 'photography'],
  [/illustration|3d|game|render|interior|design|character/i, 'illustration-3d'],
];
const catFor = (label) => (CAT_RULES.find(([re]) => re.test(label)) || [null, 'creative'])[1];

// Video categories derived from title / description / prompt keywords.
// Title and description are scored higher than the long prompt text.
// All patterns use word boundaries to avoid partial matches (e.g. "ad" in "made").
const VIDEO_CAT_RULES = [
  [/\banime\b|\banimation\b|\banimated\b|\bcartoon\b|\bmanga\b|\bghibli\b|\bpixar\b|\bclaymation\b|\bstop\s*motion\b|\b3d\s*animation\b/i, 'anime and animation'],
  [/\bfilm\b|\bmovie\b|\bhollywood\b|\bcinematography\b|\bdrama\b|\bcinema\b|\btheatrical\b/i, 'cinematic'],
  [/\bproduct\b|\bad\b|\bcommercial\b|\bugc\b|\bshowcase\b|\breview\b|\bunboxing\b|\bbrand\b|\bfashion\b|\bbeauty\b|\bskincare\b/i, 'product and ads'],
  [/\bnature\b|\btravel\b|\blandscape\b|\bmountain\b|\bocean\b|\bforest\b|\bwildlife\b|\bscenic\b|\bvlog\b|\bjourney\b|\btrip\b|\bdestination\b/i, 'nature and travel'],
  [/\baction\b|\bfight\b|\bbattle\b|\bchase\b|\bsport\b|\bracing\b|\bexplosion\b|\bcombat\b/i, 'action'],
];
const videoCatFor = (title, desc, prompt) => {
  const scores = {};
  for (const [, cat] of VIDEO_CAT_RULES) scores[cat] = 0;
  const count = (re, text) => (text.match(re) || []).length;
  for (const [re, cat] of VIDEO_CAT_RULES) {
    const g = new RegExp(re.source, 'gi');
    scores[cat] += count(g, title) * 3; // title is most specific
    scores[cat] += count(g, desc) * 2;  // description next
    scores[cat] += count(g, prompt) * 1; // prompt text is longest, least weight
  }
  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : 'other';
};

// Keep the site family-friendly.
// Deliberately strict: a few harmless prompts are dropped as false positives.
const BLOCK = new RegExp(
  '\\b(' +
    [
      'lingerie|bikini|nude|naked|sexy|seductive|cleavage|underwear|bra|braless|bralette|erotic|sensual|nsfw|busty',
      "thong|camisole|victoria'?s secret|jailbreak|uncensored|porn\\w*|fetish|midriff|navel|sultry|alluring",
      'skin-?tight|crop top|plunging|backless|bodysuit|bodycon|swimsuit|swimwear|mini ?skirt|short shorts|thighs?',
      'curvy|hourglass|boudoir|low-cut|deep neckline|d[eé]collet\\w*|provocative|shirtless|topless|stockings|corset',
      'bust|hips|booty|flirt\\w*|temptress|pin-?up|see-through|sheer|tank top|tight (dress|top)',
      'bare (shoulders?|skin|legs|back|chest)|wet (hair|skin|shirt|look)',
    ].join('|') +
    ')\\b',
  'i',
);

const exists = (p) => access(p).then(() => true, () => false);

async function fetchSources() {
  await mkdir(SRC, { recursive: true });
  for (const [file, url] of Object.entries(FILES)) {
    const dest = path.join(SRC, file);
    if (!FETCH && (await exists(dest))) continue;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    await writeFile(dest, Buffer.from(await res.arrayBuffer()));
    console.log('downloaded', file);
  }
  const skills = path.join(SRC, 'anthropics-skills');
  if (!(await exists(skills))) {
    execFileSync('git', ['clone', '--depth', '1', '-q', 'https://github.com/anthropics/skills.git', skills]);
  } else if (FETCH) {
    try {
      execFileSync('git', ['-C', skills, 'pull', '-q', '--depth', '1']);
    } catch {
      // Shallow clone can diverge; re-clone cleanly.
      const { rm } = await import('node:fs/promises');
      await rm(skills, { recursive: true, force: true });
      execFileSync('git', ['clone', '--depth', '1', '-q', 'https://github.com/anthropics/skills.git', skills]);
      console.log('re-cloned anthropics/skills');
    }
  }
}

const slugify = (s) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');

function titleFromPrompt(prompt, fallback) {
  const line = prompt
    .split('\n')
    .map((l) => l.trim())
    .find((l) => /[a-zA-Z]{4}/.test(l) && !/^[{[\]}"]/.test(l));
  if (!line) return fallback;
  let t = line
    .replace(/\{argument name="[^"]*" default="([^"]*)"\}/g, '$1') // template slots read as their default
    .replace(/^[#>*\-\s]+/, '')
    .replace(/[*_`]/g, '');
  const stop = t.search(/[.!?:;](\s|$)/);
  if (stop > 20) t = t.slice(0, stop);
  if (t.length > 72) t = t.slice(0, 72).replace(/\s+\S*$/, '') + '…';
  return t.length > 12 ? t : fallback;
}

const tweetId = (url) => (url && url.match(/status\/(\d+)/) || [])[1];

function importJau123(raw) {
  const label = { nanobanana: 'Nano Banana', gptimage: 'GPT Image' };
  return JSON.parse(raw).map((x) => ({
    id: `m${x.id}`,
    title: titleFromPrompt(x.prompt, `${x.categories[0] || 'Prompt'} #${x.rank}`),
    desc: '',
    prompt: x.prompt.trim(),
    images: x.images?.length ? x.images : [x.image].filter(Boolean),
    cats: [...new Set(x.categories.map(catFor))],
    model: label[x.model] || x.model,
    author: x.author_name || x.author,
    authorUrl: x.author ? `https://x.com/${x.author}` : '',
    sourceUrl: x.source_url,
    date: x.date || '',
    likes: x.likes || 0,
    source: 'jau123',
  }));
}

// YouMind's image collections share one README layout; each is imported with its own model and source.
function importYoumind(md, { model = 'Nano Banana Pro', source = 'youmind', prefix = 'y' } = {}) {
  const parts = md.split(/^### No\. \d+: /m).slice(1);
  return parts.map((p) => {
    const heading = p.slice(0, p.indexOf('\n')).trim();
    const dash = heading.indexOf(' - ');
    const catLabel = dash > 0 ? heading.slice(0, dash) : '';
    const title = dash > 0 ? heading.slice(dash + 3) : heading;
    const desc = (p.match(/#### 📖 Description\s+([\s\S]*?)\n#### /) || [])[1]?.trim() || '';
    let prompt = (p.match(/#### 📝 Prompt\s+```[^\n]*\n([\s\S]*?)\n```\s*\n+#### /) || [])[1] || '';
    const images = [...p.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1]);
    const author = p.match(/\*\*Author:\*\* \[([^\]]+)\]\(([^)]+)\)/);
    // Some entries list their source as "(null)"; those have no link.
    const sourceUrl = (p.match(/\*\*Source:\*\* \[[^\]]+\]\((https?:[^)]+)\)/) || [])[1] || '';
    const published = (p.match(/\*\*Published:\*\* (.+)/) || [])[1] || '';
    const d = published ? new Date(published + ' UTC') : null;
    return {
      id: `${prefix}${tweetId(sourceUrl) || slugify(title)}`,
      title,
      desc,
      prompt: prompt.trim(),
      images,
      // Newer YouMind collections have no category in the heading, so the description helps place them.
      cats: [catFor(catLabel || (source === 'youmind' ? title : `${title} ${desc}`))],
      model,
      author: author?.[1] || '',
      authorUrl: author?.[2] || '',
      sourceUrl,
      date: d && !isNaN(d) ? d.toISOString().slice(0, 10) : '',
      likes: 0,
      source,
    };
  });
}

/**
 * PicoTrex's Nano Banana gallery (English README): "### Example N: [Title](post) (by [@handle](...))" under a
 * Nano Banana Pro or Nano Banana heading, then a table with the output picture (stored in the repository),
 * an optional "**Input:**" note and the prompt in a code block.
 */
function importPicotrex(md) {
  const repo = 'PicoTrex/Awesome-Nano-Banana-images';
  const out = [];
  const proEnd = md.search(/^## .*Nano Banana Examples/m);
  // A few headings have no link on the title, no space before "(by" or a second credit after the author.
  for (const m of md.matchAll(/^### (?:Example|Case) \d+: (?:\[([^\]]+)\]\(([^)]+)\)|([^(\n]+?))\s*(?:\(by \[@?([^\]]+)\](?:\(([^)\s]*)\))?[^\n]*)?\n([\s\S]*?)(?=^### |^## |(?![\s\S]))/gm)) {
    const [, linked, post = '', plain, handle, link = '', body] = m;
    const title = linked || plain;
    const prompt = (body.match(/```[^\n]*\n([\s\S]*?)\n```/) || [])[1]?.trim() || '';
    // The output picture, or a single picture of the input and output side by side ("case.jpg")
    const images = [...body.matchAll(/<img[^>]*\ssrc="(images\/[^"]*\/(?:output[^"/]*|case\.\w+))"/g)].map((x) => `${RAW}/${repo}/main/${x[1]}`);
    const input = (body.match(/^\*\*Input:\*\*\s*(.+)$/m) || [])[1]?.trim() || '';
    out.push({
      id: `pt${tweetId(post) || slugify(title)}`,
      title: title.trim(),
      desc: input ? `Input: ${input}` : '',
      prompt,
      images,
      cats: [catFor(`${title} ${prompt.slice(0, 300)}`)],
      model: proEnd > 0 && m.index < proEnd ? 'Nano Banana Pro' : 'Nano Banana',
      author: handle ? `@${handle.replace(/^@/, '')}` : '',
      // Their X profile from the handle (a few heading links point at someone else); a name with a space is an
      // author on Weibo or Xiaohongshu, who keeps the profile link the heading gives.
      authorUrl: handle && !/\s/.test(handle) ? `https://x.com/${handle.replace(/^@/, '')}` : /^https:\/\//.test(link) ? link : '',
      sourceUrl: /^https?:/.test(post) ? post : '',
      date: '',
      likes: 0,
      source: 'picotrex',
    });
  }
  return out;
}

/** Credit from a "Source" line in ZeroLu's READMEs: the X post and @handle, or else the name and link it gives (a blog or an article). */
function zeroluCredit(text) {
  const post = (text.match(/https:\/\/(?:x|twitter)\.com\/\w+\/status\/\d+[^\s)]*/) || [])[0] || '';
  const handle = (text.match(/\[@(\w+)\]/) || [])[1] || (post.match(/(?:x|twitter)\.com\/(\w+)\/status/) || [])[1] || '';
  if (handle) return { post, author: `@${handle}`, authorUrl: `https://x.com/${handle}` };
  const link = text.match(/\[([^\]]+)\]\((https?:[^)\s]+)\)/);
  const name = (text.match(/Source:\**\s*([^[*]+?)\s+-\s+\[/) || [])[1] || link?.[1] || '';
  return { post: link?.[2] || '', author: name.trim(), authorUrl: link?.[2] || '' };
}

/**
 * ZeroLu's GPT Image gallery: "## Section" headings, "### Title" items with the picture (alone, or the
 * last column of a "Nano Banana 2 | GPT-Image" comparison), a ```text prompt and a Source line.
 */
function importZeroluGptImage(md) {
  const repo = 'ZeroLu/awesome-gpt-image';
  const out = [];
  for (const sec of md.split(/^## /m).slice(1)) {
    const secTitle = sec.slice(0, sec.indexOf('\n')).replace(/^[^\w]+/, '').trim();
    for (const p of sec.split(/^### /m).slice(1)) {
      const title = p.slice(0, p.indexOf('\n')).trim();
      const prompt = (p.match(/\*\*Prompt:\*\*\s*\n```[^\n]*\n([\s\S]*?)\n```/) || [])[1]?.trim() || '';
      const pics = [...p.matchAll(/<img[^>]*\ssrc="([^"]+)"|!\[[^\]]*\]\(([^)\s]+)\)/g)].map((m) => m[1] || m[2]);
      // In a comparison table the GPT Image picture is the last one.
      const pic = pics.at(-1);
      if (!pic || !prompt) continue;
      const sourceLine = (p.match(/^\*{0,2}Source:?\*{0,2}.*$/m) || [''])[0];
      const { post, author, authorUrl } = zeroluCredit(sourceLine);
      out.push({
        id: `zg${tweetId(post) || slugify(title)}`,
        title,
        desc: '',
        prompt,
        images: [/^https?:/.test(pic) ? pic : `${RAW}/${repo}/main/${pic.replace(/^\.?\//, '')}`],
        cats: [catFor(`${secTitle} ${title}`)],
        model: 'GPT Image 2',
        author,
        authorUrl,
        sourceUrl: post,
        date: '',
        likes: 0,
        source: 'zerolugptimage',
      });
    }
  }
  return out;
}

/**
 * ZeroLu's Seedance libraries. 2.0: "### 1.1. Title", an italic summary, the prompt, the clip's
 * user-attachments link and a Source line. 2.5: "### Title" with "#### Result Video", "#### Source" and
 * "#### Prompt (Original English)" parts.
 */
function importZeroluSeedance(md, { model, source, prefix }) {
  const out = [];
  for (const sec of md.split(/^## (?=\d+\. )/m).slice(1)) {
    for (const p of sec.split(/^### (?:\d+\.\d+\.? )?/m).slice(1)) {
      const title = p.slice(0, p.indexOf('\n')).trim();
      const desc = (p.match(/^\*([^*\n][^\n]*?)\*\s*$/m) || [])[1] || '';
      // The English prompt: the block under "Prompt (Original English)" when there is one, else the first.
      const english = p.split(/^#### Prompt \(Original English\)/m)[1] ?? p;
      const prompt = (english.match(/```[^\n]*\n([\s\S]*?)\n```/) || [])[1]?.trim() || '';
      const video = (p.match(/^https:\/\/github\.com\/user-attachments\/assets\/[\w-]+$/m) || [])[0] || '';
      const sourceLine = (p.match(/^\*?Source:.*$|^#### Source\s*\n+(.+)$/m) || [''])[0];
      const { post, author, authorUrl } = zeroluCredit(sourceLine);
      out.push({
        id: `${prefix}${tweetId(post) || slugify(title)}`,
        title,
        desc: /^Source:/.test(desc) ? '' : desc,
        prompt,
        cats: [videoCatFor(title, desc, prompt)],
        poster: '',
        video,
        model,
        author,
        authorUrl,
        sourceUrl: post,
        date: '',
        likes: 0,
        source,
      });
    }
  }
  return out;
}

function importZerolu(md) {
  const out = [];
  const sections = md.split(/^## (?=\d+\. )/m).slice(1);
  for (const sec of sections) {
    const secTitle = sec.slice(0, sec.indexOf('\n')).replace(/^\d+\.\s*/, '').trim();
    const items = sec.split(/^### \d+\.\d+\.? /m).slice(1);
    for (const p of items) {
      const title = p.slice(0, p.indexOf('\n')).trim();
      const desc = (p.match(/^\*([^*\n][^\n]*?)\*\s*$/m) || [])[1] || '';
      const prompt = (p.match(/```[^\n]*\n([\s\S]*?)\n```/) || [])[1] || '';
      const images = [...p.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
      const src = p.match(/\*Source: \[([^\]]+)\]\(([^)]+)\)/);
      const handle = src?.[1]?.startsWith('@') ? src[1].slice(1) : '';
      out.push({
        id: `z${tweetId(src?.[2]) || slugify(title)}`,
        title,
        desc: /^Source:/.test(desc) ? '' : desc,
        prompt: prompt.trim(),
        images,
        cats: [catFor(secTitle)],
        model: 'Nano Banana Pro',
        author: handle ? `@${handle}` : src?.[1] || '',
        authorUrl: handle ? `https://x.com/${handle}` : '',
        sourceUrl: src?.[2] || '',
        date: '',
        likes: 0,
        source: 'zerolu',
      });
    }
  }
  return out;
}

// The site is English and Malay: skip prompts written mostly in Chinese, Japanese or Korean.
const english = (s) => (s.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length / Math.max(1, s.length) < 0.05;
const xUrl = (handle) => (handle?.startsWith('@') ? `https://x.com/${handle.slice(1)}` : '');

function importFreestylefly(raw) {
  // Titles in this collection are Chinese, so the title is taken from the prompt's first line.
  return JSON.parse(raw)
    .cases.filter((c) => c.prompt && english(c.prompt))
    .map((c) => ({
      id: `f${tweetId(c.sourceUrl) || c.id}`,
      title: titleFromPrompt(c.prompt, `${c.category} #${c.id}`),
      desc: '',
      prompt: c.prompt.trim(),
      images: c.image ? [`${RAW}/freestylefly/awesome-gpt-image-2/main/data${c.image}`] : [],
      cats: [catFor(c.category)],
      model: 'GPT Image 2',
      author: c.sourceLabel || '',
      authorUrl: xUrl(c.sourceLabel),
      sourceUrl: c.sourceUrl || '',
      date: '',
      likes: 0,
      source: 'freestylefly',
    }));
}

function importEvolink(md) {
  // Cases sit under category anchors; a prompt may itself contain "## " lines, so split on case headings only.
  const out = [];
  const marks = [...md.matchAll(/^<a id="category-([a-z-]+)"><\/a>|^### Case \d+: (.*)$/gm)];
  let cat = '';
  marks.forEach((m, i) => {
    if (m[1]) return void (cat = m[1]);
    const body = md.slice(m.index, marks[i + 1]?.index ?? md.length);
    const head = m[2].match(/^\[(.+?)\]\((\S+?)\)(?: \(by \[([^\]]+)\]\(([^)]+)\)\))?/);
    if (!head) return;
    const prompt = (body.match(/\*\*Prompt:\*\*\s*\n+```[^\n]*\n([\s\S]*?)\n```/) || [])[1] || '';
    // Some cases reference images by a path inside the repo; make those absolute so they load from our pages.
    const images = [...body.matchAll(/<img src="([^"]+)"/g)]
      .map((x) => x[1])
      .filter((u) => !/shields\.io/.test(u))
      .map((u) => (/^https?:\/\//.test(u) ? u : `${RAW}/Evolink-AI/awesome-gpt-image-2-API-Prompts/main/${u.replace(/^\.?\//, '')}`));
    out.push({
      id: `e${tweetId(head[2]) || slugify(head[1])}`,
      title: head[1].trim(),
      desc: '',
      prompt: prompt.trim(),
      images: [...new Set(images)],
      cats: [catFor(`${cat} ${head[1]}`)],
      model: 'GPT Image 2',
      author: head[3] || '',
      authorUrl: head[4] || '',
      sourceUrl: head[2],
      date: '',
      likes: 0,
      source: 'evolink',
    });
  });
  return out.filter((x) => english(x.prompt) && english(x.title));
}

function importDevanshug(md) {
  // Numbered sections hold "### 1.2. Title" items: image, one-line summary, prompt (often JSON), X source.
  // The collection names no model per prompt, so it is read from the text when one is mentioned.
  const out = [];
  for (const sec of md.split(/^## (?=\d+\. )/m).slice(1)) {
    const secTitle = sec.slice(0, sec.indexOf('\n')).replace(/^\d+\.\s*/, '').replace(/[^\w &-]/g, '').trim();
    for (const p of sec.split(/^### \d+\.\d+\.? /m).slice(1)) {
      const title = p.slice(0, p.indexOf('\n')).trim();
      const images = [...p.matchAll(/!\[[^\]]*\]\((https?:[^)\s]+)\)/g)].map((m) => m[1]);
      const desc = (p.match(/!\[[^\]]*\]\([^)]+\)\s*\n+([^\n*!#`][^\n]+)/) || [])[1]?.trim() || '';
      const prompt = (p.match(/\*\*Prompt:\*\*\s*\n+```[^\n]*\n([\s\S]*?)\n```/) || [])[1] || '';
      const src = p.match(/\*\*Source:\*\* \[([^\]]+)\]\((https?:[^)]+)\)/);
      const text = `${title} ${desc} ${prompt}`;
      const model = /nano banana pro/i.test(text)
        ? 'Nano Banana Pro'
        : /nano banana/i.test(text)
          ? 'Nano Banana'
          : /gpt[- ]?image/i.test(text)
            ? 'GPT Image'
            : 'Any image model';
      out.push({
        id: `d${tweetId(src?.[2]) || slugify(title)}`,
        title,
        desc,
        prompt: prompt.trim(),
        images,
        cats: [catFor(`${secTitle} ${title}`)],
        model,
        author: src?.[1] || '',
        authorUrl: src?.[2]?.match(/^https:\/\/x\.com\/[^/]+/)?.[0] || '',
        sourceUrl: src?.[2] || '',
        date: '',
        likes: 0,
        source: 'devanshug',
      });
    }
  }
  return out.filter((x) => english(x.prompt) && english(x.title));
}

// EvoLink's video collections: "### Case N: [Title](link) (by [author](url)) `mode`", a clip, then the prompt.
// `only` keeps cases whose mode matches, e.g. text-to-video, since the others need the user's own input media.
function importEvolinkVideos(md, { model, source, prefix, only }) {
  return md
    .split(/^### Case \d+: /m)
    .slice(1)
    .map((p) => {
      const head = p.slice(0, p.indexOf('\n'));
      const m = head.match(/^\[(.+?)\]\((\S+?)\)(?: \(by \[([^\]]+)\]\(([^)]+)\)\))?\s*(?:`([^`]*)`)?/);
      if (!m || (only && !only.test(m[5] || ''))) return null;
      const prompt = (p.match(/\*\*Prompt:\*\*[\s\S]*?```[^\n]*\n([\s\S]*?)\n```/) || [])[1] || '';
      const video = (p.match(/<video src="([^"]+)"/) || p.match(/href="([^"]+\.mp4)"/) || [])[1] || '';
      const onX = /^https:\/\/(x|twitter)\.com\//.test(m[2]);
      return {
        id: `${prefix}${tweetId(m[2]) || slugify(m[1])}`,
        title: m[1].trim(),
        desc: '',
        prompt: prompt.trim(),
        cats: [videoCatFor(m[1], '', prompt)],
        poster: '',
        video,
        model,
        author: m[3] || '',
        authorUrl: m[4] || '',
        sourceUrl: onX ? m[2] : '',
        date: '',
        likes: 0,
        source,
      };
    })
    .filter((x) => x && english(x.prompt) && english(x.title));
}

function importAtlasOmni(raw) {
  // Only the collection's own text-to-video examples: its "Twitter Community" entries are post text, not
  // prompts, and the others edit a video or image the user supplies.
  const j = JSON.parse(raw);
  const list = Array.isArray(j) ? j : j.prompts || Object.values(j)[0];
  return list
    .filter((x) => x.video_url && x.category === 'Atlas Generated T2V' && x.prompt && x.title)
    .map((x) => ({
      id: `a${x.id}`,
      title: x.title.trim(),
      desc: (x.description || '').trim(),
      prompt: x.prompt.trim(),
      cats: [videoCatFor(x.title, x.description || '', x.prompt)],
      poster: '',
      video: x.video_url,
      model: 'Gemini Omni',
      author: 'Atlas Cloud',
      authorUrl: 'https://www.atlascloud.ai',
      sourceUrl: '',
      date: '',
      likes: 0,
      source: 'atlasomni',
    }))
    .filter((x) => english(x.prompt) && english(x.title));
}

// What keeps an Atlas entry off the site:
//  - categories that edit, restyle or follow media the user supplies;
const ATLAS_EDIT_CAT = /reference|edit|remix|voice clon|transfer|retouch|restoration|multi-image|multi-asset|id photo|precision/i;
//  - prompts that only work with the user's own image, clip or sketch;
const ATLAS_USES_INPUT = new RegExp(
  [
    String.raw`<<<|@\s?(image|video|audio)\s?\d`,
    String.raw`\b(attached|uploaded|reference (image|frame|video|photo|clip)s?|(image|video|audio|photo) ?[1-9]\b)`,
    String.raw`\b(the|this|my|these) (sketch|image|photo|picture|selfie|clip|footage|keyframe)s?\b`,
    String.raw`\bsupplied\b|\bprovided (image|photo|frame|video|clip)|\bin the same style\b`,
    String.raw`^(please )?(modify|remove|change|replace|restore|transform|convert|edit|turn|keep|add|based on|using the|use the|refer)\b`,
  ].join('|'),
  'i',
);
//  - X post text around a prompt rather than the prompt (links, hashtags, mentions, emoji, model talk);
const ATLAS_POST_TEXT = new RegExp(
  [
    String.raw`https?:\/\/|#\w|(^|\s)@\w|\bvs\.?\s`,
    String.raw`[\u{1F300}-\u{1FAFF}\u{2300}-\u{23FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]`,
    String.raw`\b(seedance|happy ?horse|hailuo|minimax|seedream|wan ?[23]|kling|veo ?\d|sora|nano banana|gpt[- ]?image|midjourney)\b`,
    String.raw`\b(i made|made (this|with|using)|created (on|with|using)|generated (on|with|by|using)|check (it )?out|link (below|in)|prompt ?(below|:)|test(ed|ing)? (it|this|the)|here'?s (a|the|my)|template|play around)\b`,
    String.raw`^\d+[.)]\s`,
    String.raw`(^|[.!?:]\s+)(i|i'm|i've|i'd|i am|my|we|we're|we've)\s|\bi[’']m (excited|watching|so)\b`,
    String.raw`\bmy (new|first|latest) (series|video|film|short|clip)|\bis live\b|\bnotes:`,
  ].join('|'),
  'iu',
);
// Titles Atlas cut from the first words of a post end mid-sentence ("I Built A Little Short Scene For A").
const ATLAS_CUT_TITLE = /\b(for|because|a|an|the|on|and|of|to|with|in|i|my|is|this|that|but|so)$/i;
//  - prompts in another language written in Latin script (the shared english() only catches CJK).
const ROMANCE = /\b(el|los|las|una|une|des|avec|pour|est|sur|dans|und|der|die|mit|uma|com|para|del|con)\b/gi;
const ENGLISH = /\b(the|and|with|of|in|a|on|is)\b/gi;
const latinEnglish = (s) => (s.match(ROMANCE) || []).length * 2 < Math.max(4, (s.match(ENGLISH) || []).length);
// &amp; goes last, so "&amp;lt;" becomes "&lt;" and not "<".
const decodeEntities = (s) =>
  s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function importAtlas(raw, { kind, model, source, prefix }) {
  // Atlas Cloud collects prompts from X and from the model makers' own pages, each with what it made.
  // An X entry credits its poster and links the post; the others credit the maker named in the data,
  // or Atlas Cloud where the data names only an internal batch id ("hh_017_v8", "community").
  const j = JSON.parse(raw);
  const list = Array.isArray(j) ? j : j.prompts || Object.values(j).find(Array.isArray);
  return list
    .filter((x) => {
      const media = kind === 'video' ? x.video_url : x.image_url;
      if (!media || !x.prompt || !x.title || (x.reference_images?.length || 0) + (x.reference_videos?.length || 0)) return false;
      const prompt = decodeEntities(x.prompt).trim();
      return (
        prompt.length >= 40 &&
        !ATLAS_EDIT_CAT.test(x.category || '') &&
        !ATLAS_USES_INPUT.test(prompt) &&
        !ATLAS_POST_TEXT.test(prompt) &&
        !ATLAS_CUT_TITLE.test(x.title.trim()) &&
        english(prompt) &&
        english(x.title) &&
        latinEnglish(prompt)
      );
    })
    .map((x) => {
      const link = x.source_link || '';
      const onX = /^https:\/\/(x|twitter)\.com\/[^/]+\/status\/\d+/.test(link);
      const named = x.author_name && !/^(community|(hh|tw)_\d+(_v\d+)?)$/i.test(x.author_name.trim());
      const author = onX || named ? x.author_name.trim() : 'Atlas Cloud';
      const title = decodeEntities(x.title).replace(/\s+V\d+$/, '').trim();
      const prompt = decodeEntities(x.prompt).trim();
      const desc = decodeEntities(x.description || '').trim();
      const common = {
        id: `${prefix}${tweetId(link) || String(x.id).toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        title,
        desc,
        prompt,
        model,
        author,
        authorUrl: onX ? link.replace(/\/status\/.*$/, '').replace('twitter.com', 'x.com') : author === 'Atlas Cloud' ? 'https://www.atlascloud.ai' : '',
        sourceUrl: onX ? link : '',
        date: '',
        likes: 0,
        source,
      };
      return kind === 'video'
        ? { ...common, cats: [videoCatFor(title, desc, prompt)], poster: '', video: x.video_url }
        : { ...common, cats: [catFor(`${x.category || ''} ${title}`)], images: [x.image_url] };
    });
}
const ATLAS_SOURCES = new Set(ATLAS.map((a) => a[5]));
const atlas = async (kind) =>
  (
    await Promise.all(
      ATLAS.filter((a) => a[3] === kind).map(async ([file, , , , model, source, prefix]) =>
        importAtlas(await read(file), { kind, model, source, prefix }),
      ),
    )
  ).flat();
// Sample media from the Atlas collections that no longer loads (checked when they were added).
const ATLAS_DEAD = new Set(JSON.parse(await readFile(path.join(ROOT, 'scripts', 'atlas-dead-media.json'), 'utf8')));

function importYoumindSkill(raw, cat) {
  // Community prompts collected by YouMind, each with the image it made. The data names no author or
  // model, so the collection is credited and the model is left open. Prompts that need the user's own
  // reference image are left out.
  return JSON.parse(raw)
    .filter((x) => !x.needReferenceImages && x.content && x.title && x.sourceMedia?.length)
    .map((x) => ({
      id: `p${x.id}`,
      title: x.title.trim(),
      desc: (x.description || '').trim(),
      prompt: x.content.trim(),
      images: x.sourceMedia.filter((u) => /\.(jpe?g|png|webp)(\?|$)/i.test(u)),
      cats: [cat],
      model: 'Any image model',
      author: '',
      authorUrl: '',
      sourceUrl: '',
      date: '',
      likes: 0,
      source: 'youmindskill',
    }))
    .filter((x) => english(x.prompt) && english(x.title));
}

function importLearnPrompt(raw) {
  return JSON.parse(raw)
    .cases.filter((c) => c.mediaType === 'video' && c.titleEn && c.promptFull && english(c.promptFull))
    .map((c) => ({
      id: `l${tweetId(c.sourceUrl) || c.slug}`,
      title: c.titleEn.trim(),
      desc: (c.summaryEn || '').trim(),
      prompt: c.promptFull.trim(),
      cats: [videoCatFor(c.titleEn, c.summaryEn || '', c.promptFull)],
      poster: c.posterUrl || '',
      video: c.mediaUrl || '',
      model: c.models?.[0] || 'Seedance',
      author: c.creator || '',
      authorUrl: xUrl(c.creator),
      sourceUrl: c.sourceUrl || '',
      date: (c.sourcePublishedAt || '').slice(0, 10),
      likes: c.weightedInteractions || 0,
      source: 'learnprompt',
    }));
}

function importYoumindVideos(md, videoMap, { idParam, model, source, prefix }) {
  const videos = JSON.parse(videoMap).prompts || {};
  return md
    .split(/^### /m)
    .slice(1)
    .filter((p) => p.includes('#### 📝 Prompt'))
    .map((p) => {
      const title = p.slice(0, p.indexOf('\n')).replace(/^No\. \d+:\s*/, '').trim();
      const desc =
        (p.match(/#### 📖 Description\s+([\s\S]*?)\n#### /) || [])[1]?.trim() || (p.match(/^> (.+)$/m) || [])[1]?.trim() || '';
      const prompt = (p.match(/#### 📝 Prompt\s+```[^\n]*\n([\s\S]*?)\n```/) || [])[1] || '';
      const poster = ([...p.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1]).find((u) => !/shields\.io/.test(u))) || '';
      const id = (p.match(new RegExp(idParam + '\\?id=(\\d+)')) || [])[1] || '';
      const author = p.match(/\*\*Author:\*\* \[([^\]]+)\]\(([^)]+)\)/);
      const sourceUrl = (p.match(/\*\*Source:\*\* \[[^\]]+\]\(([^)]+)\)/) || [])[1] || '';
      const published = (p.match(/\*\*Published:\*\* ([A-Za-z]+ \d+, \d{4})/) || [])[1] || '';
      const d = published ? new Date(published + ' UTC') : null;
      return {
        id: `${prefix}${tweetId(sourceUrl) || id || slugify(title)}`,
        title,
        desc,
        prompt: prompt.trim(),
        cats: [videoCatFor(title, desc, prompt)],
        poster,
        video: videos[id] || '',
        model,
        author: author?.[1] || '',
        authorUrl: author?.[2] || '',
        sourceUrl,
        date: d && !isNaN(d) ? d.toISOString().slice(0, 10) : '',
        likes: 0,
        source,
      };
    })
    .filter((x) => english(x.prompt) && english(x.title));
}

function importOswSeedance(raw, mirrorRaw) {
  // Seedance posts collected from X. Only posts whose prompt was published are used; the clip and
  // poster come from the collection's own mirror, falling back to the post's media.
  const mirror = JSON.parse(mirrorRaw);
  return JSON.parse(raw)
    .filter((x) => x.prompt && x.title && english(x.prompt) && english(x.title))
    .map((x) => ({
      id: `w${x.id}`,
      title: x.title.trim(),
      desc: '',
      prompt: x.prompt.trim(),
      cats: [videoCatFor(x.title, '', x.prompt)],
      poster: mirror[x.id]?.poster || x.video?.thumbnail || '',
      video: mirror[x.id]?.mp4 || x.video?.url || '',
      model: x.model || 'Seedance',
      author: x.author?.name || (x.author?.handle ? `@${x.author.handle}` : ''),
      authorUrl: x.author?.url || '',
      sourceUrl: x.url || '',
      date: x.date || '',
      likes: x.stats?.likes || 0,
      source: 'oswseedance',
    }));
}

async function importCommunity() {
  // Cached in sources/ so a normal import makes no API calls.
  const cache = path.join(SRC, 'community-skills.json');
  if (FETCH || !(await exists(cache))) {
    const rows = [];
    for (const [topic, repos] of Object.entries(COMMUNITY)) {
      for (const repo of repos) {
        // Without a token GitHub allows 60 calls an hour; set GITHUB_TOKEN to lift that.
        const auth = process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
        const res = await fetch(`https://api.github.com/repos/${repo}`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'prompt-gallery-import', ...auth } });
        // A rate limit would leave most repositories out, so stop rather than write a partial list.
        if (res.status === 403 || res.status === 429) throw new Error(`GitHub rate limit at ${repo}; set GITHUB_TOKEN and run again`);
        if (!res.ok) {
          console.warn('skipped', repo, res.status);
          continue;
        }
        const r = await res.json();
        rows.push({
          name: r.name,
          by: r.owner.login,
          description: (r.description || '').replace(/\s+/g, ' ').trim(),
          license: LICENSE_FIX[repo] || r.license?.spdx_id || '',
          stars: r.stargazers_count,
          topic,
          url: r.html_url,
        });
      }
    }
    await writeFile(cache, JSON.stringify(rows, null, 2));
  }
  return JSON.parse(await readFile(cache, 'utf8'))
    .filter((s) => OPEN.has(s.license) && s.description && english(s.description))
    .sort((a, b) => b.stars - a.stars);
}

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const head = rows.shift();
  return rows.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

function importPromptsChat(csv) {
  return parseCsv(csv).map((r) => ({
    title: r.act.trim(),
    prompt: r.prompt.trim(),
    type: (r.type || 'TEXT').toLowerCase(),
    forDevs: r.for_devs === 'TRUE',
    desc: '',
    model: 'ChatGPT',
    source: 'promptschat',
    author: r.contributor.trim() ? `@${r.contributor.trim()}` : '',
    authorUrl: r.contributor.trim() ? `https://github.com/${r.contributor.trim()}` : '',
    sourceUrl: '',
  }));
}

async function importSkills() {
  const dir = path.join(SRC, 'anthropics-skills', 'skills');
  const out = [];
  for (const name of (await readdir(dir)).sort()) {
    const file = path.join(dir, name, 'SKILL.md');
    if (!(await exists(file))) continue;
    const md = (await readFile(file, 'utf8')).replace(/\r\n/g, '\n');
    const fm = (md.match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || '';
    // description may be a plain scalar or a block scalar (> or |)
    // Each block line starts with one space or tab and runs to its newline, so the match can't backtrack.
    const m = fm.match(/^description:[ \t]*(?:[>|][-+]?[ \t]*\n((?:[ \t][^\n]*(?:\n|$))+)|([^\n]*))$/m);
    const description = (m?.[1] || m?.[2] || '').replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim();
    const licFile = path.join(dir, name, 'LICENSE.txt');
    const lic = (await exists(licFile)) ? await readFile(licFile, 'utf8') : '';
    // 'apache' | 'proprietary' | 'none' — labels live in src/i18n.ts
    const license = /Apache License/i.test(lic) ? 'apache' : lic ? 'proprietary' : 'none';
    out.push({
      name,
      description,
      license,
      
      url: `https://github.com/anthropics/skills/tree/main/skills/${name}`,
    });
  }
  return out;
}

// ---------- Text prompt collections kept as shallow git clones under sources/ ----------
// name -> [repository, sparse path (only that folder is checked out) or null]
const TEXT_REPOS = {
  'repo-VoltAgent_awesome-claude-code-subagents': ['VoltAgent/awesome-claude-code-subagents', null],
  'repo-wshobson_agents': ['wshobson/agents', null],
  'repo-JosephHampton_awesome-gemini-cli-subagents': ['JosephHampton/awesome-gemini-cli-subagents', null],
  'repo-mustvlad_ChatGPT-System-Prompts': ['mustvlad/ChatGPT-System-Prompts', null],
  'repo-abilzerian_LLM-Prompt-Library': ['abilzerian/LLM-Prompt-Library', null],
  'repo-fabric': ['danielmiessler/Fabric', 'data/patterns'],
  'repo-zsky-ai_zsky-prompt-library': ['zsky-ai/zsky-prompt-library', 'categories'],
  'repo-samuxbuilds_awesome-prompts': ['samuxbuilds/awesome-prompts', 'prompts'],
  'repo-hermes-hq_hodios-dist': ['hermes-hq/hodios-dist', 'paste'],
  'repo-wuyoscar_GPT-Image2-Skill': ['wuyoscar/GPT-Image2-Skill', null],
  'repo-songtianlun_awesome-prompts': ['songtianlun/awesome-prompts', null],
  'repo-ImgEdify_Awesome-GPT4o-Image-Prompts': ['ImgEdify/Awesome-GPT4o-Image-Prompts', null],
  'repo-yaojingang_yao-open-prompts': ['yaojingang/yao-open-prompts', 'prompts-en'],
  'repo-VoltAgent_awesome-codex-subagents': ['VoltAgent/awesome-codex-subagents', null],
  'repo-0xfurai_claude-code-subagents': ['0xfurai/claude-code-subagents', null],
  'repo-lst97_claude-code-sub-agents': ['lst97/claude-code-sub-agents', null],
  'repo-mustafakendiguzel_claude-code-ui-agents': ['mustafakendiguzel/claude-code-ui-agents', null],
  'repo-adedayoagarau_content-design-prompt-library': ['adedayoagarau/content-design-prompt-library', null],
  'repo-AICMO_AiCMO-Marketing-Prompt-Collection': ['AICMO/AiCMO-Marketing-Prompt-Collection', null],
  'repo-sanjeed5_awesome-cursor-rules-mdc': ['sanjeed5/awesome-cursor-rules-mdc', 'rules-mdc'],
  'repo-PatrickJS_awesome-cursorrules': ['PatrickJS/awesome-cursorrules', 'rules'],
  'repo-github_awesome-copilot': ['github/awesome-copilot', ['/instructions/', '/agents/']],
  // Over 1 GB with its sample pictures: only the prompts and style files are checked out.
  'repo-VigoZhao_AI-Visual-Prompt-Cookbook': ['VigoZhao/AI-Visual-Prompt-Cookbook', ['/docs/copy-prompts/', '/styles/*/style.json']],
};

async function fetchTextRepos() {
  for (const [dir, [repo, sparse]] of Object.entries(TEXT_REPOS)) {
    const dest = path.join(SRC, dir);
    if (await exists(dest)) {
      if (FETCH) {
        // fetch + reset, not pull: a shallow clone cannot merge when the upstream history was rewritten.
        execFileSync('git', ['-C', dest, 'fetch', '-q', '--depth', '1', 'origin', 'HEAD']);
        execFileSync('git', ['-C', dest, 'reset', '-q', '--hard', 'FETCH_HEAD']);
      }
      continue;
    }
    const url = `https://github.com/${repo}.git`;
    if (sparse) {
      execFileSync('git', ['clone', '--depth', '1', '-q', '--filter=blob:none', '--sparse', url, dest]);
      // A list is a set of file patterns; a single string is one folder.
      const args = Array.isArray(sparse) ? ['--no-cone', ...sparse] : [sparse];
      execFileSync('git', ['-C', dest, 'sparse-checkout', 'set', ...args]);
    } else {
      execFileSync('git', ['clone', '--depth', '1', '-q', url, dest]);
    }
    console.log('cloned', repo);
  }
}

/** Every .md file under a folder, as paths relative to it with forward slashes. */
async function walkMd(dir, rel = '') {
  const out = [];
  for (const e of await readdir(path.join(dir, rel), { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...(await walkMd(dir, p)));
    else if (e.name.endsWith('.md')) out.push(p);
  }
  return out.sort();
}

/** Split a markdown file into its YAML front matter (name and description only) and body. */
function frontMatter(raw) {
  const md = raw.replace(/\r\n/g, '\n');
  const m = md.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { data: {}, body: md.trim() };
  const pick = (key) => {
    const v = m[1].match(new RegExp(`^${key}:\\s*(?:[>|][-+]?\\s*\\n((?:[ \\t]+.*\\n?)+)|(.*))$`, 'm'));
    return (v?.[1] || v?.[2] || '').replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim();
  };
  return { data: { name: pick('name'), description: pick('description') }, body: md.slice(m[0].length).trim() };
}

const ACRONYMS = {
  api: 'API', ui: 'UI', ux: 'UX', sql: 'SQL', ml: 'ML', ai: 'AI', seo: 'SEO', ios: 'iOS', php: 'PHP', css: 'CSS', html: 'HTML',
  cli: 'CLI', sre: 'SRE', qa: 'QA', llm: 'LLM', mcp: 'MCP', tdd: 'TDD', aws: 'AWS', gcp: 'GCP', hr: 'HR', pr: 'PR', ci: 'CI',
  cd: 'CD', json: 'JSON', yaml: 'YAML', graphql: 'GraphQL', devops: 'DevOps', mlops: 'MLOps', javascript: 'JavaScript',
  typescript: 'TypeScript', nextjs: 'Next.js', dotnet: '.NET', csharp: 'C#', cpp: 'C++', iot: 'IoT', rag: 'RAG', cto: 'CTO',
  mongodb: 'MongoDB', postgresql: 'PostgreSQL', mysql: 'MySQL', nodejs: 'Node.js', vuejs: 'Vue.js',
  nlp: 'NLP', kpi: 'KPI', saas: 'SaaS', b2b: 'B2B', osint: 'OSINT', pdf: 'PDF', dx: 'DX', wcag: 'WCAG', k8s: 'Kubernetes',
};
/** "api-designer" or "analyze_bill_short" -> "API Designer", "Analyze Bill Short". */
const humanize = (name) =>
  name
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => ACRONYMS[w.toLowerCase()] || w[0].toUpperCase() + w.slice(1))
    .join(' ');

const textEntry = (x) => ({ type: 'text', forDevs: false, desc: '', author: '', authorUrl: '', sourceUrl: '', ...x });

/** Agent and command prompts stored as markdown files with front matter (Claude Code, Gemini CLI). */
async function importAgentFiles({ repoDir, match, kind, model, source, repo, suffix = '' }) {
  const root = path.join(SRC, repoDir);
  const out = [];
  for (const rel of await walkMd(root)) {
    if (!match.test(rel) || /(^|\/)README\.md$/i.test(rel)) continue;
    const { data, body } = frontMatter(await readFile(path.join(root, rel), 'utf8'));
    const name = data.name || rel.split('/').pop().replace(/\.md$/, '');
    if (body.length < 200) continue;
    out.push(
      textEntry({
        title: `${humanize(name)} ${kind}${suffix}`,
        desc: data.description,
        prompt: body,
        type: 'agent',
        forDevs: true,
        model,
        source,
        sourceUrl: `https://github.com/${repo}/blob/main/${rel.split('/').map(encodeURIComponent).join('/')}`,
      }),
    );
  }
  return out;
}

async function importMustvlad() {
  const root = path.join(SRC, 'repo-mustvlad_ChatGPT-System-Prompts');
  const out = [];
  for (const rel of await walkMd(root, 'prompts')) {
    const md = (await readFile(path.join(root, rel), 'utf8')).replace(/\r\n/g, '\n');
    const title = (md.match(/^# (.+)$/m) || [])[1]?.trim();
    const prompt = (md.match(/^## System Message\s*\n+([\s\S]*?)(?=\n## |$)/m) || [])[1]?.trim();
    if (!title || !prompt) continue;
    out.push(
      textEntry({
        title,
        prompt,
        model: 'ChatGPT',
        source: 'mustvlad',
        forDevs: /\/programming\//.test(rel),
        sourceUrl: `https://github.com/mustvlad/ChatGPT-System-Prompts/blob/main/${rel}`,
      }),
    );
  }
  return out;
}

async function importLlmPromptLibrary() {
  const root = path.join(SRC, 'repo-abilzerian_LLM-Prompt-Library');
  const out = [];
  for (const rel of await walkMd(root, 'prompts')) {
    const md = (await readFile(path.join(root, rel), 'utf8')).replace(/\r\n/g, '\n');
    const title = (md.match(/^# (.+)$/m) || [])[1]?.trim() || humanize(rel.split('/').pop().replace(/\.md$/, ''));
    // The prompt is the first fenced block; files without one are the prompt themselves.
    const prompt = ((md.match(/```[^\n]*\n([\s\S]*?)\n```/) || [])[1] || md.replace(/^# .+\n/, '')).trim();
    out.push(
      textEntry({
        title,
        prompt,
        model: 'Any model',
        source: 'llmpromptlibrary',
        forDevs: /\/programming\//.test(rel),
        sourceUrl: `https://github.com/abilzerian/LLM-Prompt-Library/blob/main/${rel.split('/').map(encodeURIComponent).join('/')}`,
      }),
    );
  }
  return out;
}

async function importFabric() {
  const root = path.join(SRC, 'repo-fabric', 'data', 'patterns');
  // One-line summaries: "12. **pattern_name**: What it does."
  const notes = {};
  const explain = path.join(root, 'pattern_explanations.md');
  if (await exists(explain)) {
    for (const m of (await readFile(explain, 'utf8')).matchAll(/^\d+\.\s+\*\*([a-z0-9_]+)\*\*:\s*(.+)$/gm)) notes[m[1]] = m[2].trim();
  }
  const out = [];
  for (const e of (await readdir(root, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.join(root, e.name, 'system.md');
    if (!e.isDirectory() || !(await exists(file))) continue;
    out.push(
      textEntry({
        title: humanize(e.name),
        desc: notes[e.name] || '',
        prompt: (await readFile(file, 'utf8')).replace(/\r\n/g, '\n').trim(),
        model: 'Any model',
        source: 'fabric',
        forDevs: /code|git|commit|pull_request|api|sql|regex|script|coding|software/.test(e.name),
        sourceUrl: `https://github.com/danielmiessler/Fabric/tree/main/data/patterns/${e.name}`,
      }),
    );
  }
  return out;
}

/** Hodios curated paste prompts (CC0): one markdown file per workflow/rule under paste/. */
async function importHodios() {
  const root = path.join(SRC, 'repo-hermes-hq_hodios-dist', 'paste');
  if (!(await exists(root))) return [];
  const out = [];
  for (const rel of await walkMd(root)) {
    const prompt = (await readFile(path.join(root, rel), 'utf8')).replace(/\r\n/g, '\n').trim();
    const name = rel.replace(/\.md$/, '').split('/').pop();
    const title = humanize(name);
    if (prompt.length < 40 || !english(prompt) || !english(title)) continue;
    const head = prompt.slice(0, 800);
    out.push(
      textEntry({
        title,
        prompt,
        type: /<(task|context|role|instructions)\b/i.test(head) ? 'structured' : 'text',
        forDevs: /\b(code|api|sql|git|pull request|typescript|javascript|react|debug|refactor|unit test|cli)\b/i.test(
          `${title} ${head}`,
        ),
        model: 'Any model',
        source: 'hodios',
        sourceUrl: `https://github.com/hermes-hq/hodios-dist/blob/main/paste/${rel.split('/').map(encodeURIComponent).join('/')}`,
      }),
    );
  }
  return out;
}

/** SuperDesign UI/agent prompts: full design-integration specs with sample previews. */
function importSuperdesign(raw) {
  return JSON.parse(raw)
    .filter((x) => x.title && x.prompt && english(x.prompt) && english(x.title))
    .map((x) =>
      textEntry({
        title: x.title.trim(),
        desc: (x.description || '').split(/\n\n/)[0].replace(/\s+/g, ' ').trim().slice(0, 280),
        prompt: x.prompt.trim(),
        type: 'structured',
        forDevs: true,
        model: 'Any model',
        source: 'superdesign',
        author: (x.author || '').trim(),
        sourceUrl: `https://github.com/superdesigndev/superdesign-prompts/blob/main/prompts/${x.slug}/`,
      }),
    );
}

/** ZSky category markdown: ### Title + fenced prompt (+ optional Produces/Tags). No sample images → text type "image". */
async function importZsky() {
  const root = path.join(SRC, 'repo-zsky-ai_zsky-prompt-library', 'categories');
  if (!(await exists(root))) return [];
  const out = [];
  for (const file of (await readdir(root)).filter((f) => f.endsWith('.md')).sort()) {
    const md = (await readFile(path.join(root, file), 'utf8')).replace(/\r\n/g, '\n');
    const rel = `categories/${file}`;
    for (const block of md.split(/^### /m).slice(1)) {
      const title = block.slice(0, block.indexOf('\n')).trim();
      const prompt = ((block.match(/```[^\n]*\n([\s\S]*?)\n```/) || [])[1] || '').trim();
      const desc = ((block.match(/\*\*Produces:\*\*\s*(.+)/) || [])[1] || '').trim();
      if (!title || prompt.length < 20 || !english(prompt) || !english(title)) continue;
      out.push(
        textEntry({
          title,
          desc,
          prompt,
          type: 'image',
          model: 'Any model',
          source: 'zsky',
          sourceUrl: `https://github.com/zsky-ai/zsky-prompt-library/blob/master/${rel}`,
        }),
      );
    }
  }
  return out;
}

/** Parse YAML-ish front matter keys used by AwesomePrompts (title, category, tags, author, preview). */
function awesomeFrontMatter(raw) {
  const md = raw.replace(/\r\n/g, '\n');
  const m = md.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { data: {}, body: md.trim() };
  const data = {};
  const fm = m[1];
  const pick = (key) => {
    const line = fm.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
    return (line?.[1] || '').trim().replace(/^['"]|['"]$/g, '');
  };
  data.title = pick('title');
  data.category = pick('category');
  data.preview = pick('preview');
  data.previewVideo = pick('previewVideo');
  data.author = pick('author');
  const tagsBlock = fm.match(/^tags:\n((?:[ \t]*-[ \t]*.+\n?)*)/m);
  data.tags = tagsBlock
    ? [...tagsBlock[1].matchAll(/^[ \t]*-[ \t]*(.+)$/gm)].map((x) => x[1].trim().replace(/^['"]|['"]$/g, ''))
    : [];
  return { data, body: md.slice(m[0].length).trim() };
}

function parseAwesomeAuthor(raw) {
  const m = raw.match(/\[@?([^\]]+)\]\((https?:\/\/[^)]+)\)/) || raw.match(/@(\w+)/);
  if (!m) return { author: raw.replace(/^@/, '').trim(), authorUrl: '' };
  return { author: m[1].replace(/^@/, ''), authorUrl: m[2] || (m[1] ? `https://x.com/${m[1]}` : '') };
}

/** Body → copyable prompt: prefer prompt_template inside a JSON fence, else plain text minus Source/Example. */
function awesomePromptBody(body) {
  let text = body
    .replace(/\n##\s*Source\b[\s\S]*$/i, '')
    .replace(/\n##\s*Example Output\b[\s\S]*$/i, '')
    .trim();
  const fence = text.match(/```(?:json)?\n([\s\S]*?)\n```/);
  if (fence) {
    try {
      const j = JSON.parse(fence[1]);
      if (typeof j.prompt_template === 'string' && j.prompt_template.trim().length >= 20) return j.prompt_template.trim();
      if (typeof j.prompt === 'string' && j.prompt.trim().length >= 20) return j.prompt.trim();
    } catch {
      /* keep fenced text */
    }
    return fence[1].trim();
  }
  return text.trim();
}

const SAMUX_CAT = {
  portraits: 'portrait-avatar',
  posters: 'poster',
  thumbnails: 'social-media',
  icons: 'infographic-ui',
  '3d': 'illustration-3d',
  creative: 'creative',
};

/** AwesomePrompts (samuxbuilds): markdown + sample image under public/media. */
async function importSamux() {
  const root = path.join(SRC, 'repo-samuxbuilds_awesome-prompts', 'prompts');
  if (!(await exists(root))) return [];
  const out = [];
  for (const rel of await walkMd(root)) {
    // Motion clips need a playable video URL in our video pipeline; skip for now.
    if (rel.startsWith('motion/')) continue;
    const { data, body } = awesomeFrontMatter(await readFile(path.join(root, rel), 'utf8'));
    const prompt = awesomePromptBody(body);
    const title = (data.title || humanize(rel.split('/').pop().replace(/\.md$/, ''))).trim();
    if (!prompt || prompt.length < 20 || !english(prompt) || !english(title)) continue;
    if (!data.preview || data.previewVideo) continue;
    const img = `${RAW}/samuxbuilds/awesome-prompts/main/public${data.preview.startsWith('/') ? data.preview : `/${data.preview}`}`;
    const { author, authorUrl } = parseAwesomeAuthor(data.author || '');
    const sourceUrl =
      (body.match(/\[Original Post\]\((https?:\/\/[^)]+)\)/i) || [])[1] ||
      `https://github.com/samuxbuilds/awesome-prompts/blob/main/prompts/${rel.split('/').map(encodeURIComponent).join('/')}`;
    const label = [data.category, ...(data.tags || []), title].join(' ');
    out.push({
      id: `x${slugify(rel.replace(/\.md$/, ''))}`.slice(0, 40).replace(/-+$/, '') || `x${slugify(title)}`,
      title,
      desc: '',
      prompt,
      images: [img],
      cats: [SAMUX_CAT[data.category] || catFor(label)],
      model: 'Any image model',
      author,
      authorUrl,
      sourceUrl,
      date: '',
      likes: 0,
      source: 'samux',
    });
  }
  return out.filter((x) => english(x.prompt) && english(x.title));
}

/** Gemini 3 prompts: same README layout as the other YouMind collections. */
const blobUrl = (repo, rel, branch = 'main') => `https://github.com/${repo}/blob/${branch}/${rel.split('/').map(encodeURIComponent).join('/')}`;

/** Codex subagents: one TOML file each, the prompt in developer_instructions. */
async function importCodexAgents() {
  const root = path.join(SRC, 'repo-VoltAgent_awesome-codex-subagents', 'categories');
  const out = [];
  for (const dir of (await readdir(root)).sort()) {
    for (const file of (await readdir(path.join(root, dir))).filter((f) => f.endsWith('.toml')).sort()) {
      const toml = (await readFile(path.join(root, dir, file), 'utf8')).replace(/\r\n/g, '\n');
      const field = (k) => (toml.match(new RegExp(`^${k}\\s*=\\s*"((?:[^"\\\\]|\\\\.)*)"`, 'm')) || [])[1] || '';
      const prompt = (toml.match(/^developer_instructions\s*=\s*"""\n?([\s\S]*?)"""/m) || [])[1]?.trim() || '';
      if (prompt.length < 200) continue;
      out.push(
        textEntry({
          title: `${humanize(field('name') || file.replace(/\.toml$/, ''))} agent (Codex)`,
          desc: field('description'),
          prompt,
          type: 'agent',
          forDevs: true,
          model: 'ChatGPT',
          source: 'codexsubagents',
          sourceUrl: blobUrl('VoltAgent/awesome-codex-subagents', `categories/${dir}/${file}`),
        }),
      );
    }
  }
  return out;
}

/** Yao Open Prompts, English edition: the prompt sits under "## Prompt", usually in one fenced block. */
async function importYao() {
  const root = path.join(SRC, 'repo-yaojingang_yao-open-prompts');
  const out = [];
  for (const rel of await walkMd(root, 'prompts-en')) {
    if (/README\.md$/i.test(rel)) continue;
    const md = (await readFile(path.join(root, rel), 'utf8')).replace(/\r\n/g, '\n');
    const title = (md.match(/^title:\s*"?(.+?)"?\s*$/m) || [])[1]?.trim();
    const at = md.search(/^## Prompt\s*$/m);
    if (!title || at < 0) continue;
    let prompt = md.slice(at).replace(/^## Prompt\s*\n/, '').trim();
    // The whole prompt is wrapped in one ```markdown fence: unwrap it.
    if (/^```/.test(prompt)) prompt = prompt.replace(/^```[^\n]*\n/, '').replace(/\n```\s*$/, '').trim();
    const intro = ((md.match(/^## Introduction\s*\n+([^\n]+)/m) || [])[1] || '').replace(/\*\*([^*]+)\*\*:?\s*/g, '').trim();
    out.push(
      textEntry({
        title,
        desc: intro.length > 300 ? `${intro.slice(0, 297).replace(/\s+\S*$/, '')}…` : intro,
        prompt,
        type: /^#+ .*(Role|Task|Format)\b/m.test(prompt.slice(0, 2000)) ? 'structured' : 'text',
        forDevs: /\/07-ai-coding\//.test(rel),
        model: 'Any model',
        source: 'yao',
        author: 'Yao Jingang',
        authorUrl: 'https://github.com/yaojingang',
        sourceUrl: blobUrl('yaojingang/yao-open-prompts', rel),
      }),
    );
  }
  return out;
}

/** Content design prompts: "## Name v1.0", a **Purpose** line, and the prompt (after **PROMPT:** when marked). */
async function importContentDesign() {
  const repo = 'adedayoagarau/content-design-prompt-library';
  const root = path.join(SRC, 'repo-adedayoagarau_content-design-prompt-library');
  const out = [];
  for (const rel of await walkMd(root)) {
    if (!/^(content-design|content-architect)\/_[^/]+\/[^/]+\.md$|^agentic-context-design\/prompts\/[^/]+\.md$/.test(rel)) continue;
    if (/README\.md$/i.test(rel)) continue;
    const md = (await readFile(path.join(root, rel), 'utf8')).replace(/\r\n/g, '\n').trim();
    const head = (md.match(/^#{1,2} (.+)$/m) || [])[1]?.replace(/\s+v\d+(\.\d+)*\s*$/i, '').trim() || '';
    const name = rel.split('/').pop().replace(/\.md$/, '');
    const title = !head || /^[a-z0-9-]+$/.test(head) ? humanize(name) : head;
    const desc = (md.match(/^\*\*Purpose\*\*:\s*(.+)$/m) || [])[1]?.trim() || '';
    const marked = md.split(/^\*\*PROMPT:?\*\*:?\s*$/m);
    const prompt = (marked.length > 1 ? marked.slice(1).join('\n') : md).trim();
    out.push(
      textEntry({
        title,
        desc: desc.length > 300 ? `${desc.slice(0, 297).replace(/\s+\S*$/, '')}…` : desc,
        prompt,
        type: /^=== |\{\{\w+\}\}/m.test(prompt) ? 'structured' : 'text',
        forDevs: /^agentic-context-design\//.test(rel),
        model: 'Any model',
        source: 'contentdesign',
        sourceUrl: blobUrl(repo, rel),
      }),
    );
  }
  return out;
}

/** AiCMO marketing prompts: each file's "Quick Copy-Paste Version" is the prompt, its Overview the summary. */
async function importAicmo() {
  const root = path.join(SRC, 'repo-AICMO_AiCMO-Marketing-Prompt-Collection');
  const out = [];
  for (const rel of await walkMd(root)) {
    if (!/^\d\d_[^/]+\/[^/]+\/[^/]+\.md$/.test(rel) || /README\.md$/i.test(rel)) continue;
    const md = (await readFile(path.join(root, rel), 'utf8')).replace(/\r\n/g, '\n');
    const section = (name) => (md.match(new RegExp(`^## ${name}\\s*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm')) || [])[1]?.trim() || '';
    // Titles run long ("AI-Powered … Intelligence Engine - subtitle"): keep the name itself.
    const title = (md.match(/^# (.+)$/m) || [])[1]
      ?.split(' - ')[0]
      .replace(/^AI-Powered\s+/i, '')
      .replace(/\s+(Intelligence\s+)?(Engine|System)$/i, '')
      .trim();
    let prompt = section('Quick Copy-Paste Version');
    if (/^```/.test(prompt)) prompt = prompt.replace(/^```[^\n]*\n/, '').replace(/\n```\s*$/, '').trim();
    if (!title || prompt.length < 100) continue;
    const desc = section('Overview').split('\n')[0];
    out.push(
      textEntry({
        title,
        desc: desc.length > 300 ? `${desc.slice(0, 297).replace(/\s+\S*$/, '')}…` : desc,
        prompt,
        model: 'Any model',
        source: 'aicmo',
        forDevs: /\b(API|SQL|tracking code|schema markup)\b/.test(title),
        sourceUrl: blobUrl('AICMO/AiCMO-Marketing-Prompt-Collection', rel),
      }),
    );
  }
  return out;
}

/** Cursor rules: one .mdc file per library or framework, front matter then the rules. */
/** GitHub's awesome-copilot: custom instructions (coding rules a repository gives Copilot) and custom agents. */
async function importCopilot() {
  const root = path.join(SRC, 'repo-github_awesome-copilot');
  if (!(await exists(root))) return [];
  const out = [];
  const kinds = [
    ['instructions', '.instructions.md', 'rules', 'Copilot instructions'],
    ['agents', '.agent.md', 'agent', 'agent (GitHub Copilot)'],
  ];
  for (const [dir, ext, type, suffix] of kinds) {
    if (!(await exists(path.join(root, dir)))) continue;
    for (const file of (await readdir(path.join(root, dir))).filter((x) => x.endsWith(ext)).sort()) {
      const { data, body } = frontMatter(await readFile(path.join(root, dir, file), 'utf8'));
      if (body.length < 400) continue;
      const base = file.slice(0, -ext.length);
      // Agents carry a name; instructions only their file name, such as "nextjs-tailwind" or "CSharpExpert".
      const name = (type === 'agent' && data.name) || humanize(base.replace(/([a-z])([A-Z])/g, '$1-$2'));
      out.push(
        textEntry({
          title: `${name.replace(/\s+(agent|instructions)$/i, '')} ${suffix}`,
          desc: data.description,
          prompt: body,
          type,
          forDevs: true,
          model: 'Any model',
          source: 'copilot',
          sourceUrl: blobUrl('github/awesome-copilot', `${dir}/${file}`),
        }),
      );
    }
  }
  return out;
}

async function importCursorRules() {
  const root = path.join(SRC, 'repo-sanjeed5_awesome-cursor-rules-mdc', 'rules-mdc');
  if (!(await exists(root))) return [];
  const out = [];
  for (const file of (await readdir(root)).filter((f) => f.endsWith('.mdc')).sort()) {
    const { data, body } = frontMatter(await readFile(path.join(root, file), 'utf8'));
    // Some generated files stop in the middle of a code example: end them before that example.
    let prompt = body;
    if ((prompt.match(/^```/gm) || []).length % 2) {
      prompt = prompt.slice(0, prompt.lastIndexOf('\n```')).trim().replace(/(\n#{1,6} [^\n]*)+$/, '').trim();
    }
    if (prompt.length < 400) continue;
    out.push(
      textEntry({
        title: `${humanize(file.replace(/\.mdc$/, ''))} Cursor rules`,
        desc: data.description,
        prompt,
        type: 'rules',
        forDevs: true,
        model: 'Any model',
        source: 'cursorrules',
        sourceUrl: blobUrl('sanjeed5/awesome-cursor-rules-mdc', `rules-mdc/${file}`),
      }),
    );
  }
  return out;
}

/**
 * PatrickJS's Cursor rules: one .mdc file per stack or way of working (rules/*.mdc), named like
 * "astro-typescript-cursorrules-prompt-file.mdc" and often cut short. The name, without the "cursorrules"
 * and "prompt file" words, becomes the title; a stack that sanjeed5's library rules also cover gets "(stack)".
 */
async function importPatrickjsRules(taken) {
  const repo = 'PatrickJS/awesome-cursorrules';
  const root = path.join(SRC, 'repo-PatrickJS_awesome-cursorrules', 'rules');
  if (!(await exists(root))) return [];
  const clean = (file) => {
    const t = file.replace(/\.mdc$/, '').split('-').filter(Boolean);
    const out = [];
    for (let i = 0; i < t.length; i++) {
      const w = t[i].toLowerCase();
      if (w === 'cursor' && /^(ai|rules?)$/.test(t[i + 1] || '')) {
        i++;
        continue;
      }
      if (/^(cursorrules?|cursurrules|cursor|prompt|file)$/.test(w)) continue;
      // The file name is often cut inside "cursorrules-prompt-file"
      if (i === t.length - 1 && out.length && ['cursorrules', 'prompt', 'file'].some((x) => x.startsWith(w))) continue;
      out.push(t[i]);
    }
    return out.join('-');
  };
  const out = [];
  for (const file of (await readdir(root)).filter((f) => f.endsWith('.mdc')).sort()) {
    const { data, body } = frontMatter(await readFile(path.join(root, file), 'utf8'));
    const prompt = body.trim();
    if (prompt.length < 400) continue;
    const name = humanize(clean(file));
    out.push(
      textEntry({
        title: `${name} Cursor rules${taken.has(name.toLowerCase()) ? ' (stack)' : ''}`,
        desc: data.description || '',
        prompt,
        type: 'rules',
        forDevs: true,
        model: 'Any model',
        source: 'patrickjs',
        sourceUrl: blobUrl(repo, `rules/${file}`),
      }),
    );
  }
  return out;
}

/** wuyoscar's GPT Image gallery: "### No. N · Title", its image, metadata with the author, and a ```text prompt. */
async function importWuyoscar() {
  const repo = 'wuyoscar/GPT-Image2-Skill';
  const dir = path.join(SRC, 'repo-wuyoscar_GPT-Image2-Skill', 'skills', 'gpt-image', 'references');
  const out = [];
  for (const file of (await readdir(dir)).filter((f) => /^gallery-.+\.md$/.test(f) && !/edit-endpoint/.test(f)).sort()) {
    const md = (await readFile(path.join(dir, file), 'utf8')).replace(/\r\n/g, '\n');
    const category = (md.match(/^# \S+\s+(.+)$/m) || [])[1] || '';
    for (const part of md.split(/^(?=### No\. )/m).slice(1)) {
      const head = part.match(/^### No\. (\d+) · (.+)$/m);
      const image = (part.match(/^- Image: `([^`]+)`/m) || [])[1];
      const meta = (part.match(/^- Metadata: (.+)$/m) || [])[1] || '';
      const prompt = (part.match(/```text\n([\s\S]*?)\n```/) || [])[1]?.trim() || '';
      if (!head || !image || !prompt) continue;
      // Credited outside prompts and the repository's own ("Curated"); prompts with no known author are left out.
      const who = meta.match(/Author: ([^·]+?)\s*·\s*Source: \[[^\]]*\]\(([^)]+)\)/);
      const curated = /\bCurated\b/.test(meta);
      if (!curated && (!who || /^unknown$/i.test(who[1].trim()))) continue;
      const author = curated && !who ? 'Wuyoscar' : who[1].trim();
      const link = who?.[2] || '';
      out.push({
        id: `wy${head[1].padStart(4, '0')}`,
        title: head[2].trim(),
        desc: '',
        prompt,
        images: [`${RAW}/${repo}/main/${image}`],
        cats: [catFor(`${category} ${head[2]}`)],
        model: /2\.6/.test(meta) ? 'GPT Image 2.6' : 'GPT Image 2',
        author,
        authorUrl: author.startsWith('@') ? xUrl(author) : author === 'Wuyoscar' ? 'https://github.com/wuyoscar' : link,
        sourceUrl: link && /status\/|comments\//.test(link) ? link : blobUrl(repo, `skills/gpt-image/references/${file}`),
        date: '',
        likes: 0,
        source: 'wuyoscar',
      });
    }
  }
  return out;
}

/** songtianlun's cases: text-to-image only (edits need the reader's own picture), with the output image. */
async function importSongtianlun() {
  const repo = 'songtianlun/awesome-prompts';
  const raw = await readFile(path.join(SRC, 'repo-songtianlun_awesome-prompts', 'docs', 'data', 'cases.json'), 'utf8');
  const { models = [], cases = [] } = JSON.parse(raw);
  const label = Object.fromEntries(models.map((m) => [m.id, m.label?.en || m.id]));
  return cases
    .filter((c) => c.modality === 'text-to-image' && !c.requires_reference && c.prompt && c.prompt_language === 'en')
    .map((c) => {
      const img = (c.images || []).find((i) => i.role === 'output');
      return {
        id: `st${c.id.replace(/[^a-z0-9]/gi, '').toLowerCase()}`,
        title: c.title?.en || titleFromPrompt(c.prompt, c.id),
        desc: c.description?.en || '',
        prompt: c.prompt.trim(),
        images: img ? [`${RAW}/${repo}/main/docs${img.src}`] : [],
        cats: [catFor(`${c.category} ${(c.tags || []).join(' ')}`)],
        model: label[c.model] || 'Any image model',
        author: c.source?.author || 'TianLun Song',
        authorUrl: c.source?.author_url || '',
        sourceUrl: c.source?.url || `https://github.com/${repo}`,
        date: '',
        likes: 0,
        source: 'songtianlun',
      };
    });
}

/** ImgEdify's GPT-4o gallery: "### Title", then Prompt Text, Example Image and Author lines. */
async function importImgedify() {
  const md = (await readFile(path.join(SRC, 'repo-ImgEdify_Awesome-GPT4o-Image-Prompts', 'README.md'), 'utf8')).replace(/\r\n/g, '\n');
  const start = md.indexOf('## Available Prompts');
  const out = [];
  md.slice(start)
    .split(/^(?=### )/m)
    .slice(1)
    .forEach((part, i) => {
      const title = (part.match(/^### (.+)$/m) || [])[1]?.trim();
      const prompt = (part.match(/\*\*Prompt Text:\*\* `([\s\S]*?)`\n/) || [])[1]?.trim() || '';
      const image = (part.match(/<img src="([^"]+)"/) || [])[1];
      const by = part.match(/\*\*Author:\*\* \[([^\]]+)\]\(([^)]+)\)/);
      if (!title || !prompt || !image || !by || !english(prompt) || !english(title)) return;
      // Edits of the reader's own picture ("a candy sculpture version of this portrait") need an input image.
      if (ATLAS_USES_INPUT.test(prompt) || /\bthis (portrait|photo|image|picture|person|character|selfie)\b/i.test(prompt)) return;
      const link = by[2];
      const handle = (link.match(/x\.com\/([^/]+)\/status/) || [])[1];
      // Some entries name the prompt where the author belongs: show the X handle instead.
      const author = by[1].toLowerCase() === title.toLowerCase() && handle ? `@${handle}` : by[1];
      out.push({
        id: `ie${tweetId(link) || i}`,
        title: title[0].toUpperCase() + title.slice(1),
        desc: '',
        prompt,
        images: [image],
        cats: [catFor(`${title} ${prompt.slice(0, 200)}`)],
        model: 'GPT-4o',
        author,
        authorUrl: handle ? `https://x.com/${handle}` : link,
        sourceUrl: link,
        date: '',
        likes: 0,
        source: 'imgedify',
      });
    });
  return out;
}

// The cookbook's own style groups, mapped to the site's image categories.
const VIGO_CATS = {
  'Type Posters': 'poster',
  'Travel + City': 'poster',
  'Product + Campaign': 'product-brand',
  'Editorial + Minimal': 'editorial',
  'Zine + Collage': 'editorial',
  'Photo + Doodle': 'photography',
};

/** Short stable id from a slug (the cookbook has no numeric ids). */
const hashId = (s) => {
  let h = 5381;
  for (const c of s) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36).padStart(6, '0');
};

// One ready-to-copy prompt per visual style, with a sample made from that prompt's default case.
async function importVigoCookbook() {
  const repo = 'VigoZhao/AI-Visual-Prompt-Cookbook';
  const dir = path.join(SRC, 'repo-VigoZhao_AI-Visual-Prompt-Cookbook');
  // Pictures are not checked out: list them from the git tree.
  const files = new Set(
    execFileSync('git', ['-C', dir, 'ls-tree', '-r', '--name-only', 'HEAD', 'assets/samples', 'styles'], {
      encoding: 'utf8',
      maxBuffer: 64 << 20,
    }).split('\n'),
  );
  const out = [];
  for (const file of (await readdir(path.join(dir, 'docs', 'copy-prompts'))).sort()) {
    if (!file.endsWith('.md')) continue;
    const slug = file.slice(0, -3);
    const md = (await readFile(path.join(dir, 'docs', 'copy-prompts', file), 'utf8')).replace(/\r\n/g, '\n');
    const prompt = (md.match(/## Copy Prompt[\s\S]*?```text\n([\s\S]*?)\n```/) || [])[1]?.trim();
    let style;
    try {
      style = JSON.parse(await readFile(path.join(dir, 'styles', slug, 'style.json'), 'utf8'));
    } catch {
      continue;
    }
    const sample = `assets/samples/${slug}/01-16x9.webp`;
    const preview = `styles/${slug}/preview-16x9.jpg`;
    const image = files.has(sample) ? sample : files.has(preview) ? preview : '';
    if (!prompt || !image || !style.style_name) continue;
    out.push({
      id: `vg${hashId(slug)}`,
      title: style.style_name,
      desc: style.style_summary || '',
      prompt,
      images: [`${RAW}/${repo}/main/${image}`],
      cats: [VIGO_CATS[style.category] || catFor(`${style.category} ${style.style_name}`)],
      model: 'GPT Image 2',
      author: '@VigoCreativeAI',
      authorUrl: 'https://x.com/VigoCreativeAI',
      sourceUrl: `https://github.com/${repo}/blob/main/docs/copy-prompts/${file}`,
      date: '',
      likes: 0,
      source: 'vigocookbook',
    });
  }
  return out;
}

function importYoumindGemini(md) {
  const seen = new Set();
  return importYoumind(md)
    .filter((x) => x.prompt && !seen.has(x.sourceUrl || x.title) && seen.add(x.sourceUrl || x.title))
    .map((x) =>
      textEntry({
        title: x.title,
        desc: x.desc,
        prompt: x.prompt,
        model: 'Gemini',
        source: 'youmindgemini',
        forDevs: /\b(html|css|javascript|three\.js|react|next\.js|svg|code|app|page|website)\b/i.test(`${x.title} ${x.prompt.slice(0, 400)}`),
        author: x.author,
        authorUrl: x.authorUrl,
        sourceUrl: x.sourceUrl,
      }),
    );
}

async function importAllTexts() {
  const chat = importPromptsChat(await read('promptschat.csv'));
  const cursorRules = await importCursorRules();
  const added = [
    ...(await importAgentFiles({
      repoDir: 'repo-VoltAgent_awesome-claude-code-subagents',
      match: /^categories\/.+\.md$/,
      kind: 'agent',
      model: 'Claude',
      source: 'voltagent',
      repo: 'VoltAgent/awesome-claude-code-subagents',
    })),
    ...(await importAgentFiles({
      repoDir: 'repo-wshobson_agents',
      match: /^plugins\/[^/]+\/agents\/.+\.md$/,
      kind: 'agent',
      model: 'Claude',
      source: 'wshobson',
      repo: 'wshobson/agents',
    })),
    ...(await importAgentFiles({
      repoDir: 'repo-wshobson_agents',
      match: /^plugins\/[^/]+\/commands\/.+\.md$/,
      kind: 'command',
      model: 'Claude',
      source: 'wshobson',
      repo: 'wshobson/agents',
    })),
    ...(await importAgentFiles({
      repoDir: 'repo-JosephHampton_awesome-gemini-cli-subagents',
      match: /^agents\/.+\.md$/,
      kind: 'agent',
      model: 'Gemini',
      source: 'geminisubagents',
      suffix: ' (Gemini CLI)',
      repo: 'JosephHampton/awesome-gemini-cli-subagents',
    })),
    ...importYoumindGemini(await read('youmind-gemini3.md')),
    ...(await importMustvlad()),
    ...(await importFabric()),
    ...(await importLlmPromptLibrary()),
    ...importSuperdesign(await read('superdesign.json')),
    ...(await importZsky()),
    ...(await importHodios()),
    ...(await importCodexAgents()),
    ...(await importAgentFiles({
      repoDir: 'repo-0xfurai_claude-code-subagents',
      match: /^agents\/.+\.md$/,
      kind: 'agent',
      model: 'Claude',
      source: 'furai',
      repo: '0xfurai/claude-code-subagents',
    })),
    ...(await importAgentFiles({
      repoDir: 'repo-lst97_claude-code-sub-agents',
      match: /^agents\/.+\.md$/,
      kind: 'agent',
      model: 'Claude',
      source: 'lst97',
      repo: 'lst97/claude-code-sub-agents',
    })),
    ...(await importAgentFiles({
      repoDir: 'repo-mustafakendiguzel_claude-code-ui-agents',
      match: /^prompts\/.+\.md$/,
      kind: 'agent',
      model: 'Claude',
      source: 'uiagents',
      repo: 'mustafakendiguzel/claude-code-ui-agents',
    })),
    ...(await importYao()),
    ...(await importContentDesign()),
    ...(await importAicmo()),
    ...cursorRules,
    ...(await importPatrickjsRules(new Set(cursorRules.map((x) => x.title.replace(/ Cursor rules$/, '').toLowerCase())))),
    ...(await importCopilot()),
  ];
  return { chat, added };
}

/** Round-robin across AI models so a list page shows a mix instead of one collection at a time. */
function weaveByModel(list) {
  const order = ['ChatGPT', 'Claude', 'Gemini', 'Any model'];
  const groups = order.map((m) => list.filter((x) => x.model === m));
  const out = [];
  for (let i = 0; out.length < list.length; i++) for (const g of groups) if (g[i]) out.push(g[i]);
  return out;
}

function finalize(list, makeSlug) {
  const seen = new Set();
  return list.map((x) => {
    let slug = makeSlug(x), n = 2;
    const base = slug;
    while (seen.has(slug)) slug = `${base}-${n++}`;
    seen.add(slug);
    return { slug, ...x };
  });
}

await fetchSources();
await fetchTextRepos();
await mkdir(OUT, { recursive: true });
const read = (f) => readFile(path.join(SRC, f), 'utf8');

// Curated collections first so they win de-duplication; then trending by likes.
let images = [
  ...importYoumind(await read('youmind.md')),
  ...importZerolu(await read('zerolu.md')),
  ...importJau123(await read('jau123.json')).sort((a, b) => b.likes - a.likes),
  ...importFreestylefly(await read('freestylefly.json')),
  ...importEvolink(await read('evolink.md')),
  ...importYoumind(await read('youmind-gptimage2.md'), { model: 'GPT Image 2', source: 'youmindgptimage2', prefix: 'u' }),
  ...importYoumind(await read('youmind-seedream.md'), { model: 'Seedream 4.5', source: 'youmindseedream', prefix: 'r' }),
  ...importYoumind(await read('youmind-gptimage15.md'), { model: 'GPT Image 1.5', source: 'youmindgptimage15', prefix: 'o' }),
  ...importDevanshug(await read('devanshug.md')),
  ...(await Promise.all(YM_SKILL_CATS.map(async ([file, cat]) => importYoumindSkill(await read(`youmind-skill-${file}`), cat)))).flat(),
  ...(await importSamux()),
  ...(await atlas('image')),
  ...(await importWuyoscar()),
  ...(await importSongtianlun()),
  ...(await importImgedify()),
  ...(await importVigoCookbook()),
  ...importPicotrex(await read('picotrex.md')),
  ...importZeroluGptImage(await read('zerolu-gpt-image.md')),
];
// Sample images that no longer load (checked by hand when the collection was added); those prompts are left out.
const DEAD_IMAGES = new Set([
  'https://pbs.twimg.com/media/G85m2KtagAAUNTc.jpg',
  'https://pbs.twimg.com/media/G9E6OtNXMAA-_qN.jpg',
  'https://pbs.twimg.com/media/G9vv-NzaEAApngM.jpg',
  'https://pbs.twimg.com/media/G9upjP8WUAAhiS6.jpg',
  'https://pbs.twimg.com/media/G9prmuIWIAARf3B.jpg',
  'https://pbs.twimg.com/media/G9pTHvaWgAE_my0.jpg',
  'https://pbs.twimg.com/media/G9bAlkCWgAArw7M.jpg',
  'https://pbs.twimg.com/media/G9aBRlXbkAAEyv0.jpg',
  'https://pbs.twimg.com/media/G9VHZCnW4AARq2C.jpg',
]);
const counts = { raw: images.length };
const seenKey = new Set();
// YouMind's skill data repeats prompts from collections above without their post IDs: match on the text.
const promptKey = (p) => p.replace(/\s+/g, ' ').trim().slice(0, 300).toLowerCase();
const seenPrompt = new Set();
// Collections that repeat prompts already listed above (under another post, or none): match those on the text too.
const REPOSTS = new Set([...ATLAS_SOURCES, 'wuyoscar', 'songtianlun', 'imgedify', 'picotrex', 'zerolugptimage']);
images = images.filter((x) => {
  if (!x.prompt || x.prompt.length < 20 || !x.images.length || x.images.every((u) => DEAD_IMAGES.has(u) || ATLAS_DEAD.has(u))) return false;
  if (BLOCK.test(x.prompt) || BLOCK.test(x.title)) return false;
  const key = tweetId(x.sourceUrl) || x.id;
  if (seenKey.has(key)) return false;
  const pk = promptKey(x.prompt);
  if ((x.source === 'youmindskill' || REPOSTS.has(x.source)) && seenPrompt.has(pk)) return false;
  seenKey.add(key);
  seenPrompt.add(pk);
  return true;
});
images = finalize(images, (x) => `${slugify(x.title) || 'prompt'}-${x.id.slice(-6)}`).map(({ id, ...x }) => x);
// Two prompts may share a title (the slug is already unique): number the repeats so page titles differ.
const numberRepeats = (list) => {
  const seen = new Map();
  for (const x of list) {
    const k = x.title.toLowerCase();
    const c = (seen.get(k) || 0) + 1;
    seen.set(k, c);
    if (c > 1) x.title = `${x.title} #${c}`;
  }
  return list;
};
numberRepeats(images);

// Text prompts. prompts.chat goes first so its slugs stay what they were before the other
// collections were added; the list is woven by AI model afterwards, for display only.
const { chat, added } = await importAllTexts();
const textOk = (x) =>
  x.title && x.model && x.prompt.length >= 20 && english(x.prompt) && !BLOCK.test(x.title) && !BLOCK.test(x.prompt.slice(0, 3000));
const seenText = new Set();
// prompts.chat keeps exactly the rules it had before, so none of its pages disappear.
const chatOk = (x) => x.title && x.prompt.length >= 20 && !BLOCK.test(x.title) && !BLOCK.test(x.prompt.slice(0, 3000));
let texts = [
  ...chat.filter(chatOk),
  ...added.filter(textOk).filter((x) => {
    // The same agent often ships in more than one collection: keep the first copy of an identical prompt.
    const key = x.prompt.replace(/\s+/g, ' ').slice(0, 400);
    if (seenText.has(key)) return false;
    seenText.add(key);
    return true;
  }),
];
texts = weaveByModel(numberRepeats(finalize(texts, (x) => slugify(x.title) || 'prompt')));

// Video prompts: the evidence-led collection first (it carries the playable clip), most engaged first.
let videos = [
  ...importLearnPrompt(await read('learnprompt-seedance.json')).sort((a, b) => b.likes - a.likes),
  ...importOswSeedance(await read('osw-seedance.json'), await read('osw-mirror.json')).sort((a, b) => b.likes - a.likes),
  ...importYoumindVideos(await read('youmind-seedance.md'), await read('youmind-seedance-videos.json'), {
    idParam: 'seedance-2-0-prompts',
    model: 'Seedance 2.0',
    source: 'youmindseedance',
    prefix: 's',
  }),
  ...importYoumindVideos(await read('youmind-grok.md'), await read('youmind-grok-videos.json'), {
    idParam: 'grok-imagine-prompts',
    model: 'Grok Imagine',
    source: 'youmindgrok',
    prefix: 'g',
  }),
  ...importEvolinkVideos(await read('evolink-h3.md'), { model: 'MiniMax Hailuo 3', source: 'evolinkh3', prefix: 'h', only: /Text→Video/ }),
  ...importAtlasOmni(await read('atlas-omni.json')),
  ...(await atlas('video')),
  ...importZeroluSeedance(await read('zerolu-seedance.md'), { model: 'Seedance 2.0', source: 'zeroluseedance', prefix: 'za' }),
  ...importZeroluSeedance(await read('zerolu-seedance-2.5.md'), { model: 'Seedance 2.5', source: 'zeroluseedance25', prefix: 'zb' }),
];
// Clips that no longer load from the collection's server (checked by hand); their prompts are left out.
const DEAD_CLIPS = new Set([
  'https://pub-62cf7640cd0f4066b60933bd2e9b85ef.r2.dev/github-repo-media/awesome-hailuo-3-prompts/assets/media/4cb51113a9afa5746d43b34ab1c3386660e0cdf3be64a5124be6453f830245b0-15-16-9-538390013432676361.mp4',
  'https://pub-62cf7640cd0f4066b60933bd2e9b85ef.r2.dev/github-repo-media/awesome-hailuo-3-prompts/assets/media/c56d7b71b17c955b57570c1c7fc2bd8bc18a61364bfd762f20665baa981ee0ff-20260728-175157.mp4',
]);
const rawVideos = videos.length;
const seenVideo = new Set();
// Atlas Cloud re-runs one prompt on several models and repeats prompts from the collections above
// without their post, and ZeroLu repeats some under a blog link: such an entry whose prompt is already listed is left out.
const seenVideoPrompt = new Set();
const VIDEO_REPOSTS = new Set([...ATLAS_SOURCES, 'zeroluseedance', 'zeroluseedance25']);
videos = videos.filter((x) => {
  // A video prompt is listed only when it has both a playable clip and its prompt.
  if (!x.title || x.prompt.length < 20 || !x.video || DEAD_CLIPS.has(x.video) || ATLAS_DEAD.has(x.video)) return false;
  if (BLOCK.test(x.prompt) || BLOCK.test(x.title)) return false;
  const key = tweetId(x.sourceUrl) || x.id;
  if (seenVideo.has(key)) return false;
  const pk = promptKey(x.prompt);
  if (VIDEO_REPOSTS.has(x.source) && seenVideoPrompt.has(pk)) return false;
  seenVideo.add(key);
  seenVideoPrompt.add(pk);
  return true;
});
videos = finalize(videos, (x) => `${slugify(x.title) || 'video'}-${x.id.slice(-6)}`).map(({ id, ...x }) => x);

const skills = await importSkills();
const community = await importCommunity();

if (HOLD_SOURCES.size) {
  for (const [file, rows] of [
    ['image-prompts.json', images],
    ['text-prompts.json', texts],
    ['video-prompts.json', videos],
  ]) {
    const lastGoodRows = JSON.parse(await readFile(path.join(OUT, file), 'utf8'));
    if (!Array.isArray(lastGoodRows)) throw new Error(`Cannot preserve held sources: ${file} is not a JSON array`);
    const preserved = lastGoodRows.filter((row) => HOLD_SOURCES.has(row.source));
    const merged = retainHeldRows(rows, lastGoodRows, HOLD_SOURCES);
    console.log(`License hold ${file}: preserved ${preserved.length} last-good row(s) from ${HOLD_SOURCES.size} held source(s).`);
    if (file === 'image-prompts.json') images = merged;
    else if (file === 'text-prompts.json') texts = merged;
    else videos = merged;
  }
}

await writeFile(path.join(OUT, 'image-prompts.json'), JSON.stringify(images));
await writeFile(path.join(OUT, 'text-prompts.json'), JSON.stringify(texts));
await writeFile(path.join(OUT, 'video-prompts.json'), JSON.stringify(videos));
await writeFile(path.join(OUT, 'skills.json'), JSON.stringify(skills, null, 2));
await writeFile(path.join(OUT, 'community-skills.json'), JSON.stringify(community, null, 2));
await writeFile(path.join(OUT, 'meta.json'), JSON.stringify({ sources: SOURCES, categories: CATEGORIES }, null, 2));

const by = (k) => images.reduce((a, x) => ((a[x[k]] = (a[x[k]] || 0) + 1), a), {});
console.log(`image prompts: ${images.length} of ${counts.raw} raw`, by('source'));
console.log('categories:', images.reduce((a, x) => (x.cats.forEach((c) => (a[c] = (a[c] || 0) + 1)), a), {}));
console.log(`text prompts: ${texts.length}`, texts.reduce((a, x) => ((a[`${x.model} / ${x.source}`] = (a[`${x.model} / ${x.source}`] || 0) + 1), a), {}));
console.log(`video prompts: ${videos.length} of ${rawVideos} raw`, videos.reduce((a, x) => ((a[x.source] = (a[x.source] || 0) + 1), a), {}), 'with clip:', videos.filter((x) => x.video).length);
console.log(`community skills: ${community.length}`, community.map((s) => `${s.by}/${s.name}=${s.license}`).join(', '));
console.log(`skills: ${skills.length}`, skills.map((s) => `${s.name}=${s.license}`).join(', '));

// Keep README / registry / plugin marketing counts in step with the rebuilt catalogs.
const syncMarketingCounts = async (imageN, videoN, textN) => {
  const total = imageN + videoN + textN;
  const fmt = (n) => n.toLocaleString('en-US');
  const plus = `${fmt(Math.floor(total / 100) * 100)}+`;
  const pages = `${fmt(Math.round(total / 1000) * 1000)}`;

  const patchFile = async (rel, rewrite) => {
    const file = path.join(ROOT, rel);
    const before = await readFile(file, 'utf8');
    const after = rewrite(before);
    if (after !== before) await writeFile(file, after);
  };

  await patchFile('README.md', (s) =>
    s
      .replace(/\| Image prompts \| [\d,]+ \|/, `| Image prompts | ${fmt(imageN)} |`)
      .replace(/\| Video prompts \| [\d,]+ \|/, `| Video prompts | ${fmt(videoN)} |`)
      .replace(/\| Text prompts \| [\d,]+ \|/, `| Text prompts | ${fmt(textN)} |`)
      .replace(/about [\d,]+ pages/, `about ${pages} pages`),
  );

  // "12,800+": no \b after the "+", which is followed by a space (two non-word characters).
  const bumpPlus = (s) => s.replace(/\b\d{1,3}(?:,\d{3})+\+/g, plus);
  for (const rel of [
    'server.json',
    'plugins/fillprompt/.claude-plugin/plugin.json',
    '.claude-plugin/marketplace.json',
  ]) {
    await patchFile(rel, bumpPlus);
  }
  await patchFile('plugins/fillprompt/skills/fillprompt/SKILL.md', (s) =>
    s.replace(/over [\d,]+(\+)? AI prompts/, `over ${fmt(Math.floor(total / 100) * 100)} AI prompts`),
  );
  console.log(`marketing counts synced (${fmt(imageN)} / ${fmt(videoN)} / ${fmt(textN)}, ${plus})`);
};

await syncMarketingCounts(images.length, videos.length, texts.length);

const { buildMcpCatalog } = await import('./mcp-catalog.mjs');
await buildMcpCatalog();

