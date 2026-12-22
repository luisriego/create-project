import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { formatModelChoiceLabel, sortModelsByHistoricalLatency } from './entity-llama-model.js';
import { listLlamaModels } from './entity-llama-client.js';

describe('formatModelChoiceLabel', () => {
  let tempDir = '';

  afterEach(async () => {
    delete process.env.CREATE_PROJECT_LLAMA_STATS_FILE;
    if (tempDir) {
      await fs.remove(tempDir);
      tempDir = '';
    }
  });

  it('muestra media histórica cuando existe', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'create-symfony-api-stats-'));
    process.env.CREATE_PROJECT_LLAMA_STATS_FILE = path.join(tempDir, 'stats.json');
    await fs.writeJson(process.env.CREATE_PROJECT_LLAMA_STATS_FILE, {
      version: 1,
      models: {
        'qwen2.5-coder-7b-instruct': { count: 2, totalMs: 60_000, lastMs: 30_000, updatedAt: '' },
      },
    });

    await expect(formatModelChoiceLabel('qwen2.5-coder-7b-instruct')).resolves.toContain('media ~30.0s');
    await expect(formatModelChoiceLabel('otro-modelo')).resolves.toContain('sin datos aún');
  });
});

describe('sortModelsByHistoricalLatency', () => {
  let tempDir = '';

  afterEach(async () => {
    delete process.env.CREATE_PROJECT_LLAMA_STATS_FILE;
    if (tempDir) {
      await fs.remove(tempDir);
      tempDir = '';
    }
  });

  it('ordena modelos con datos por media ascendente', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'create-symfony-api-stats-'));
    process.env.CREATE_PROJECT_LLAMA_STATS_FILE = path.join(tempDir, 'stats.json');
    await fs.writeJson(process.env.CREATE_PROJECT_LLAMA_STATS_FILE, {
      version: 1,
      models: {
        lento: { count: 1, totalMs: 90_000, lastMs: 90_000, updatedAt: '' },
        rapido: { count: 1, totalMs: 20_000, lastMs: 20_000, updatedAt: '' },
      },
    });

    await expect(sortModelsByHistoricalLatency(['lento', 'rapido', 'nuevo'])).resolves.toEqual([
      'rapido',
      'lento',
      'nuevo',
    ]);
  });
});

describe('listLlamaModels', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lista modelos servidos', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: [{ id: 'qwen2.5-coder-7b-instruct' }, { id: 'llama-3.2-3b-instruct' }],
        }),
      }),
    );

    await expect(listLlamaModels({ host: 'http://localhost:11434' })).resolves.toEqual([
      'llama-3.2-3b-instruct',
      'qwen2.5-coder-7b-instruct',
    ]);
  });
});