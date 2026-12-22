import type { LlamaConfig } from './entity-llama-config.js';
import { resolveGenerateTimeoutMs } from './entity-llama-config.js';

export function isLargeLlamaModel(model: string): boolean {
  return /(?:^|:|\b)(7[0-9]b|3[5-9]b|[4-9][0-9]b|35b|70b|72b)(?:$|:|\b)/i.test(model);
}

export function describeLlamaFetchError(error: unknown, config: LlamaConfig): string {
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
      'Prueba un modelo más pequeño o aumenta CREATE_PROJECT_LLAMA_TIMEOUT_MS.',
    ].join(' ');
  }

  if (code === 'ECONNREFUSED') {
    return `No hay conexión con el servidor llama en ${config.host}. ¿Está en marcha?`;
  }

  if (code === 'ECONNRESET' || code === 'UND_ERR_SOCKET' || code === 'EPIPE') {
    return [
      `El servidor llama cerró la conexión durante la generación (${config.model}).`,
      'Suele indicar falta de RAM/VRAM (OOM) o que el servidor se reinició.',
      'Si falla también desde el navegador, usa un modelo más pequeño.',
    ].join(' ');
  }

  if (error.message === 'fetch failed') {
    return [
      `No se pudo completar la petición al servidor llama (${config.model}).`,
      code ? `Código: ${code}.` : '',
      isLargeLlamaModel(config.model)
        ? 'Modelos ~35B suelen fallar si no hay VRAM suficiente; prueba un modelo más pequeño.'
        : `Comprueba que el servidor sigue activo: curl ${config.host}/v1/models`,
    ]
      .filter(Boolean)
      .join(' ');
  }

  return code ? `${error.message} (${code})` : error.message;
}

export function isRetriableLlamaError(error: unknown): boolean {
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