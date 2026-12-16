/**
 * Minimal NVIDIA NIM client (OpenAI-compatible).
 * Base: https://integrate.api.nvidia.com/v1
 * Key:  NVIDIA_API_KEY from build.nvidia.com (starts with nvapi-)
 */
export const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';
/** Compact hosted chat model (llama-3.1-8b-instruct free endpoint is retired). */
export const DEFAULT_MODEL = 'nvidia/nemotron-3.5-bolt-e4b';

export function getApiKey() {
  // Prefer NVIDIA_API_KEY; also accept NVIDIA (common App Secrets short name).
  const key = process.env.NVIDIA_API_KEY?.trim() || process.env.NVIDIA?.trim();
  return key || null;
}

/**
 * @param {object} opts
 * @param {Array<{role: string, content: string}>} opts.messages
 * @param {string} [opts.model]
 * @param {number} [opts.max_tokens]
 * @param {number} [opts.temperature]
 * @param {string} [opts.apiKey]
 * @param {AbortSignal} [opts.signal]
 */
export async function chatCompletions({
  messages,
  model = DEFAULT_MODEL,
  max_tokens = 256,
  temperature = 0.2,
  apiKey = getApiKey(),
  signal,
} = {}) {
  if (!apiKey) {
    const err = new Error('NVIDIA_API_KEY is not set');
    err.code = 'MISSING_KEY';
    throw err;
  }
  const res = await fetch(`${NVIDIA_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ model, messages, max_tokens, temperature, stream: false }),
    signal,
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; }
  catch { data = { raw: text }; }

  // 202 Accepted = still pending; res.ok is true but there is no completion yet.
  if (res.status === 202) {
    const err = new Error(data?.error?.message || data?.detail || 'NVIDIA API response still pending (HTTP 202)');
    err.code = 'PENDING';
    err.status = 202;
    err.body = data;
    throw err;
  }

  if (!res.ok) {
    const err = new Error(data?.error?.message || data?.detail || `NVIDIA API HTTP ${res.status}`);
    err.code = 'HTTP_ERROR';
    err.status = res.status;
    err.body = data;
    throw err;
  }

  if (!data?.choices?.[0]?.message) {
    const err = new Error('NVIDIA API returned no completion choices');
    err.code = 'EMPTY_COMPLETION';
    err.status = res.status;
    err.body = data;
    throw err;
  }

  return data;
}

export function contentFromCompletion(data) {
  return data?.choices?.[0]?.message?.content ?? '';
}
