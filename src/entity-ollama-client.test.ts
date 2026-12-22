import { describe, expect, it, vi, afterEach } from 'vitest';
import { checkOllamaStatus } from './entity-ollama-client.js';

describe('checkOllamaStatus', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('detecta modelo disponible', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ models: [{ name: 'qwen2.5-coder:7b' }] }),
      }),
    );

    const status = await checkOllamaStatus({
      host: 'http://localhost:11434',
      model: 'qwen2.5-coder:7b',
    });

    expect(status).toEqual({ ok: true, model: 'qwen2.5-coder:7b' });
  });

  it('informa si el modelo no está instalado', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ models: [{ name: 'other:7b' }] }),
      }),
    );

    const status = await checkOllamaStatus({
      host: 'http://localhost:11434',
      model: 'qwen2.5-coder:7b',
    });

    expect(status.ok).toBe(false);
    if (!status.ok) {
      expect(status.reason).toContain('qwen2.5-coder:7b');
    }
  });
});
