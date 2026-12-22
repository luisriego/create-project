import { toCamelCase, toPascalCase } from './naming.js';
import type { FieldSuggestion } from './entity-suggestions.js';
import type { ExistingEntity } from './project-detector.js';

export interface RelationHint {
  relatedEntity: string;
  relatedContext: string;
  propertyName: string;
  reason: string;
}

function defaultRelationProperty(relatedEntity: string): string {
  return `${toCamelCase(relatedEntity)}Id`;
}

export function fieldReferencesEntity(fieldName: string, relatedEntity: string): boolean {
  const entityCamel = toCamelCase(relatedEntity);
  const normalizedField = toCamelCase(fieldName);

  if (normalizedField === entityCamel) {
    return true;
  }

  if (normalizedField === `${entityCamel}Id` || normalizedField === `${entityCamel}Slug`) {
    return true;
  }

  const fieldLower = normalizedField.toLowerCase();
  const entityLower = entityCamel.toLowerCase();

  return fieldLower.includes(entityLower) && fieldLower !== entityLower;
}

export function filterSelfReferencingSuggestions(
  suggestions: FieldSuggestion[],
  entityName: string,
): { suggestions: FieldSuggestion[]; skipped: string[] } {
  const skipped: string[] = [];
  const filtered = suggestions.filter((suggestion) => {
    if (fieldReferencesEntity(suggestion.name, entityName)) {
      skipped.push(suggestion.name);
      return false;
    }
    return true;
  });

  return { suggestions: filtered, skipped };
}

export function findMatchingExistingEntity(
  propertyName: string,
  entityName: string,
  existing: ExistingEntity[],
): ExistingEntity | undefined {
  const others = existing.filter((item) => item.entityName !== entityName);

  return others.find((item) => {
    if (item.entityName === toPascalCase(propertyName)) {
      return true;
    }
    if (toCamelCase(item.entityName) === toCamelCase(propertyName)) {
      return true;
    }
    return fieldReferencesEntity(propertyName, item.entityName);
  });
}

export function relationFromExistingEntity(related: ExistingEntity): RelationHint {
  return {
    relatedEntity: related.entityName,
    relatedContext: related.contextName,
    propertyName: defaultRelationProperty(related.entityName),
    reason: `relación manual con ${related.entityName}`,
  };
}

export function filterSuggestionsForExistingEntities(
  suggestions: FieldSuggestion[],
  entityName: string,
  existingEntityNames: string[],
): { suggestions: FieldSuggestion[]; relationHints: RelationHint[] } {
  const others = existingEntityNames.filter((name) => name !== entityName);
  const relationHints: RelationHint[] = [];
  const filtered: FieldSuggestion[] = [];

  for (const suggestion of suggestions) {
    const matchedEntity = others.find((existing) => fieldReferencesEntity(suggestion.name, existing));

    if (matchedEntity) {
      if (!relationHints.some((hint) => hint.relatedEntity === matchedEntity)) {
        relationHints.push({
          relatedEntity: matchedEntity,
          relatedContext: matchedEntity,
          propertyName: defaultRelationProperty(matchedEntity),
          reason: `${suggestion.name} (${suggestion.type})`,
        });
      }
      continue;
    }

    filtered.push(suggestion);
  }

  return { suggestions: filtered, relationHints };
}

export function buildExistingEntitiesPromptSection(existingEntityNames: string[], entityName: string): string {
  const entityCamel = toCamelCase(entityName);
  const selfReferenceRule = `- Do NOT suggest ${entityCamel}Id, ${entityCamel}Slug, or similar on the ${entityName} aggregate itself.`;
  const others = existingEntityNames.filter((name) => name !== entityName);

  if (others.length === 0) {
    return [
      'Existing aggregates in this project: none yet.',
      selfReferenceRule,
      `- For ${entityName}, suggest only properties owned by this aggregate (e.g. Category → name, slug, description; Product → sku, unitPriceCents).`,
    ].join('\n');
  }

  return [
    `Existing aggregates in this project: ${others.join(', ')}.`,
    selfReferenceRule,
    '- Do NOT suggest scalar fields that reference other existing aggregates (no categoryId, categorySlug, userId, etc.).',
    '- Relations to existing aggregates are configured in a separate step after properties.',
    '- Focus on properties owned by this aggregate only.',
  ].join('\n');
}
