import { describe, expect, it } from 'vitest';
import { resolveGenerateTimeoutMs, LARGE_LLAMA_GENERATE_TIMEOUT_MS } from './entity-llama-config.js';
import { describeLlamaFetchError, isLargeLlamaModel } from './entity-llama-errors.js';

describe('resolveGenerateTimeoutMs', () => {
  it('usa timeout largo para modelos grandes', () => {
    expect(resolveGenerateTimeoutMs('qwen3.6:35b-a3b')).toBe(LARGE_LLAMA_GENERATE_TIMEOUT_MS);
    expect(resolveGenerateTimeoutMs('qwen2.5-coder-7b-instruct')).toBe(120_000);
  });
});

describe('describeLlamaFetchError', () => {
  it('explica fetch failed en modelos grandes', () => {
    const message = describeLlamaFetchError(new TypeError('fetch failed'), {
      host: 'http://localhost:11434',
      model: 'qwen3.6:35b-a3b',
    });

    expect(message).toContain('35B');
    expect(message).toContain('qwen3.6:35b-a3b');
  });

  it('detecta modelos grandes por nombre', () => {
    expect(isLargeLlamaModel('qwen3.6:35b-a3b')).toBe(true);
    expect(isLargeLlamaModel('qwen2.5-coder-7b-instruct')).toBe(false);
  });
});