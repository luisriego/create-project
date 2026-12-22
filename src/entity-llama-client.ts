import { buildSuggestionPrompt, parseSuggestionResponse, type FieldSuggestion } from './entity-suggestions.js';
import type { LlamaConfig } from './entity-llama-config.js';
import { resolveGenerateTimeoutMs } from './entity-llama-config.js';
import { describeLlamaFetchError, isLargeLlamaModel, isRetriableLlamaError } from './entity-llama-errors.js';

export interface LlamaAvailability {
  ok: true;
  model: string;
}

export interface LlamaUnavailable {
  ok: false;
  reason: string;
}

export type LlamaStatus = LlamaAvailability | LlamaUnavailable;

interface ModelsResponse {
  data?: { id: string }[];
}

interface ChatCompletionResponse {
  choices?: { message?: { content?: string } }[];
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

export async function listLlamaModels(config: Pick<LlamaConfig, 'host'>): Promise<string[]> {
  const baseUrl = normalizeBaseUrl(config.host);
  const response = await fetch(`${baseUrl}/v1/models`, {
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    throw new Error(`El servidor llama respondió con HTTP ${response.status}.`);
  }

  const data = (await response.json()) as ModelsResponse;
  return (data.data ?? []).map((item) => item.id).sort((left, right) => left.localeCompare(right));
}

export async function checkLlamaStatus(config: LlamaConfig): Promise<LlamaStatus> {
  const baseUrl = normalizeBaseUrl(config.host);

  try {
    const models = await listLlamaModels(config);

    if (!config.model) {
      if (models.length === 0) {
        return { ok: false, reason: 'El servidor llama no tiene ningún modelo cargado.' };
      }
      return { ok: true, model: models[0]! };
    }

    const found = models.some((item) => modelMatches(item, config.model));

    if (!found) {
      const available = models.join(', ') || '(ninguno)';
      return {
        ok: false,
        reason: `Modelo "${config.model}" no encontrado. Disponibles: ${available}.`,
      };
    }

    return { ok: true, model: config.model };
  } catch {
    return {
      ok: false,
      reason: `No se pudo conectar con el servidor llama en ${baseUrl}. ¿Está en marcha?`,
    };
  }
}

export interface FetchSuggestionsResult {
  suggestions: FieldSuggestion[];
  durationMs: number;
}

async function requestFieldSuggestions(
  entityName: string,
  config: LlamaConfig,
  existingEntityNames: string[],
): Promise<FetchSuggestionsResult> {
  const started = performance.now();
  const baseUrl = normalizeBaseUrl(config.host);
  const prompt = buildSuggestionPrompt(entityName, existingEntityNames);
  const timeoutMs = resolveGenerateTimeoutMs(config.model);

  const response = await fetch(`${baseUrl}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model: config.model,
      messages: [{ role: 'user', content: prompt }],
      stream: false,
      temperature: 0.2,
      max_tokens: 1024,
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    const detail = body ? `: ${body.slice(0, 200)}` : '';
    throw new Error(`El servidor llama falló con HTTP ${response.status}${detail}`);
  }

  const data = (await response.json()) as ChatCompletionResponse;
  const text = data.choices?.[0]?.message?.content?.trim() ?? '';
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
  if (!isLargeLlamaModel(model)) {
    return null;
  }

  const timeoutMs = resolveGenerateTimeoutMs(model);
  return `   Modelo grande: la primera carga puede tardar varios minutos (timeout ${Math.round(timeoutMs / 1000)}s).\n`;
}

export async function fetchFieldSuggestions(
  entityName: string,
  config: LlamaConfig,
  existingEntityNames: string[] = [],
): Promise<FetchSuggestionsResult> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      return await requestFieldSuggestions(entityName, config, existingEntityNames);
    } catch (error) {
      lastError = error;
      if (attempt === 1 && isRetriableLlamaError(error)) {
        await sleep(2000);
        continue;
      }
      break;
    }
  }

  throw new Error(describeLlamaFetchError(lastError, config));
}