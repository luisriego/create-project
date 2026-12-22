import { normalizePropertyName } from './naming.js';
import { buildAuditFieldsPromptSection, isReservedAuditFieldName } from './entity-audit-fields.js';
import {
  buildExistingEntitiesPromptSection,
} from './entity-suggestion-context.js';
import type { EntityField, EntityFieldType } from './types.js';

const ALLOWED_TYPES: EntityFieldType[] = ['string', 'int', 'float', 'bool', 'datetime'];

export interface FieldSuggestion {
  name: string;
  type: EntityFieldType;
  nullable: boolean;
  length?: number;
}

export interface SuggestionResponse {
  fields: FieldSuggestion[];
}

function isFieldType(value: unknown): value is EntityFieldType {
  return typeof value === 'string' && ALLOWED_TYPES.includes(value as EntityFieldType);
}

function normalizeSuggestion(raw: unknown, entityName: string): FieldSuggestion | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const item = raw as Record<string, unknown>;
  const name = normalizePropertyName(String(item.name ?? ''));
  if (!name || name === 'id' || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    return null;
  }

  if (isReservedAuditFieldName(name)) {
    return null;
  }

  if (!isFieldType(item.type)) {
    return null;
  }

  const nullable = Boolean(item.nullable);
  let length: number | undefined;

  if (item.type === 'string') {
    const parsed = Number.parseInt(String(item.length ?? 255), 10);
    length = Number.isInteger(parsed) && parsed > 0 && parsed <= 5000 ? parsed : 255;
  }

  void entityName;

  return {
    name,
    type: item.type,
    nullable,
    ...(length !== undefined ? { length } : {}),
  };
}

export function parseSuggestionResponse(raw: string, entityName: string): FieldSuggestion[] {
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) {
      return [];
    }
    try {
      parsed = JSON.parse(match[0]);
    } catch {
      return [];
    }
  }

  if (!parsed || typeof parsed !== 'object') {
    return [];
  }

  const fields = (parsed as { fields?: unknown }).fields;
  if (!Array.isArray(fields)) {
    return [];
  }

  const seen = new Set<string>();
  const result: FieldSuggestion[] = [];

  for (const item of fields) {
    const suggestion = normalizeSuggestion(item, entityName);
    if (!suggestion || seen.has(suggestion.name)) {
      continue;
    }
    seen.add(suggestion.name);
    result.push(suggestion);
    if (result.length >= 12) {
      break;
    }
  }

  return result;
}

export function suggestionToField(suggestion: FieldSuggestion): EntityField {
  return {
    name: suggestion.name,
    type: suggestion.type,
    nullable: suggestion.nullable,
    ...(suggestion.length !== undefined ? { length: suggestion.length } : {}),
  };
}

export function buildSuggestionPrompt(entityName: string, existingEntityNames: string[] = []): string {
  const existingSection = buildExistingEntitiesPromptSection(existingEntityNames, entityName);
  const auditSection = buildAuditFieldsPromptSection();

  return [
    `Design domain-driven properties for a Symfony hexagonal aggregate named "${entityName}".`,
    'Return JSON only with this shape:',
    '{"fields":[{"name":"camelCase","type":"string|int|float|bool|datetime","nullable":false,"length":100}]}',
    '',
    existingSection,
    '',
    auditSection,
    '',
    'Type rules (follow strictly):',
    '- Money and prices: int in minor units (unitPriceCents, totalAmountCents). Never float for currency.',
    '- Stock, counts, quantities, weight in grams: int (stockQuantity, weightGrams).',
    '- Status flags: bool (isPublished, isArchived). Enum-like values: short string with explicit length.',
    '- References to other aggregates: omit them here if that aggregate already exists in the project (see above).',
    '- If no matching aggregate exists yet, categoryId or categorySlug (string) is acceptable.',
    '- float only for ratios or non-money decimals — not for prices.',
    '- datetime only for domain events (publishedAt, expiresAt) — never createdAt, updatedAt, or isActive.',
    '',
    'Naming:',
    '- camelCase with inner capitals (unitPriceCents, isPublished, publishedAt).',
    '- Do not include id, isActive, createdAt, or updatedAt.',
    '- string fields must include length between 1 and 500.',
    '',
    'Quality:',
    `- Be specific to the "${entityName}" domain — avoid generic CRUD filler.`,
    '- Skip obvious boilerplate (name, description, category) unless they clearly belong to this aggregate.',
    '- Prefer precise names: sku, barcode, manufacturerSku, reorderLevel over vague labels.',
    '- Maximum 12 fields.',
    '',
    'Example for Product when Category is NOT in the project yet:',
    '{"fields":[{"name":"sku","type":"string","nullable":false,"length":32},{"name":"unitPriceCents","type":"int","nullable":false},{"name":"stockQuantity","type":"int","nullable":false},{"name":"categorySlug","type":"string","nullable":false,"length":64},{"name":"weightGrams","type":"int","nullable":true},{"name":"isPublished","type":"bool","nullable":false}]}',
  ].join('\n');
}
