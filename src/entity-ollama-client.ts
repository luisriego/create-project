import { buildSuggestionPrompt, parseSuggestionResponse, type FieldSuggestion } from './entity-suggestions.js';
import type { OllamaConfig } from './entity-ollama-config.js';
import { resolveGenerateTimeoutMs } from './entity-ollama-config.js';
import { describeOllamaFetchError, isLargeOllamaModel, isRetriableOllamaError } from './entity-ollama-errors.js';

export interface OllamaAvailability {
  ok: true;
  model: string;
}

export interface OllamaUnavailable {
  ok: false;
  reason: string;
}

export type OllamaStatus = OllamaAvailability | OllamaUnavailable;

interface TagsResponse {
  models?: { name: string }[];
}

interface GenerateResponse {
  response?: string;
}

function normalizeBaseUrl(host: string): string {
  return host.replace(/\/+$/, '');
}

function modelMatches(available: string, requested: string): boolean {
  if (available === requested) {
    return true;
  }
  return available.startsWith(`${requested}:`) || requested.startsWith(`${available}:`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function listOllamaModels(config: Pick<OllamaConfig, 'host'>): Promise<string[]> {
  const baseUrl = normalizeBaseUrl(config.host);
  const response = await fetch(`${baseUrl}/api/tags`, {
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    throw new Error(`Ollama respondió con HTTP ${response.status}.`);
  }

  const data = (await response.json()) as TagsResponse;
  return (data.models ?? []).map((item) => item.name).sort((left, right) => left.localeCompare(right));
}

export async function checkOllamaStatus(config: OllamaConfig): Promise<OllamaStatus> {
  const baseUrl = normalizeBaseUrl(config.host);

  try {
    const models = await listOllamaModels(config);
    const found = models.some((item) => modelMatches(item, config.model));

    if (!found) {
      const available = models.join(', ') || '(ninguno)';
      return {
        ok: false,
        reason: `Modelo "${config.model}" no encontrado. Disponibles: ${available}. Ejecuta: ollama pull ${config.model}`,
      };
    }

    return { ok: true, model: config.model };
  } catch {
    return {
      ok: false,
      reason: `No se pudo conectar con Ollama en ${baseUrl}. ¿Está en marcha? (ollama serve)`,
    };
  }
}

export interface FetchSuggestionsResult {
  suggestions: FieldSuggestion[];
  durationMs: number;
}

async function requestFieldSuggestions(
  entityName: string,
  config: OllamaConfig,
  existingEntityNames: string[],
): Promise<FetchSuggestionsResult> {
  const started = performance.now();
  const baseUrl = normalizeBaseUrl(config.host);
  const prompt = buildSuggestionPrompt(entityName, existingEntityNames);
  const timeoutMs = resolveGenerateTimeoutMs(config.model);

  const response = await fetch(`${baseUrl}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model: config.model,
      prompt,
      stream: false,
      format: 'json',
      keep_alive: '10m',
      options: {
        num_predict: 1024,
        temperature: 0.2,
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    const detail = body ? `: ${body.slice(0, 200)}` : '';
    throw new Error(`Ollama generate falló con HTTP ${response.status}${detail}`);
  }

  const data = (await response.json()) as GenerateResponse;
  const text = data.response?.trim() ?? '';
  const durationMs = Math.round(performance.now() - started);

  if (!text) {
    return { suggestions: [], durationMs };
  }

  return {
    suggestions: parseSuggestionResponse(text, entityName),
    durationMs,
  };
}

export function getLargeModelLoadingHint(model: string): string | null {
  if (!isLargeOllamaModel(model)) {
    return null;
  }

  const timeoutMs = resolveGenerateTimeoutMs(model);
  return `   Modelo grande: la primera carga puede tardar varios minutos (timeout ${Math.round(timeoutMs / 1000)}s).\n`;
}

export async function fetchFieldSuggestions(
  entityName: string,
  config: OllamaConfig,
  existingEntityNames: string[] = [],
): Promise<FetchSuggestionsResult> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      return await requestFieldSuggestions(entityName, config, existingEntityNames);
    } catch (error) {
      lastError = error;
      if (attempt === 1 && isRetriableOllamaError(error)) {
        await sleep(2000);
        continue;
      }
      break;
    }
  }

  throw new Error(describeOllamaFetchError(lastError, config));
}
