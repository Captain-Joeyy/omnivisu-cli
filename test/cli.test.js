import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  buildWorkbenchUrl,
  estimateGenerationCredits,
  estimateImageCredits,
  getGenerationCatalog,
  getPricingSpecs,
  getUserCredits,
  getUserInfo,
} from '../src/index.js';
import { handleMcpRequest, MCP_TOOLS } from '../src/mcp.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_PATH = join(__dirname, '..', 'bin', 'cli.js');

let server;
let baseUrl;
let lastAuthHeader = null;

before(async () => {
  server = http.createServer(async (req, res) => {
    lastAuthHeader = req.headers.authorization || null;
    if (req.url === '/api/generation/catalog' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          code: 0,
          message: 'ok',
          data: {
            configured: true,
            types: [
              {
                type: 'image',
                available: true,
                reason: 'ok',
                billing: { mode: 'credits', credits: 2, priceVaries: true },
                models: [
                  {
                    id: 'gpt-image-2',
                    type: 'image',
                    supported: true,
                  },
                ],
                modelStates: [
                  {
                    modelId: 'gpt-image-2',
                    supported: true,
                    available: true,
                    reason: 'ok',
                    billing: { mode: 'credits', credits: 2, priceVaries: false },
                  },
                ],
              },
            ],
          },
        }),
      );
      return;
    }

    if (req.url === '/api/generation/image-estimate' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code: 0, message: 'ok', data: { available: true, totalCredits: 2 } }));
      return;
    }

    if (req.url === '/api/generation/estimate' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code: 0, message: 'ok', data: { available: true, totalCredits: 12 } }));
      return;
    }

    if (req.url === '/api/user/info' && req.method === 'GET') {
      if (req.headers.authorization !== 'Bearer sk_ov_valid_test') {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ code: -1, message: 'Invalid or revoked API key.' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          code: 0,
          message: 'ok',
          data: { id: 'u1', name: 'Tester', email: 't@example.org', plan: 'free', authorized: false },
        }),
      );
      return;
    }

    if (req.url?.startsWith('/api/user/credits') && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          code: 0,
          message: 'ok',
          data: { items: [{ transactionType: 'grant', credits: 6, status: 'active', description: 'Daily credits' }], total: 1 },
        }),
      );
      return;
    }

    if (req.url === '/pricing.md' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/markdown' });
      res.end('# OmniVisu Pricing\n- Free: 6 daily credits\n');
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ code: -1, message: 'Not found' }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(() => {
  server?.close();
});

test('SDK calls catalog, estimates, pricing, and builds safe workbench deep links', async () => {
  const catalog = await getGenerationCatalog({ baseUrl });
  assert.equal(catalog.configured, true);
  assert.equal(catalog.types[0].modelStates[0].modelId, 'gpt-image-2');

  const imgEst = await estimateImageCredits(
    { settings: { model: 'gpt-image-2', aspectRatio: '16:9' }, referenceCount: 0 },
    { baseUrl },
  );
  assert.equal(imgEst.totalCredits, 2);

  const genEst = await estimateGenerationCredits(
    { referenceCount: 0, request: { type: 'video', model: 'seedance-2-0' } },
    { baseUrl },
  );
  assert.equal(genEst.totalCredits, 12);

  const pricing = await getPricingSpecs({ baseUrl });
  assert.match(pricing, /6 daily credits/);

  const deepUrl = buildWorkbenchUrl(
    { type: 'video', model: 'seedance-2-0', prompt: 'Sunrise over Tokyo' },
    { baseUrl },
  );
  assert.equal(
    deepUrl,
    `${baseUrl}/?type=video&model=seedance-2-0&prompt=Sunrise+over+Tokyo#workspace`,
  );
  assert.throws(() => buildWorkbenchUrl({ type: 'invalid' }, { baseUrl }));
});

test('SDK sends Bearer API key and rejects invalid tokens with 401', async () => {
  const info = await getUserInfo({ baseUrl, apiKey: 'sk_ov_valid_test' });
  assert.equal(lastAuthHeader, 'Bearer sk_ov_valid_test');
  assert.equal(info.id, 'u1');

  const credits = await getUserCredits({ page: 1, pageSize: 10 }, { baseUrl, apiKey: 'sk_ov_valid_test' });
  assert.equal(credits.total, 1);

  await assert.rejects(
    () => getUserInfo({ baseUrl, apiKey: 'sk_ov_bad' }),
    (err) => err.status === 401 && /Invalid or revoked/.test(err.message),
  );
});

test('MCP server handles initialize, tools/list, and tools/call over JSON-RPC 2.0', async () => {
  const init = await handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' }, { baseUrl });
  assert.equal(init.result.serverInfo.name, 'omnivisu');

  const list = await handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { baseUrl });
  assert.equal(list.result.tools.length, MCP_TOOLS.length);

  const urlCall = await handleMcpRequest(
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'build_workbench_url',
        arguments: { type: 'image', prompt: 'Minimalist ceramic vase' },
      },
    },
    { baseUrl },
  );
  assert.match(urlCall.result.content[0].text, /type=image&prompt=Minimalist\+ceramic\+vase#workspace$/);

  const catalogCall = await handleMcpRequest(
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_generation_catalog', arguments: {} } },
    { baseUrl },
  );
  assert.match(catalogCall.result.content[0].text, /gpt-image-2/);
});

test('CLI stdio MCP smoke test responds cleanly to NDJSON initialize + tools/list', () => {
  const input = [
    JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
  ].join('\n') + '\n';
  const out = execFileSync(process.execPath, [CLI_PATH, 'mcp'], {
    input,
    encoding: 'utf8',
    timeout: 5000,
  });
  const lines = out.trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 2);
  assert.equal(lines[0].result.serverInfo.name, 'omnivisu');
  assert.equal(lines[1].result.tools.length, MCP_TOOLS.length);
});
