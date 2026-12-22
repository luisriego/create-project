import { select } from '@inquirer/prompts';
import { listLlamaModels, checkLlamaStatus } from './entity-llama-client.js';
import {
  DEFAULT_LLAMA_MODEL,
  resolveLlamaConfig,
  type EntityPromptOptions,
  type LlamaConfig,
} from './entity-llama-config.js';
import { formatLatency, loadLlamaStats } from './entity-llama-stats.js';

export async function formatModelChoiceLabel(model: string): Promise<string> {
  const stats = await loadLlamaStats();
  const entry = stats.models[model];

  if (!entry || entry.count <= 0) {
    return `${model} — sin datos aún`;
  }

  const averageMs = Math.round(entry.totalMs / entry.count);
  return `${model} — media ~${formatLatency(averageMs)}`;
}

export async function sortModelsByHistoricalLatency(models: string[]): Promise<string[]> {
  const stats = await loadLlamaStats();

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
  if (!requested) {
    return false;
  }

  return models.some(
    (installed) =>
      installed === requested ||
      installed.startsWith(`${requested}:`) ||
      requested.startsWith(`${installed}:`),
  );
}

export async function resolveLlamaModelForSuggestions(
  options: EntityPromptOptions = {},
): Promise<LlamaConfig | null> {
  if (options.useLlamaSuggestions === false) {
    return null;
  }

  const config = resolveLlamaConfig(options);

  if (options.llamaModel) {
    const status = await checkLlamaStatus(config);
    if (!status.ok) {
      console.log(`\n⚠️  ${status.reason}`);
      console.log('   Continuando con entrada manual.\n');
      return null;
    }

    if (options.useLlamaSuggestions === true) {
      return { host: config.host, model: options.llamaModel };
    }

    const useFixedModel = await select({
      message: '¿Sugerir propiedades con el servidor llama?',
      choices: [
        { value: '__none__' as const, name: 'No, entrada manual' },
        {
          value: options.llamaModel,
          name: await formatModelChoiceLabel(options.llamaModel),
        },
      ],
      default: options.llamaModel,
    });

    return useFixedModel === '__none__' ? null : { host: config.host, model: useFixedModel };
  }

  let models: string[];
  try {
    models = await sortModelsByHistoricalLatency(await listLlamaModels(config));
  } catch {
    console.log(
      `\n⚠️  No se pudo conectar con el servidor llama en ${config.host}. ¿Está en marcha?`,
    );
    console.log('   Continuando con entrada manual.\n');
    return null;
  }

  if (models.length === 0) {
    console.log('\n⚠️  El servidor llama no tiene modelos cargados. Carga un modelo y reintenta.\n');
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
    message: '¿Sugerir propiedades con el servidor llama? (modelos cargados, ordenados por velocidad histórica)',
    choices: [{ value: '__none__' as const, name: 'No, entrada manual' }, ...modelChoices],
    default: modelIsInstalled(models, DEFAULT_LLAMA_MODEL) ? DEFAULT_LLAMA_MODEL : defaultModel,
  });

  if (selected === '__none__') {
    return null;
  }

  return { host: config.host, model: selected };
}