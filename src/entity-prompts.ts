import { confirm, input, select } from '@inquirer/prompts';
import { fetchFieldSuggestions, getLargeModelLoadingHint } from './entity-llama-client.js';
import { type EntityPromptOptions } from './entity-llama-config.js';
import { resolveLlamaModelForSuggestions } from './entity-llama-model.js';
import {
  formatLatency,
  getAverageLatencyMs,
  llamaStatsFilePath,
  recordLlamaLatency,
} from './entity-llama-stats.js';
import { formatFieldSummary, printFieldsSummary } from './entity-field-summary.js';
import { type FieldSuggestion, suggestionToField } from './entity-suggestions.js';
import {
  filterSuggestionsForExistingEntities,
  filterSelfReferencingSuggestions,
  findMatchingExistingEntity,
  relationFromExistingEntity,
  type RelationHint,
} from './entity-suggestion-context.js';
import { resolveEntityName } from './entity-name.js';
import { buildFieldsFromSuggestions } from './entity-suggestion-fields.js';
import {
  buildRelationTypeChoices,
  formatRelationSelectMessage,
} from './entity-relation-choices.js';
import {
  formatManyToOneAdded,
  formatManyToOneConfirm,
  formatManyToOneExplanation,
  formatManyToOneHint,
  formatManyToOneRecommended,
} from './entity-relation-labels.js';
import { normalizePropertyName, toCamelCase } from './naming.js';
import {
  assertContextAvailable,
  detectProjectRoot,
  discoverExistingEntities,
  type ExistingEntity,
} from './project-detector.js';
import type { EntityConfig, EntityField, EntityFieldType, EntityRelation } from './types.js';

const FIELD_TYPES: { value: EntityFieldType; name: string }[] = [
  { value: 'string', name: 'string — Texto' },
  { value: 'int', name: 'int — Entero' },
  { value: 'float', name: 'float — Decimal' },
  { value: 'bool', name: 'bool — Verdadero/falso' },
  { value: 'datetime', name: 'datetime — Fecha y hora' },
];

function phpPropertyName(raw: string): string {
  const camel = normalizePropertyName(raw);
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(camel)) {
    throw new Error(`Nombre de propiedad inválido: "${raw}"`);
  }
  return camel;
}

function defaultRelationProperty(relatedEntity: string, type: EntityRelation['type']): string {
  const base = toCamelCase(relatedEntity);
  if (type === 'one-to-many') {
    return `${base}Ids`;
  }
  return `${base}Id`;
}

interface LoadSuggestionsResult {
  suggestions: FieldSuggestion[];
  relationHints: RelationHint[];
}

async function loadFieldSuggestions(
  entityName: string,
  existing: ExistingEntity[],
  options: EntityPromptOptions,
): Promise<LoadSuggestionsResult> {
  const empty: LoadSuggestionsResult = { suggestions: [], relationHints: [] };

  if (options.useLlamaSuggestions === false) {
    return empty;
  }

  const llama = await resolveLlamaModelForSuggestions(options);
  if (!llama) {
    return empty;
  }

  const existingNames = existing.map((item) => item.entityName);
  const otherEntities = existingNames.filter((name) => name !== entityName);

  if (otherEntities.length > 0) {
    console.log(`\n   Contexto del proyecto: ${otherEntities.join(', ')}`);
  }

  const averageMs = await getAverageLatencyMs(llama.model);
  const averageHint =
    averageMs !== null ? ` (media histórica ~${formatLatency(averageMs)})` : '';
  process.stdout.write(`\n🤖 Analizando ${entityName} con ${llama.model}${averageHint}...\n`);
  const loadingHint = getLargeModelLoadingHint(llama.model);
  if (loadingHint) {
    process.stdout.write(loadingHint);
  }

  try {
    const { suggestions: rawSuggestions, durationMs } = await fetchFieldSuggestions(
      entityName,
      llama,
      existingNames,
    );
    const stats = await recordLlamaLatency(llama.model, durationMs);

    console.log(
      `   Respondió en ${formatLatency(durationMs)} · media acumulada ~${formatLatency(stats.averageMs)}`,
    );
    console.log(`   Referencia guardada en ${llamaStatsFilePath()}`);

    const { suggestions: withoutSelf, skipped: selfSkipped } = filterSelfReferencingSuggestions(
      rawSuggestions,
      entityName,
    );

    if (selfSkipped.length > 0) {
      console.log(`   Omitidas (no aplican al agregado ${entityName}): ${selfSkipped.join(', ')}`);
    }

    const { suggestions, relationHints } = filterSuggestionsForExistingEntities(
      withoutSelf,
      entityName,
      existingNames,
    );

    if (relationHints.length > 0) {
      console.log('   Omitidas (mejor como relación con entidades existentes):');
      for (const hint of relationHints) {
        console.log(
          `   · ${hint.reason} → ${formatManyToOneRecommended(entityName, hint.relatedEntity, hint.propertyName)}`,
        );
      }
    }

    if (suggestions.length === 0) {
      if (relationHints.length > 0) {
        console.log('   Solo se detectaron referencias a otras entidades. Define relaciones a continuación.\n');
        return { suggestions: [], relationHints };
      }
      console.log('   No se obtuvieron sugerencias válidas. Entrada manual.\n');
      return empty;
    }

    console.log(
      `   Sugeridas: ${suggestions.map((item) => `${item.name} (${item.type})`).join(', ')}\n`,
    );
    return { suggestions, relationHints };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.log(`\n⚠️  Error al consultar el servidor llama: ${message}`);
    console.log('   Continuando con entrada manual.\n');
    return empty;
  }
}

type FieldPromptResult =
  | { action: 'add'; field: EntityField }
  | { action: 'addRelation'; relation: EntityRelation }
  | { action: 'skip' }
  | { action: 'done' };

interface PromptFieldsResult {
  fields: EntityField[];
  relations: EntityRelation[];
}

function fieldAlreadyDefined(fields: EntityField[], name: string): boolean {
  return fields.some((field) => field.name === name);
}

function relationAlreadyDefined(relations: EntityRelation[], relatedEntity: string): boolean {
  return relations.some((relation) => relation.relatedEntity === relatedEntity);
}

async function tryPromptRelationFromName(
  propertyName: string,
  entityName: string,
  existing: ExistingEntity[],
  relations: EntityRelation[],
): Promise<EntityRelation | null> {
  const related = findMatchingExistingEntity(propertyName, entityName, existing);
  if (!related || relationAlreadyDefined(relations, related.entityName)) {
    return null;
  }

  const hint = relationFromExistingEntity(related);
  console.log('');
  for (const line of formatManyToOneExplanation(
    entityName,
    related.entityName,
    hint.propertyName,
    propertyName,
  )) {
    console.log(`   ${line}`);
  }
  console.log('');
  const useRelation = await confirm({
    message: formatManyToOneConfirm(entityName, related.entityName, hint.propertyName),
    default: true,
  });

  if (!useRelation) {
    return null;
  }

  return {
    relatedEntity: related.entityName,
    relatedContext: related.contextName,
    type: 'many-to-one',
    propertyName: hint.propertyName,
  };
}

type SuggestionMode = 'accept-all' | 'review' | 'discard';

async function promptSingleField(
  fields: EntityField[],
  suggestion: FieldSuggestion | undefined,
  options: {
    reviewLabel?: string;
    emptyMeansSkip?: boolean;
    manualMode?: boolean;
    entityName?: string;
    existing?: ExistingEntity[];
    relations?: EntityRelation[];
  },
): Promise<FieldPromptResult> {
  const isFirst = fields.length === 1;
  const suggestedName = suggestion?.name;
  const prefix = options.reviewLabel ? `${options.reviewLabel} ` : '';

  let nameMessage: string;
  if (options.manualMode) {
    nameMessage = isFirst
      ? 'Nombre de la propiedad (Enter vacío para terminar):'
      : 'Nombre de la próxima propiedad (Enter si ya terminaste):';
  } else if (options.emptyMeansSkip && suggestedName) {
    nameMessage = `${prefix}Propiedad "${suggestedName}" (Enter acepta, vacío omite esta sugerencia):`;
  } else if (suggestedName) {
    nameMessage = `${prefix}Nombre (Enter acepta "${suggestedName}", vacío para terminar):`;
  } else {
    nameMessage = isFirst
      ? 'Nombre de la propiedad (Enter vacío para terminar):'
      : 'Nombre de la próxima propiedad (Enter si ya terminaste):';
  }

  const name = await input({
    message: nameMessage,
    default: suggestedName,
    validate: (value) => {
      if (!value.trim()) {
        return true;
      }
      if (value.trim().toLowerCase() === 'id') {
        return 'La propiedad "id" ya existe por defecto.';
      }
      if (fields.some((field) => field.name === normalizePropertyName(value))) {
        return `La propiedad "${normalizePropertyName(value)}" ya está definida.`;
      }
      return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(normalizePropertyName(value))
        ? true
        : 'Usa solo letras, números y _. Ejemplo: email, totalAmount';
    },
  });

  if (!name.trim()) {
    if (options.emptyMeansSkip && suggestedName) {
      return { action: 'skip' };
    }
    return { action: 'done' };
  }

  const propertyName = normalizePropertyName(name);

  if (options.manualMode && options.entityName && options.existing && options.relations) {
    const relation = await tryPromptRelationFromName(
      propertyName,
      options.entityName,
      options.existing,
      options.relations,
    );
    if (relation) {
      return { action: 'addRelation', relation };
    }
  }

  if (fieldAlreadyDefined(fields, propertyName)) {
    console.log(`   "${propertyName}" ya está definida; se omite.\n`);
    return { action: 'skip' };
  }

  const suggestedType = suggestion?.name === propertyName ? suggestion.type : undefined;
  const typeMessage = suggestedType
    ? `Tipo de "${propertyName}" (sugiero ${suggestedType} — p. ej. int para céntimos):`
    : `Tipo de "${propertyName}":`;

  const type = await select({
    message: typeMessage,
    choices: FIELD_TYPES,
    default: suggestedType,
  });

  const nullable = await confirm({
    message: `¿"${propertyName}" puede ser null?`,
    default: suggestion?.name === propertyName ? (suggestion.nullable ?? false) : false,
  });

  let length: number | undefined;
  if (type === 'string') {
    const defaultLength =
      suggestion?.name === propertyName && suggestion.length !== undefined
        ? String(suggestion.length)
        : '255';
    const lengthInput = await input({
      message: `Longitud máxima de "${propertyName}":`,
      default: defaultLength,
      validate: (value) => {
        const parsed = Number.parseInt(value, 10);
        if (!Number.isInteger(parsed) || parsed < 1) {
          return 'Indica un entero positivo (ej. 100, 255).';
        }
        return true;
      },
    });
    length = Number.parseInt(lengthInput, 10);
  }

  return {
    action: 'add',
    field: {
      name: propertyName,
      type,
      nullable,
      ...(length !== undefined ? { length } : {}),
    },
  };
}

async function chooseSuggestionMode(count: number): Promise<SuggestionMode> {
  return select({
    message: `El modelo sugirió ${count} propiedades. ¿Qué hacemos?`,
    choices: [
      { value: 'accept-all' as const, name: 'Usar las sugerencias tal cual' },
      {
        value: 'review' as const,
        name: 'Revisar y ajustar (aceptar, editar u omitir cada campo)',
      },
      { value: 'discard' as const, name: 'Descartar todo e introducir propiedades a mano' },
    ],
    default: 'review',
  });
}

async function confirmFieldsOrRetry(entityName: string, fields: EntityField[]): Promise<EntityField[] | null> {
  printFieldsSummary(fields, entityName);
  const confirmed = await confirm({
    message: '¿Confirmar estas propiedades?',
    default: true,
  });
  return confirmed ? fields : null;
}

async function editSuggestedField(
  fields: EntityField[],
  suggestion: FieldSuggestion,
  reviewLabel: string,
): Promise<EntityField | null> {
  const name = await input({
    message: `${reviewLabel} Nombre:`,
    default: suggestion.name,
    validate: (value) => {
      const propertyName = normalizePropertyName(value.trim() || suggestion.name);
      if (propertyName === 'id') {
        return 'La propiedad "id" ya existe por defecto.';
      }
      if (fields.some((field) => field.name === propertyName)) {
        return `La propiedad "${propertyName}" ya está definida.`;
      }
      return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(propertyName)
        ? true
        : 'Usa solo letras, números y _. Ejemplo: email, totalAmount';
    },
  });

  const propertyName = normalizePropertyName(name.trim() || suggestion.name);

  const type = await select({
    message: `${reviewLabel} Tipo de "${propertyName}":`,
    choices: FIELD_TYPES,
    default: suggestion.type,
  });

  const nullable = await confirm({
    message: `${reviewLabel} ¿"${propertyName}" puede ser null?`,
    default: suggestion.nullable ?? false,
  });

  let length: number | undefined;
  if (type === 'string') {
    const lengthInput = await input({
      message: `${reviewLabel} Longitud máxima de "${propertyName}":`,
      default: String(suggestion.length ?? 255),
      validate: (value) => {
        const parsed = Number.parseInt(value, 10);
        if (!Number.isInteger(parsed) || parsed < 1) {
          return 'Indica un entero positivo (ej. 100, 255).';
        }
        return true;
      },
    });
    length = Number.parseInt(lengthInput, 10);
  }

  return {
    name: propertyName,
    type,
    nullable,
    ...(length !== undefined ? { length } : {}),
  };
}

async function reviewSuggestions(entityName: string, suggestions: FieldSuggestion[]): Promise<EntityField[]> {
  const fields: EntityField[] = [{ name: 'id', type: 'string', nullable: false }];

  for (let index = 0; index < suggestions.length; index += 1) {
    const suggestion = suggestions[index];
    if (!suggestion) {
      continue;
    }
    const preview = suggestionToField(suggestion);
    const reviewLabel = `[${index + 1}/${suggestions.length}]`;

    const action = await select({
      message: `${reviewLabel} ${formatFieldSummary(preview)}`,
      choices: [
        { value: 'accept' as const, name: 'Aceptar' },
        { value: 'edit' as const, name: 'Ajustar nombre, tipo u opciones' },
        { value: 'skip' as const, name: 'Omitir' },
      ],
      default: 'accept',
    });

    if (action === 'skip') {
      continue;
    }

    if (action === 'accept') {
      if (fieldAlreadyDefined(fields, preview.name)) {
        console.log(`   "${preview.name}" ya está definida; se omite duplicado.\n`);
        continue;
      }
      fields.push(preview);
      continue;
    }

    const edited = await editSuggestedField(fields, suggestion, reviewLabel);
    if (edited) {
      if (fieldAlreadyDefined(fields, edited.name)) {
        console.log(`   "${edited.name}" ya está definida; se omite duplicado.\n`);
        continue;
      }
      fields.push(edited);
    }
  }

  const confirmed = await confirmFieldsOrRetry(entityName, fields);
  if (!confirmed) {
    console.log('   Vuelve a revisar las sugerencias.\n');
    return reviewSuggestions(entityName, suggestions);
  }

  return confirmed;
}

async function promptManualFields(
  entityName: string,
  existing: ExistingEntity[],
): Promise<PromptFieldsResult> {
  const fields: EntityField[] = [{ name: 'id', type: 'string', nullable: false }];
  const relations: EntityRelation[] = [];

  console.log(
    `   Escribe el nombre de otra entidad (p. ej. category) para ${formatManyToOneHint(entityName, 'Category')}.\n`,
  );

  while (true) {
    const result = await promptSingleField(fields, undefined, {
      manualMode: true,
      entityName,
      existing,
      relations,
    });
    if (result.action === 'add') {
      fields.push(result.field);
    } else if (result.action === 'addRelation') {
      relations.push(result.relation);
      console.log(`   ${formatManyToOneAdded(entityName, result.relation.relatedEntity, result.relation.propertyName)}\n`);
    } else {
      break;
    }
  }

  return { fields, relations };
}

async function continueAddingFields(
  fields: EntityField[],
  entityName: string,
  existing: ExistingEntity[],
  relations: EntityRelation[],
): Promise<PromptFieldsResult> {
  console.log(
    `   Puedes añadir más propiedades; escribe category u otra entidad para ${formatManyToOneHint(entityName, 'Category')}; Enter vacío para continuar.\n`,
  );

  while (true) {
    const result = await promptSingleField(fields, undefined, {
      manualMode: true,
      entityName,
      existing,
      relations,
    });
    if (result.action === 'add') {
      fields.push(result.field);
    } else if (result.action === 'addRelation') {
      relations.push(result.relation);
      console.log(`   ${formatManyToOneAdded(entityName, result.relation.relatedEntity, result.relation.propertyName)}\n`);
    } else {
      break;
    }
  }

  return { fields, relations };
}

async function promptFields(
  entityName: string,
  suggestions: FieldSuggestion[],
  existing: ExistingEntity[],
): Promise<PromptFieldsResult> {
  console.log(`\nPropiedades de ${entityName} (además de "id", que ya está incluido).`);

  if (suggestions.length === 0) {
    return promptManualFields(entityName, existing);
  }

  const mode = await chooseSuggestionMode(suggestions.length);
  let fields: EntityField[];
  const relations: EntityRelation[] = [];

  switch (mode) {
    case 'accept-all':
      fields = buildFieldsFromSuggestions(suggestions);
      printFieldsSummary(fields, entityName);
      break;
    case 'discard':
      console.log('   Descartando sugerencias del servidor llama. Entrada manual.\n');
      return promptManualFields(entityName, existing);
    case 'review':
      fields = await reviewSuggestions(entityName, suggestions);
      break;
  }

  return continueAddingFields(fields, entityName, existing, relations);
}

async function promptRelations(
  entityName: string,
  existing: ExistingEntity[],
  relationHints: RelationHint[] = [],
  initialRelations: EntityRelation[] = [],
): Promise<EntityRelation[]> {
  if (existing.length === 0) {
    if (initialRelations.length > 0) {
      console.log('\n⚠️  Hay relaciones definidas pero no hay otras entidades registradas aún.');
    } else {
      console.log('\nNo hay otras entidades en el proyecto. Se omiten relaciones.');
    }
    return initialRelations;
  }

  const relations: EntityRelation[] = [...initialRelations];

  const applicableHints = relationHints.filter(
    (hint) =>
      existing.some((item) => item.entityName === hint.relatedEntity) &&
      !relationAlreadyDefined(relations, hint.relatedEntity),
  );

  if (initialRelations.length > 0) {
    console.log('\n📎 Relaciones ya definidas:');
    for (const relation of initialRelations) {
      console.log(
        `   · ${formatManyToOneRecommended(entityName, relation.relatedEntity, relation.propertyName)}`,
      );
    }
  }

  if (applicableHints.length > 0) {
    console.log('\n💡 Relaciones recomendadas según el proyecto:');
    for (const hint of applicableHints) {
      console.log(
        `   · ${formatManyToOneRecommended(entityName, hint.relatedEntity, hint.propertyName)}`,
      );
    }

    const addRecommended = await confirm({
      message: `¿Añadir relación? ${applicableHints
        .map((hint) => formatManyToOneRecommended(entityName, hint.relatedEntity, hint.propertyName))
        .join(' · ')}`,
      default: true,
    });

    if (addRecommended) {
      for (const hint of applicableHints) {
        relations.push({
          relatedEntity: hint.relatedEntity,
          relatedContext: hint.relatedContext,
          type: 'many-to-one',
          propertyName: hint.propertyName,
        });
      }

      const addMore = await confirm({
        message: '¿Añadir otra relación?',
        default: false,
      });

      if (!addMore) {
        return relations;
      }
    }
  } else if (relations.length > 0) {
    const addMore = await confirm({
      message: '¿Añadir otra relación?',
      default: false,
    });

    if (!addMore) {
      return relations;
    }
  }

  const wantsRelations = await confirm({
    message: '¿Definir relaciones con entidades existentes?',
    default: applicableHints.length > 0 && relations.length === initialRelations.length,
  });

  if (!wantsRelations) {
    return relations;
  }

  let addMore = true;

  while (addMore) {
    const relatedEntity = await select({
      message: 'Entidad relacionada:',
      choices: existing.map((item) => ({
        value: item.entityName,
        name: `${item.entityName} (contexto ${item.contextName})`,
      })),
    });

    const related = existing.find((item) => item.entityName === relatedEntity);
    if (!related) {
      break;
    }

    if (relations.some((relation) => relation.relatedEntity === related.entityName)) {
      console.log(`   Ya existe relación con ${related.entityName}.\n`);
    } else {
      const type = await select({
        message: formatRelationSelectMessage(entityName, related.entityName),
        choices: buildRelationTypeChoices(entityName, related.entityName),
      });

      const defaultProperty = defaultRelationProperty(related.entityName, type);
      const propertyName = phpPropertyName(
        await input({
          message: 'Nombre de la propiedad en la nueva entidad:',
          default: defaultProperty,
        }),
      );

      relations.push({
        relatedEntity: related.entityName,
        relatedContext: related.contextName,
        type,
        propertyName,
      });
    }

    addMore = await confirm({
      message: '¿Añadir otra relación?',
      default: false,
    });
  }

  return relations;
}

export async function promptEntityConfig(
  rawEntityName: string,
  cwd = process.cwd(),
  options: EntityPromptOptions = {},
): Promise<EntityConfig> {
  const projectRoot = await detectProjectRoot(cwd);
  const existing = await discoverExistingEntities(projectRoot);
  const entityName = await resolveEntityName(
    rawEntityName,
    existing.map((item) => item.entityName),
  );

  await assertContextAvailable(projectRoot, entityName);

  const { suggestions, relationHints } = await loadFieldSuggestions(entityName, existing, options);
  const otherExisting = existing.filter((item) => item.entityName !== entityName);
  const { fields, relations: relationsFromFields } = await promptFields(
    entityName,
    suggestions,
    otherExisting,
  );
  const relations = await promptRelations(
    entityName,
    otherExisting,
    relationHints,
    relationsFromFields,
  );

  return {
    projectRoot,
    entityName,
    contextName: entityName,
    fields,
    relations,
  };
}
