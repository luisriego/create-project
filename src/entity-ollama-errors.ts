import type { OllamaConfig } from './entity-ollama-config.js';
import { resolveGenerateTimeoutMs } from './entity-ollama-config.js';

export function isLargeOllamaModel(model: string): boolean {
  return /(?:^|:|\b)(7[0-9]b|3[5-9]b|[4-9][0-9]b|35b|70b|72b)(?:$|:|\b)/i.test(model);
}

export function describeOllamaFetchError(error: unknown, config: OllamaConfig): string {
  const timeoutMs = resolveGenerateTimeoutMs(config.model);

  if (!(error instanceof Error)) {
    return String(error);
  }

  const cause = error.cause as NodeJS.ErrnoException | undefined;
  const code = cause?.code ?? (error as NodeJS.ErrnoException).code;

  if (error.name === 'TimeoutError' || code === 'ABORT_ERR') {
    return [
      `Tiempo de espera agotado (${Math.round(timeoutMs / 1000)}s) con ${config.model}.`,
      'La primera carga de modelos grandes puede tardar mucho.',
      'Prueba un modelo más pequeño (qwen2.5-coder:7b) o aumenta CREATE_PROJECT_OLLAMA_TIMEOUT_MS.',
    ].join(' ');
  }

  if (code === 'ECONNREFUSED') {
    return `No hay conexión con Ollama en ${config.host}. ¿Está en marcha? (ollama serve)`;
  }

  if (code === 'ECONNRESET' || code === 'UND_ERR_SOCKET' || code === 'EPIPE') {
    return [
      `Ollama cerró la conexión durante la generación (${config.model}).`,
      'Suele indicar falta de RAM/VRAM (OOM) o que Ollama se reinició.',
      `Prueba en otra terminal: ollama run ${config.model}`,
      'Si falla ahí también, usa un modelo más pequeño.',
    ].join(' ');
  }

  if (error.message === 'fetch failed') {
    return [
      `No se pudo completar la petición a Ollama (${config.model}).`,
      code ? `Código: ${code}.` : '',
      isLargeOllamaModel(config.model)
        ? 'Modelos ~35B suelen fallar si no hay VRAM suficiente; prueba qwen2.5-coder:7b.'
        : 'Comprueba que Ollama sigue activo: curl http://localhost:11434/api/tags',
    ]
      .filter(Boolean)
      .join(' ');
  }

  return code ? `${error.message} (${code})` : error.message;
}

export function isRetriableOllamaError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const cause = error.cause as NodeJS.ErrnoException | undefined;
  const code = cause?.code ?? (error as NodeJS.ErrnoException).code;

  return (
    error.name === 'TimeoutError' ||
    code === 'ECONNRESET' ||
    code === 'UND_ERR_SOCKET' ||
    code === 'EPIPE' ||
    error.message === 'fetch failed'
  );
}
