import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  formatLatency,
  getAverageLatencyMs,
  loadLlamaStats,
  llamaStatsFilePath,
  recordLlamaLatency,
} from './entity-llama-stats.js';

describe('formatLatency', () => {
  it('formatea milisegundos y segundos', () => {
    expect(formatLatency(450)).toBe('450ms');
    expect(formatLatency(28000)).toBe('28.0s');
    expect(formatLatency(90_000)).toBe('1m 30s');
  });
});

describe('llama stats persistence', () => {
  const previousStatsFile = process.env.CREATE_PROJECT_LLAMA_STATS_FILE;
  let tempDir = '';

  afterEach(async () => {
    if (previousStatsFile) {
      process.env.CREATE_PROJECT_LLAMA_STATS_FILE = previousStatsFile;
    } else {
      delete process.env.CREATE_PROJECT_LLAMA_STATS_FILE;
    }

    if (tempDir) {
      await fs.remove(tempDir);
      tempDir = '';
    }
  });

  it('calcula media acumulada por modelo', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'create-symfony-api-stats-'));
    process.env.CREATE_PROJECT_LLAMA_STATS_FILE = path.join(tempDir, 'llama-stats.json');

    await recordLlamaLatency('qwen2.5-coder-7b-instruct', 20_000);
    const second = await recordLlamaLatency('qwen2.5-coder-7b-instruct', 40_000);

    expect(second.count).toBe(2);
    expect(second.averageMs).toBe(30_000);
    expect(await getAverageLatencyMs('qwen2.5-coder-7b-instruct')).toBe(30_000);

    const stats = await loadLlamaStats();
    expect(stats.version).toBe(1);
    expect(stats.models['qwen2.5-coder-7b-instruct']?.lastMs).toBe(40_000);
    expect(llamaStatsFilePath()).toBe(process.env.CREATE_PROJECT_LLAMA_STATS_FILE);
  });
});