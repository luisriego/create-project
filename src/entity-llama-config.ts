export const DEFAULT_LLAMA_HOST = 'http://localhost:11434';
/** Empty model means "use the first model served by the llama server". */
export const DEFAULT_LLAMA_MODEL = '';
export const DEFAULT_LLAMA_GENERATE_TIMEOUT_MS = 120_000;
export const LARGE_LLAMA_GENERATE_TIMEOUT_MS = 600_000;

export interface LlamaConfig {
  host: string;
  model: string;
}

export interface EntityPromptOptions {
  llamaHost?: string;
  llamaModel?: string;
  /** Si es false, no pregunta ni usa el servidor llama. Si es true, intenta sugerencias. */
  useLlamaSuggestions?: boolean;
}

export function resolveLlamaConfig(options: EntityPromptOptions = {}): LlamaConfig {
  return {
    host: options.llamaHost ?? process.env.CREATE_PROJECT_LLAMA_HOST ?? DEFAULT_LLAMA_HOST,
    model: options.llamaModel ?? process.env.CREATE_PROJECT_LLAMA_MODEL ?? DEFAULT_LLAMA_MODEL,
  };
}

export function resolveGenerateTimeoutMs(model: string): number {
  const fromEnv = Number.parseInt(process.env.CREATE_PROJECT_LLAMA_TIMEOUT_MS ?? '', 10);
  if (Number.isInteger(fromEnv) && fromEnv > 0) {
    return fromEnv;
  }

  if (/(?:^|:|\b)(7[0-9]b|3[0-9]b|[4-9][0-9]b|35b|70b|72b)(?:$|:|\b)/i.test(model)) {
    return LARGE_LLAMA_GENERATE_TIMEOUT_MS;
  }

  return DEFAULT_LLAMA_GENERATE_TIMEOUT_MS;
}