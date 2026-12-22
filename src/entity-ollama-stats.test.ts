import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  formatLatency,
  getAverageLatencyMs,
  loadOllamaStats,
  ollamaStatsFilePath,
  recordOllamaLatency,
} from './entity-ollama-stats.js';

describe('formatLatency', () => {
  it('formatea milisegundos y segundos', () => {
    expect(formatLatency(450)).toBe('450ms');
    expect(formatLatency(28000)).toBe('28.0s');
    expect(formatLatency(90_000)).toBe('1m 30s');
  });
});

describe('ollama stats persistence', () => {
  const previousStatsFile = process.env.CREATE_PROJECT_OLLAMA_STATS_FILE;
  let tempDir = '';

  afterEach(async () => {
    if (previousStatsFile) {
      process.env.CREATE_PROJECT_OLLAMA_STATS_FILE = previousStatsFile;
    } else {
      delete process.env.CREATE_PROJECT_OLLAMA_STATS_FILE;
    }

    if (tempDir) {
      await fs.remove(tempDir);
      tempDir = '';
    }
  });

  it('calcula media acumulada por modelo', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'create-symfony-api-stats-'));
    process.env.CREATE_PROJECT_OLLAMA_STATS_FILE = path.join(tempDir, 'ollama-stats.json');

    await recordOllamaLatency('qwen2.5-coder:7b', 20_000);
    const second = await recordOllamaLatency('qwen2.5-coder:7b', 40_000);

    expect(second.count).toBe(2);
    expect(second.averageMs).toBe(30_000);
    expect(await getAverageLatencyMs('qwen2.5-coder:7b')).toBe(30_000);

    const stats = await loadOllamaStats();
    expect(stats.version).toBe(1);
    expect(stats.models['qwen2.5-coder:7b']?.lastMs).toBe(40_000);
    expect(ollamaStatsFilePath()).toBe(process.env.CREATE_PROJECT_OLLAMA_STATS_FILE);
  });
});
