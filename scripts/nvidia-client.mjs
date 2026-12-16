/**
 * Minimal NVIDIA NIM client (OpenAI-compatible).
 * Base: https://integrate.api.nvidia.com/v1
 * Key:  NVIDIA_API_KEY from build.nvidia.com (starts with nvapi-)
 *
 * Hosted endpoints may return HTTP 202 with NVCF-REQID; we poll
 * https://api.nvcf.nvidia.com/v2/nvcf/pexec/status/{reqId} until 200.
 */
export const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';
export const NVCF_STATUS_URL = 'https://api.nvcf.nvidia.com/v2/nvcf/pexec/status';
/** Compact hosted chat model (llama-3.1-8b-instruct free endpoint is retired). */
export const DEFAULT_MODEL = 'nvidia/nemotron-3.5-bolt-e4b';

const DEFAULT_POLL_INTERVAL_MS = 500;
const DEFAULT_POLL_TIMEOUT_MS = 60_000;

export function getApiKey() {
  // Prefer NVIDIA_API_KEY; also accept NVIDIA (common App Secrets short name).
  const key = process.env.NVIDIA_API_KEY?.trim() || process.env.NVIDIA?.trim();
  return key || null;
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(Object.assign(new Error('Aborted'), { code: 'ABORTED' }));
      return;
    }
    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      clearTimeout(t);
      reject(Object.assign(new Error('Aborted'), { code: 'ABORTED' }));
    };
    const t = setTimeout(() => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function parseJsonBody(text) {
  try { return text ? JSON.parse(text) : null; }
  catch { return { raw: text }; }
}

function headerGet(res, name) {
  return res.headers.get(name) || res.headers.get(name.toLowerCase());
}

function httpError(data, status, fallback) {
  const err = new Error(data?.error?.message || data?.detail || fallback || `NVIDIA API HTTP ${status}`);
  err.code = status === 202 ? 'PENDING' : 'HTTP_ERROR';
  err.status = status;
  err.body = data;
  return err;
}

function pollTimeoutError(requestId, pollTimeoutMs, body = null) {
  return Object.assign(
    new Error(`NVIDIA poll timed out after ${pollTimeoutMs}ms (req ${requestId})`),
    { code: 'POLL_TIMEOUT', status: 202, body },
  );
}

/** Combine caller abort with a hard deadline so stalled fetches cannot outlive the poll budget. */
function deadlineSignal(signal, deadlineMs) {
  const remaining = Math.max(1, deadlineMs - Date.now());
  const timeout = AbortSignal.timeout(remaining);
  if (!signal) return timeout;
  return AbortSignal.any([signal, timeout]);
}

function abortedError() {
  return Object.assign(new Error('Aborted'), { code: 'ABORTED' });
}

function isAbortLike(err) {
  return err?.name === 'AbortError'
    || err?.name === 'TimeoutError'
    || err?.code === 'ABORTED'
    || err?.code === 20
    || err?.code === 23;
}

/**
 * Poll NVCF until the invocation completes (200) or times out.
 * Status is fetched immediately (before sleeping) so a short pollTimeoutMs
 * still gets at least one status request.
 * @param {string} requestId
 * @param {string} apiKey
 * @param {{ signal?: AbortSignal, pollIntervalMs?: number, pollTimeoutMs?: number }} [opts]
 */
export async function pollNvcfStatus(requestId, apiKey, {
  signal,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  pollTimeoutMs = DEFAULT_POLL_TIMEOUT_MS,
} = {}) {
  if (!requestId) {
    throw Object.assign(new Error('NVIDIA returned HTTP 202 without NVCF-REQID'), { code: 'MISSING_REQID' });
  }
  const url = `${NVCF_STATUS_URL}/${encodeURIComponent(requestId)}`;
  const deadline = Date.now() + pollTimeoutMs;

  while (true) {
    if (signal?.aborted) throw abortedError();
    if (Date.now() >= deadline) throw pollTimeoutError(requestId, pollTimeoutMs);

    let data;
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
        },
        signal: deadlineSignal(signal, deadline),
      });
      const text = await res.text();
      data = parseJsonBody(text);

      if (res.status === 202) {
        // Wait between polls only after a pending response, capped by remaining budget.
        const remaining = deadline - Date.now();
        if (remaining <= 0) throw pollTimeoutError(requestId, pollTimeoutMs, data);
        await sleep(Math.min(pollIntervalMs, remaining), signal);
        continue;
      }

      if (!res.ok) throw httpError(data, res.status);

      if (!data?.choices?.[0]?.message) {
        throw Object.assign(new Error('NVIDIA API returned no completion choices'), {
          code: 'EMPTY_COMPLETION',
          status: res.status,
          body: data,
        });
      }
      return data;
    } catch (err) {
      if (err?.code === 'POLL_TIMEOUT' || err?.code === 'HTTP_ERROR' || err?.code === 'EMPTY_COMPLETION') {
        throw err;
      }
      // Prefer the caller's abort over our poll-deadline timeout.
      if (signal?.aborted) throw abortedError();
      if (isAbortLike(err) || Date.now() >= deadline) {
        throw pollTimeoutError(requestId, pollTimeoutMs, data ?? null);
      }
      throw err;
    }
  }
}

/**
 * @param {object} opts
 * @param {Array<{role: string, content: string}>} opts.messages
 * @param {string} [opts.model]
 * @param {number} [opts.max_tokens]
 * @param {number} [opts.temperature]
 * @param {string} [opts.apiKey]
 * @param {AbortSignal} [opts.signal]
 * @param {number} [opts.pollIntervalMs]
 * @param {number} [opts.pollTimeoutMs]
 */
export async function chatCompletions({
  messages,
  model = DEFAULT_MODEL,
  max_tokens = 256,
  temperature = 0.2,
  apiKey = getApiKey(),
  signal,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  pollTimeoutMs = DEFAULT_POLL_TIMEOUT_MS,
} = {}) {
  if (!apiKey) {
    const err = new Error('NVIDIA_API_KEY (or NVIDIA) is not set');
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
    signal: deadlineSignal(signal, Date.now() + 60000),
  });
  const text = await res.text();
  const data = parseJsonBody(text);

  if (res.status === 202) {
    const reqId = headerGet(res, 'NVCF-REQID');
    return pollNvcfStatus(reqId, apiKey, { signal, pollIntervalMs, pollTimeoutMs });
  }

  if (!res.ok) throw httpError(data, res.status);

  if (!data?.choices?.[0]?.message) {
    throw Object.assign(new Error('NVIDIA API returned no completion choices'), {
      code: 'EMPTY_COMPLETION',
      status: res.status,
      body: data,
    });
  }

  return data;
}

export function contentFromCompletion(data) {
  return data?.choices?.[0]?.message?.content ?? '';
}
