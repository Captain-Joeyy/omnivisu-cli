#!/usr/bin/env node
import { execFile } from 'node:child_process';
import {
  buildWorkbenchUrl,
  DEFAULT_BASE_URL,
  estimateGenerationCredits,
  estimateImageCredits,
  getGenerationCatalog,
  getPricingSpecs,
  getUserCredits,
  getUserInfo,
} from '../src/index.js';
import { startMcpStdioServer } from '../src/mcp.js';

const VERSION = '0.1.0';

function printHelp() {
  console.log(`omnivisu v${VERSION} — Official OmniVisu CLI & MCP Server

Usage:
  omnivisu catalog [--json]
  omnivisu pricing
  omnivisu estimate --model <id> [--type <video|image|music|voice>] [--ratio <r>] [--resolution <res>] [--duration <s>] [--refs <n>] [--count <n>] [--json]
  omnivisu workbench [--type <video|image|music|voice>] [--model <id>] [--prompt <text>] [--open]
  omnivisu whoami [--json]
  omnivisu credits [--page <n>] [--page-size <n>] [--json]
  omnivisu mcp

Global options:
  --base-url <url>      Override API origin (default: ${DEFAULT_BASE_URL})
  --api-key <key>       Override OMNIVISU_API_KEY (sk_ov_...)
  --json                Output raw JSON
  -h, --help            Show this help message
  -v, --version         Show CLI version

Examples:
  omnivisu catalog
  omnivisu estimate --type image --model gpt-image-2 --ratio 16:9
  omnivisu workbench --type video --prompt "Slow drone glide over neon harbor" --open
  omnivisu mcp

Docs:    https://omnivisu.com/developers
Support: https://omnivisu.com/contact`);
}

function parseFlags(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (
      arg === '--json' ||
      arg === '--open' ||
      arg === '--help' ||
      arg === '-h' ||
      arg === '--version' ||
      arg === '-v'
    ) {
      flags[arg.replace(/^-+/, '')] = true;
      continue;
    }
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
      continue;
    }
    positionals.push(arg);
  }
  return { positionals, flags };
}

function openBrowser(url) {
  const cmd =
    process.platform === 'darwin'
      ? 'open'
      : process.platform === 'win32'
        ? 'cmd'
        : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  execFile(cmd, args, (err) => {
    if (err) {
      console.error(`Could not open browser automatically: ${err.message}`);
    }
  });
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === '-h' || command === '--help' || command === 'help') {
    printHelp();
    return;
  }
  if (command === '-v' || command === '--version' || command === 'version') {
    console.log(VERSION);
    return;
  }

  const { positionals, flags } = parseFlags(rest);
  if (flags.help || flags.h) {
    printHelp();
    return;
  }

  const options = {
    ...(flags['base-url'] ? { baseUrl: flags['base-url'] } : {}),
    ...(flags['api-key'] ? { apiKey: flags['api-key'] } : {}),
  };

  if (command === 'mcp') {
    startMcpStdioServer(options);
    return;
  }

  if (command === 'catalog') {
    const data = await getGenerationCatalog(options);
    if (flags.json) {
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    console.log(`Configured: ${data.configured ? 'yes' : 'no'}`);
    for (const group of data.types || []) {
      const states = group.modelStates || [];
      const supported = states.filter((m) => m.supported);
      console.log(`\n${group.type.toUpperCase()} (${supported.length} supported models)`);
      for (const m of supported.slice(0, 12)) {
        const price = m.billing ? ` — from ${m.billing.credits} credits` : '';
        console.log(`  - ${m.modelId} (${m.reason})${price}`);
      }
      if (supported.length > 12) {
        console.log(`  ... and ${supported.length - 12} more (use --json to list all)`);
      }
    }
    return;
  }

  if (command === 'pricing') {
    const text = await getPricingSpecs(options);
    console.log(text);
    return;
  }

  if (command === 'estimate') {
    const model = flags.model || positionals[0];
    if (!model) {
      console.error('Error: Provide --model <id>. Example: omnivisu estimate --type image --model gpt-image-2');
      process.exit(1);
    }
    const type = String(flags.type || 'image').toLowerCase();
    const referenceCount = Number(flags.refs ?? 0);
    const imageCount = flags.count !== undefined ? Number(flags.count) : undefined;

    const data =
      type === 'image' && !flags.duration && !flags['full-request']
        ? await estimateImageCredits(
            {
              settings: {
                model,
                ...(flags.ratio ? { aspectRatio: flags.ratio } : {}),
                ...(flags.resolution ? { resolution: flags.resolution } : {}),
              },
              referenceCount,
              ...(imageCount !== undefined ? { imageCount } : {}),
            },
            options,
          )
        : await estimateGenerationCredits(
            {
              referenceCount,
              ...(imageCount !== undefined ? { imageCount } : {}),
              request: {
                type,
                model,
                ...(flags.ratio ? { aspectRatio: flags.ratio } : {}),
                ...(flags.resolution ? { resolution: flags.resolution } : {}),
                ...(flags.duration ? { duration: String(flags.duration) } : {}),
              },
            },
            options,
          );

    if (flags.json) {
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    console.log(JSON.stringify(data, null, 2));
    return;
  }

  if (command === 'workbench') {
    const prompt = flags.prompt || positionals.join(' ') || undefined;
    const url = buildWorkbenchUrl(
      {
        type: flags.type || undefined,
        model: flags.model || undefined,
        prompt,
      },
      options,
    );
    console.log(url);
    if (flags.open) openBrowser(url);
    return;
  }

  if (command === 'whoami') {
    const data = await getUserInfo(options);
    if (flags.json) {
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    console.log(`User:  ${data.name} <${data.email}>`);
    console.log(`Plan:  ${data.plan}`);
    console.log(`ID:    ${data.id}`);
    return;
  }

  if (command === 'credits') {
    const data = await getUserCredits(
      {
        page: flags.page ? Number(flags.page) : 1,
        pageSize: flags['page-size'] ? Number(flags['page-size']) : 20,
      },
      options,
    );
    if (flags.json) {
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    console.log(`Total ledger entries: ${data.total}`);
    for (const item of data.items || []) {
      console.log(
        `  - [${item.transactionType}] ${item.credits} credits (${item.status}) — ${item.description || item.transactionNo}`,
      );
    }
    return;
  }

  console.error(`Unknown command: ${command}\nRun "omnivisu --help" for usage.`);
  process.exit(1);
}

main().catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
