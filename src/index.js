export const DEFAULT_BASE_URL = 'https://omnivisu.com';
export const VALID_TYPES = ['video', 'image', 'music', 'voice'];

function normalizeBaseUrl(baseUrl) {
  const raw = (baseUrl || process.env.OMNIVISU_BASE_URL || DEFAULT_BASE_URL).trim();
  const parsed = new URL(raw);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('baseUrl must use http:// or https://');
  }
  return parsed.origin;
}

function buildHeaders(options = {}, hasJsonBody = false) {
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'omnivisu-cli/0.1.0',
  };
  if (hasJsonBody) {
    headers['Content-Type'] = 'application/json';
  }
  const apiKey = options.apiKey || process.env.OMNIVISU_API_KEY;
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

async function requestJson(method, path, body, options = {}) {
  const origin = normalizeBaseUrl(options.baseUrl);
  const timeoutMs = options.timeoutMs ?? 20_000;
  const hasBody = body !== undefined;

  const res = await fetch(`${origin}${path}`, {
    method,
    headers: buildHeaders(options, hasBody),
    ...(hasBody ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Unexpected non-JSON response (${res.status}) from ${path}`);
  }

  if (!res.ok || (typeof json?.code === 'number' && json.code !== 0)) {
    const message =
      json?.message || json?.error || `Request failed with status ${res.status}`;
    const err = new Error(message);
    err.status = res.status;
    err.errorCode = json?.data?.error_code;
    throw err;
  }

  return json?.data ?? json;
}

async function requestText(path, options = {}) {
  const origin = normalizeBaseUrl(options.baseUrl);
  const timeoutMs = options.timeoutMs ?? 15_000;
  const res = await fetch(`${origin}${path}`, {
    method: 'GET',
    headers: {
      Accept: 'text/plain, text/markdown',
      'User-Agent': 'omnivisu-cli/0.1.0',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${path} (${res.status})`);
  }
  return res.text();
}

/**
 * List supported OmniVisu generation models grouped by type.
 * When OMNIVISU_API_KEY (or options.apiKey) is provided, responses include
 * minimum credit estimates for each available model.
 */
export async function getGenerationCatalog(options = {}) {
  return requestJson('GET', '/api/generation/catalog', undefined, options);
}

/**
 * Fetch the localized public pricing catalog (/api/pricing/catalog).
 */
export async function getPricingCatalog(options = {}) {
  return requestJson('GET', '/api/pricing/catalog', undefined, options);
}

/**
 * Public read-only credit estimate for video, image, music, or voice drafts.
 */
export async function estimateGenerationCredits(params, options = {}) {
  if (!params || typeof params !== 'object') {
    throw new Error('Estimate parameters object is required.');
  }
  const req = params.request && typeof params.request === 'object' ? { ...params.request } : {};
  if (!req.idempotencyKey) {
    req.idempotencyKey = `est_${crypto.randomUUID()}`;
  }
  if (!req.prompt) {
    req.prompt = 'x';
  }
  const payload = {
    referenceCount: Number(params.referenceCount ?? 0),
    ...(params.imageCount !== undefined ? { imageCount: Number(params.imageCount) } : {}),
    request: req,
  };
  return requestJson('POST', '/api/generation/estimate', payload, options);
}

/**
 * Public settings-only credit estimate for image workbench options.
 */
export async function estimateImageCredits(params, options = {}) {
  if (!params || typeof params !== 'object' || !params.settings) {
    throw new Error('Image estimate requires a settings object.');
  }
  const payload = {
    ...params,
    referenceCount: Number(params.referenceCount ?? 0),
  };
  return requestJson('POST', '/api/generation/image-estimate', payload, options);
}

/**
 * Authenticated exact signed credit quote (/api/generation/quote).
 */
export async function createGenerationQuote(params, options = {}) {
  if (!params || typeof params !== 'object') {
    throw new Error('Quote parameters object is required.');
  }
  const req = params.request && typeof params.request === 'object' ? { ...params.request } : {};
  if (!req.idempotencyKey) {
    req.idempotencyKey = `q_${crypto.randomUUID()}`;
  }
  if (!req.prompt) {
    req.prompt = 'x';
  }
  return requestJson(
    'POST',
    '/api/generation/quote',
    {
      ...params,
      referenceCount: Number(params.referenceCount ?? 0),
      request: req,
    },
    options,
  );
}

/**
 * Fetch the authenticated user profile and plan status (/api/user/info).
 */
export async function getUserInfo(options = {}) {
  return requestJson('GET', '/api/user/info', undefined, options);
}

/**
 * Fetch credit balance breakdown (/api/credits).
 */
export async function getCreditOverview(options = {}) {
  return requestJson('GET', '/api/credits?view=overview', undefined, options);
}

/**
 * Fetch paginated credit ledger history (/api/user/credits).
 */
export async function getUserCredits(params = {}, options = {}) {
  const qs = new URLSearchParams();
  if (params.page !== undefined) qs.set('page', String(params.page));
  if (params.pageSize !== undefined) qs.set('pageSize', String(params.pageSize));
  if (params.transactionType) qs.set('transactionType', String(params.transactionType));
  if (params.search) qs.set('search', String(params.search));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return requestJson('GET', `/api/user/credits${suffix}`, undefined, options);
}

/**
 * Build an OmniVisu workbench deep link pre-filled with type, optional model, and prompt.
 */
export function buildWorkbenchUrl(params = {}, options = {}) {
  const origin = normalizeBaseUrl(options.baseUrl);
  const qs = new URLSearchParams();
  if (params.type) {
    const normalizedType = String(params.type).trim().toLowerCase();
    if (!VALID_TYPES.includes(normalizedType)) {
      throw new Error(`type must be one of: ${VALID_TYPES.join(', ')}`);
    }
    qs.set('type', normalizedType);
  }
  if (params.model) {
    qs.set('model', String(params.model).trim().slice(0, 80));
  }
  if (params.prompt) {
    qs.set('prompt', String(params.prompt).trim().slice(0, 2000));
  }
  const query = qs.toString();
  return `${origin}/${query ? `?${query}` : ''}#workspace`;
}

/**
 * Fetch the authoritative Markdown pricing & limits guide (/pricing.md).
 */
export async function getPricingSpecs(options = {}) {
  return requestText('/pricing.md', options);
}

/**
 * Fetch the concise machine-readable OmniVisu overview (/llms.txt).
 */
export async function getLlmsSummary(options = {}) {
  return requestText('/llms.txt', options);
}
