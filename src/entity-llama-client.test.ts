import { describe, expect, it, vi, afterEach } from 'vitest';
import { checkLlamaStatus } from './entity-llama-client.js';

describe('checkLlamaStatus', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('detecta modelo disponible', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: [{ id: 'qwen2.5-coder-7b-instruct' }] }),
      }),
    );

    const status = await checkLlamaStatus({
      host: 'http://localhost:11434',
      model: 'qwen2.5-coder-7b-instruct',
    });

    expect(status).toEqual({ ok: true, model: 'qwen2.5-coder-7b-instruct' });
  });

  it('informa si el modelo no está cargado', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: [{ id: 'other-model' }] }),
      }),
    );

    const status = await checkLlamaStatus({
      host: 'http://localhost:11434',
      model: 'qwen2.5-coder-7b-instruct',
    });

    expect(status.ok).toBe(false);
    if (!status.ok) {
      expect(status.reason).toContain('qwen2.5-coder-7b-instruct');
    }
  });

  it('sin modelo configurado acepta el primer modelo servido', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: [{ id: 'llama-3.2-3b' }, { id: 'zephyr-7b' }] }),
      }),
    );

    const status = await checkLlamaStatus({
      host: 'http://localhost:11434',
      model: '',
    });

    expect(status).toEqual({ ok: true, model: 'llama-3.2-3b' });
  });
});