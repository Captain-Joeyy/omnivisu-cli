import {
  buildWorkbenchUrl,
  estimateGenerationCredits,
  estimateImageCredits,
  getGenerationCatalog,
  getPricingSpecs,
  getUserCredits,
  getUserInfo,
} from './index.js';

const SERVER_INFO = {
  name: 'omnivisu',
  version: '0.1.0',
};

const PROTOCOL_VERSION = '2024-11-05';

export const MCP_TOOLS = [
  {
    name: 'get_generation_catalog',
    description:
      'List all 96 supported OmniVisu video, image, music, and voice model endpoints with availability gating (plus minimum credit estimates when OMNIVISU_API_KEY is set).',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'estimate_generation_credits',
    description:
      'Return a public read-only credit total for an OmniVisu video, image, music, or voice generation draft.',
    inputSchema: {
      type: 'object',
      required: ['referenceCount', 'request'],
      properties: {
        referenceCount: {
          type: 'integer',
          minimum: 0,
          maximum: 10,
          description: 'Number of attached reference images (0 to 10).',
        },
        imageCount: {
          type: 'integer',
          minimum: 1,
          maximum: 4,
          description: 'Number of output images (default 1, max 4).',
        },
        request: {
          type: 'object',
          required: ['type', 'model'],
          properties: {
            type: { type: 'string', enum: ['video', 'image', 'music', 'voice'] },
            model: { type: 'string' },
            prompt: { type: 'string' },
            aspectRatio: { type: 'string' },
            resolution: { type: 'string' },
            duration: { type: 'string' },
            durationSeconds: { type: 'integer' },
            sound: { type: 'boolean' },
          },
        },
      },
    },
  },
  {
    name: 'estimate_image_credits',
    description:
      'Return a public settings-only credit estimate for an OmniVisu image generation configuration without sending prompt text or files.',
    inputSchema: {
      type: 'object',
      required: ['settings'],
      properties: {
        settings: {
          type: 'object',
          required: ['model'],
          properties: {
            model: { type: 'string' },
            aspectRatio: { type: 'string' },
            resolution: { type: 'string' },
            outputFormat: { type: 'string' },
            background: { type: 'string' },
          },
        },
        referenceCount: { type: 'integer', minimum: 0, maximum: 8 },
        imageCount: { type: 'integer', minimum: 1, maximum: 4 },
      },
    },
  },
  {
    name: 'get_pricing_specs',
    description:
      'Fetch the authoritative OmniVisu credit pricing table, free daily allowance, permanent packs, and operational boundaries from https://omnivisu.com/pricing.md.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'build_workbench_url',
    description:
      'Build a direct OmniVisu Studio deep link that pre-fills the generation type, optional model id, and prompt inside the web workbench.',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['video', 'image', 'music', 'voice'] },
        model: { type: 'string', description: 'Optional model id from get_generation_catalog.' },
        prompt: { type: 'string', description: 'Prompt text to pre-fill (max 2000 chars).' },
      },
    },
  },
  {
    name: 'get_account_info',
    description:
      'Verify the configured OMNIVISU_API_KEY and return the authenticated account profile and plan status.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'get_credit_ledger',
    description:
      'Read paginated credit ledger transactions for the account authenticated by OMNIVISU_API_KEY.',
    inputSchema: {
      type: 'object',
      properties: {
        page: { type: 'integer', minimum: 1 },
        pageSize: { type: 'integer', minimum: 1, maximum: 100 },
        transactionType: { type: 'string' },
        search: { type: 'string' },
      },
    },
  },
];

export async function handleMcpRequest(msg, options = {}) {
  const { id, method, params } = msg ?? {};

  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return null;
  }

  if (method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: params?.protocolVersion || PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      },
    };
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: MCP_TOOLS },
    };
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const args = params?.arguments ?? {};
    try {
      if (toolName === 'get_generation_catalog') {
        const data = await getGenerationCatalog(options);
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] },
        };
      }
      if (toolName === 'estimate_generation_credits') {
        const data = await estimateGenerationCredits(args, options);
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] },
        };
      }
      if (toolName === 'estimate_image_credits') {
        const data = await estimateImageCredits(args, options);
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] },
        };
      }
      if (toolName === 'get_pricing_specs') {
        const markdown = await getPricingSpecs(options);
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: markdown }] },
        };
      }
      if (toolName === 'build_workbench_url') {
        const url = buildWorkbenchUrl(args, options);
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: url }] },
        };
      }
      if (toolName === 'get_account_info') {
        const data = await getUserInfo(options);
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] },
        };
      }
      if (toolName === 'get_credit_ledger') {
        const data = await getUserCredits(args, options);
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] },
        };
      }

      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Unknown tool: ${toolName}` },
      };
    } catch (error) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : String(error),
            },
          ],
        },
      };
    }
  }

  if (id === undefined) return null;
  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  };
}

export function startMcpStdioServer(options = {}) {
  let buffer = Buffer.alloc(0);
  let framing = 'ndjson';

  const send = (payload) => {
    const json = JSON.stringify(payload);
    if (framing === 'content-length') {
      const len = Buffer.byteLength(json, 'utf8');
      process.stdout.write(`Content-Length: ${len}\r\n\r\n${json}`);
    } else {
      process.stdout.write(`${json}\n`);
    }
  };

  const dispatchMessage = async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      send({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error' },
      });
      return;
    }
    const response = await handleMcpRequest(msg, options);
    if (response) send(response);
  };

  const drain = () => {
    while (buffer.length > 0) {
      const preview = buffer.slice(0, 32).toString('utf8');
      if (/^Content-Length:/i.test(preview)) {
        framing = 'content-length';
        const headerEnd = buffer.indexOf('\r\n\r\n');
        if (headerEnd === -1) return;
        const headerStr = buffer.slice(0, headerEnd).toString('utf8');
        const match = /Content-Length:\s*(\d+)/i.exec(headerStr);
        if (!match) {
          buffer = buffer.slice(headerEnd + 4);
          continue;
        }
        const length = Number(match[1]);
        const bodyStart = headerEnd + 4;
        if (buffer.length < bodyStart + length) return;
        const body = buffer.slice(bodyStart, bodyStart + length).toString('utf8');
        buffer = buffer.slice(bodyStart + length);
        void dispatchMessage(body);
      } else {
        const nl = buffer.indexOf('\n');
        if (nl === -1) return;
        const line = buffer.slice(0, nl).toString('utf8').trim();
        buffer = buffer.slice(nl + 1);
        if (line) {
          framing = 'ndjson';
          void dispatchMessage(line);
        }
      }
    }
  };

  process.stdin.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    drain();
  });
  process.stdin.resume();
}
