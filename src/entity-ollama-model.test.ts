import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { formatModelChoiceLabel, sortModelsByHistoricalLatency } from './entity-ollama-model.js';
import { listOllamaModels } from './entity-ollama-client.js';

describe('formatModelChoiceLabel', () => {
  let tempDir = '';

  afterEach(async () => {
    delete process.env.CREATE_PROJECT_OLLAMA_STATS_FILE;
    if (tempDir) {
      await fs.remove(tempDir);
      tempDir = '';
    }
  });

  it('muestra media histórica cuando existe', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'create-symfony-api-stats-'));
    process.env.CREATE_PROJECT_OLLAMA_STATS_FILE = path.join(tempDir, 'stats.json');
    await fs.writeJson(process.env.CREATE_PROJECT_OLLAMA_STATS_FILE, {
      version: 1,
      models: {
        'qwen2.5-coder:7b': { count: 2, totalMs: 60_000, lastMs: 30_000, updatedAt: '' },
      },
    });

    await expect(formatModelChoiceLabel('qwen2.5-coder:7b')).resolves.toContain('media ~30.0s');
    await expect(formatModelChoiceLabel('otro:7b')).resolves.toContain('sin datos aún');
  });
});

describe('sortModelsByHistoricalLatency', () => {
  let tempDir = '';

  afterEach(async () => {
    delete process.env.CREATE_PROJECT_OLLAMA_STATS_FILE;
    if (tempDir) {
      await fs.remove(tempDir);
      tempDir = '';
    }
  });

  it('ordena modelos con datos por media ascendente', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'create-symfony-api-stats-'));
    process.env.CREATE_PROJECT_OLLAMA_STATS_FILE = path.join(tempDir, 'stats.json');
    await fs.writeJson(process.env.CREATE_PROJECT_OLLAMA_STATS_FILE, {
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

describe('listOllamaModels', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lista modelos instalados', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ models: [{ name: 'qwen2.5-coder:7b' }, { name: 'llama3.2:3b' }] }),
      }),
    );

    await expect(listOllamaModels({ host: 'http://localhost:11434' })).resolves.toEqual([
      'llama3.2:3b',
      'qwen2.5-coder:7b',
    ]);
  });
});
