#!/usr/bin/env node
/**
 * Smoke-test NVIDIA NIM chat completions.
 *
 *   NVIDIA_API_KEY=nvapi-... node scripts/nvidia-smoke.mjs
 *   NVIDIA_API_KEY=nvapi-... node scripts/nvidia-smoke.mjs "Say hi in five words"
 *
 * Get a key: https://build.nvidia.com/settings/api-keys
 */
import {
  DEFAULT_MODEL,
  chatCompletions,
  contentFromCompletion,
  getApiKey,
} from './nvidia-client.mjs';

const prompt = process.argv.slice(2).join(' ').trim()
  || 'Reply with exactly: nvidia-ok';

if (!getApiKey()) {
  console.error('Missing NVIDIA_API_KEY.');
  console.error('Create one at https://build.nvidia.com/settings/api-keys');
  console.error('Then: NVIDIA_API_KEY=nvapi-... node scripts/nvidia-smoke.mjs');
  process.exit(2);
}

try {
  const data = await chatCompletions({
    model: process.env.NVIDIA_MODEL || DEFAULT_MODEL,
    max_tokens: 64,
    messages: [{ role: 'user', content: prompt }],
  });
  const content = contentFromCompletion(data).trim();
  if (!content) {
    const err = new Error('NVIDIA API returned empty content');
    err.code = 'EMPTY_CONTENT';
    throw err;
  }
  console.log(JSON.stringify({
    ok: true,
    model: data?.model || process.env.NVIDIA_MODEL || DEFAULT_MODEL,
    content,
  }, null, 2));
} catch (err) {
  console.error(JSON.stringify({
    ok: false,
    code: err.code || 'ERROR',
    status: err.status || null,
    message: err.message,
  }, null, 2));
  process.exit(1);
}
