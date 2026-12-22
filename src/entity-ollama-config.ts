export const DEFAULT_OLLAMA_HOST = 'http://localhost:11434';
export const DEFAULT_OLLAMA_MODEL = 'qwen2.5-coder:7b';
export const DEFAULT_OLLAMA_GENERATE_TIMEOUT_MS = 120_000;
export const LARGE_OLLAMA_GENERATE_TIMEOUT_MS = 600_000;

export interface OllamaConfig {
  host: string;
  model: string;
}

export interface EntityPromptOptions {
  ollamaHost?: string;
  ollamaModel?: string;
  /** Si es false, no pregunta ni usa Ollama. Si es true, intenta sugerencias. */
  useOllamaSuggestions?: boolean;
}

export function resolveOllamaConfig(options: EntityPromptOptions = {}): OllamaConfig {
  return {
    host: options.ollamaHost ?? process.env.CREATE_PROJECT_OLLAMA_HOST ?? DEFAULT_OLLAMA_HOST,
    model: options.ollamaModel ?? process.env.CREATE_PROJECT_OLLAMA_MODEL ?? DEFAULT_OLLAMA_MODEL,
  };
}

export function resolveGenerateTimeoutMs(model: string): number {
  const fromEnv = Number.parseInt(process.env.CREATE_PROJECT_OLLAMA_TIMEOUT_MS ?? '', 10);
  if (Number.isInteger(fromEnv) && fromEnv > 0) {
    return fromEnv;
  }

  if (/(?:^|:|\b)(7[0-9]b|3[0-9]b|[4-9][0-9]b|35b|70b|72b)(?:$|:|\b)/i.test(model)) {
    return LARGE_OLLAMA_GENERATE_TIMEOUT_MS;
  }

  return DEFAULT_OLLAMA_GENERATE_TIMEOUT_MS;
}
