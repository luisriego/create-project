import { describe, expect, it } from 'vitest';
import { resolveGenerateTimeoutMs, LARGE_OLLAMA_GENERATE_TIMEOUT_MS } from './entity-ollama-config.js';
import { describeOllamaFetchError, isLargeOllamaModel } from './entity-ollama-errors.js';

describe('resolveGenerateTimeoutMs', () => {
  it('usa timeout largo para modelos grandes', () => {
    expect(resolveGenerateTimeoutMs('qwen3.6:35b-a3b')).toBe(LARGE_OLLAMA_GENERATE_TIMEOUT_MS);
    expect(resolveGenerateTimeoutMs('qwen2.5-coder:7b')).toBe(120_000);
  });
});

describe('describeOllamaFetchError', () => {
  it('explica fetch failed en modelos grandes', () => {
    const message = describeOllamaFetchError(new TypeError('fetch failed'), {
      host: 'http://localhost:11434',
      model: 'qwen3.6:35b-a3b',
    });

    expect(message).toContain('35B');
    expect(message).toContain('qwen2.5-coder:7b');
  });

  it('detecta modelos grandes por nombre', () => {
    expect(isLargeOllamaModel('qwen3.6:35b-a3b')).toBe(true);
    expect(isLargeOllamaModel('qwen2.5-coder:7b')).toBe(false);
  });
});
