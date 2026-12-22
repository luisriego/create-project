import { select } from '@inquirer/prompts';
import { listOllamaModels, checkOllamaStatus } from './entity-ollama-client.js';
import {
  DEFAULT_OLLAMA_MODEL,
  resolveOllamaConfig,
  type EntityPromptOptions,
  type OllamaConfig,
} from './entity-ollama-config.js';
import { formatLatency, loadOllamaStats } from './entity-ollama-stats.js';

export async function formatModelChoiceLabel(model: string): Promise<string> {
  const stats = await loadOllamaStats();
  const entry = stats.models[model];

  if (!entry || entry.count <= 0) {
    return `${model} — sin datos aún`;
  }

  const averageMs = Math.round(entry.totalMs / entry.count);
  return `${model} — media ~${formatLatency(averageMs)}`;
}

export async function sortModelsByHistoricalLatency(models: string[]): Promise<string[]> {
  const stats = await loadOllamaStats();

  return [...models].sort((left, right) => {
    const leftEntry = stats.models[left];
    const rightEntry = stats.models[right];
    const leftAvg =
      leftEntry && leftEntry.count > 0 ? leftEntry.totalMs / leftEntry.count : Number.POSITIVE_INFINITY;
    const rightAvg =
      rightEntry && rightEntry.count > 0 ? rightEntry.totalMs / rightEntry.count : Number.POSITIVE_INFINITY;

    if (leftAvg !== rightAvg) {
      return leftAvg - rightAvg;
    }

    return left.localeCompare(right);
  });
}

function modelIsInstalled(models: string[], requested: string): boolean {
  return models.some(
    (installed) =>
      installed === requested ||
      installed.startsWith(`${requested}:`) ||
      requested.startsWith(`${installed}:`),
  );
}

export async function resolveOllamaModelForSuggestions(
  options: EntityPromptOptions = {},
): Promise<OllamaConfig | null> {
  if (options.useOllamaSuggestions === false) {
    return null;
  }

  const config = resolveOllamaConfig(options);

  if (options.ollamaModel) {
    const status = await checkOllamaStatus(config);
    if (!status.ok) {
      console.log(`\n⚠️  ${status.reason}`);
      console.log('   Continuando con entrada manual.\n');
      return null;
    }

    if (options.useOllamaSuggestions === true) {
      return { host: config.host, model: options.ollamaModel };
    }

    const useFixedModel = await select({
      message: '¿Sugerir propiedades con Ollama?',
      choices: [
        { value: '__none__' as const, name: 'No, entrada manual' },
        {
          value: options.ollamaModel,
          name: await formatModelChoiceLabel(options.ollamaModel),
        },
      ],
      default: options.ollamaModel,
    });

    return useFixedModel === '__none__' ? null : { host: config.host, model: useFixedModel };
  }

  let models: string[];
  try {
    models = await sortModelsByHistoricalLatency(await listOllamaModels(config));
  } catch {
    console.log(
      `\n⚠️  No se pudo conectar con Ollama en ${config.host}. ¿Está en marcha? (ollama serve)`,
    );
    console.log('   Continuando con entrada manual.\n');
    return null;
  }

  if (models.length === 0) {
    console.log('\n⚠️  Ollama no tiene modelos instalados. Ejecuta: ollama pull qwen2.5-coder:7b\n');
    return null;
  }

  const defaultModel = models.find((model) => modelIsInstalled([model], config.model)) ?? models[0]!;
  const modelChoices = await Promise.all(
    models.map(async (model) => ({
      value: model,
      name: await formatModelChoiceLabel(model),
    })),
  );

  const selected = await select({
    message: '¿Sugerir propiedades con Ollama? (modelos instalados, ordenados por velocidad histórica)',
    choices: [{ value: '__none__' as const, name: 'No, entrada manual' }, ...modelChoices],
    default: modelIsInstalled(models, DEFAULT_OLLAMA_MODEL) ? DEFAULT_OLLAMA_MODEL : defaultModel,
  });

  if (selected === '__none__') {
    return null;
  }

  return { host: config.host, model: selected };
}
