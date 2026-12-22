import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

export interface ModelLatencyStats {
  count: number;
  totalMs: number;
  lastMs: number;
  updatedAt: string;
}

export interface OllamaStatsFile {
  version: 1;
  models: Record<string, ModelLatencyStats>;
}

export function ollamaStatsFilePath(): string {
  if (process.env.CREATE_PROJECT_OLLAMA_STATS_FILE) {
    return process.env.CREATE_PROJECT_OLLAMA_STATS_FILE;
  }
  return path.join(os.homedir(), '.config', 'create-symfony-api', 'ollama-stats.json');
}

export function formatLatency(ms: number): string {
  if (ms < 1000) {
    return `${Math.round(ms)}ms`;
  }
  if (ms < 60_000) {
    return `${(ms / 1000).toFixed(1)}s`;
  }

  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

export async function loadOllamaStats(): Promise<OllamaStatsFile> {
  const filePath = ollamaStatsFilePath();

  try {
    const data = await fs.readJson(filePath);
    if (data?.version === 1 && data.models && typeof data.models === 'object') {
      return data as OllamaStatsFile;
    }
  } catch {
    // archivo ausente o inválido
  }

  return { version: 1, models: {} };
}

export async function getAverageLatencyMs(model: string): Promise<number | null> {
  const stats = await loadOllamaStats();
  const entry = stats.models[model];

  if (!entry || entry.count <= 0) {
    return null;
  }

  return Math.round(entry.totalMs / entry.count);
}

export async function recordOllamaLatency(
  model: string,
  durationMs: number,
): Promise<{ averageMs: number; count: number }> {
  const filePath = ollamaStatsFilePath();
  await fs.ensureDir(path.dirname(filePath));

  const stats = await loadOllamaStats();
  const previous = stats.models[model] ?? {
    count: 0,
    totalMs: 0,
    lastMs: 0,
    updatedAt: '',
  };

  const next: ModelLatencyStats = {
    count: previous.count + 1,
    totalMs: previous.totalMs + durationMs,
    lastMs: durationMs,
    updatedAt: new Date().toISOString(),
  };

  stats.models[model] = next;
  await fs.writeJson(filePath, stats, { spaces: 2 });

  return {
    averageMs: Math.round(next.totalMs / next.count),
    count: next.count,
  };
}
