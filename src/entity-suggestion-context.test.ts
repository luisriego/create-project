import { describe, expect, it } from 'vitest';
import {
  buildExistingEntitiesPromptSection,
  fieldReferencesEntity,
  filterSelfReferencingSuggestions,
  filterSuggestionsForExistingEntities,
  findMatchingExistingEntity,
} from './entity-suggestion-context.js';
import { buildSuggestionPrompt } from './entity-suggestions.js';

describe('fieldReferencesEntity', () => {
  it('detecta referencias a otra entidad', () => {
    expect(fieldReferencesEntity('categorySlug', 'Category')).toBe(true);
    expect(fieldReferencesEntity('categoryId', 'Category')).toBe(true);
    expect(fieldReferencesEntity('sku', 'Category')).toBe(false);
  });
});

describe('filterSelfReferencingSuggestions', () => {
  it('elimina categoryId y categorySlug del agregado Category', () => {
    const { suggestions, skipped } = filterSelfReferencingSuggestions(
      [
        { name: 'name', type: 'string', nullable: false, length: 100 },
        { name: 'categoryId', type: 'string', nullable: false, length: 36 },
        { name: 'categorySlug', type: 'string', nullable: false, length: 64 },
      ],
      'Category',
    );

    expect(skipped).toEqual(['categoryId', 'categorySlug']);
    expect(suggestions.map((item) => item.name)).toEqual(['name']);
  });
});

describe('findMatchingExistingEntity', () => {
  it('resuelve category como entidad Category existente', () => {
    const match = findMatchingExistingEntity('category', 'Product', [
      { contextName: 'Category', entityName: 'Category' },
    ]);

    expect(match?.entityName).toBe('Category');
  });
});

describe('filterSuggestionsForExistingEntities', () => {
  it('elimina campos que deben ser relación cuando Category existe', () => {
    const { suggestions, relationHints } = filterSuggestionsForExistingEntities(
      [
        { name: 'sku', type: 'string', nullable: false, length: 32 },
        { name: 'categorySlug', type: 'string', nullable: false, length: 64 },
        { name: 'unitPriceCents', type: 'int', nullable: false },
      ],
      'Product',
      ['Category', 'Product'],
    );

    expect(suggestions.map((item) => item.name)).toEqual(['sku', 'unitPriceCents']);
    expect(relationHints).toEqual([
      {
        relatedEntity: 'Category',
        relatedContext: 'Category',
        propertyName: 'categoryId',
        reason: 'categorySlug (string)',
      },
    ]);
  });
});

describe('buildExistingEntitiesPromptSection', () => {
  it('instruye a no sugerir FK cuando hay entidades existentes', () => {
    const section = buildExistingEntitiesPromptSection(['Category', 'User'], 'Product');
    expect(section).toContain('Category, User');
    expect(section).toContain('Do NOT suggest scalar fields');
  });
});

describe('buildSuggestionPrompt', () => {
  it('incluye contexto del proyecto en el prompt', () => {
    const prompt = buildSuggestionPrompt('Product', ['Category']);
    expect(prompt).toContain('Existing aggregates in this project: Category');
    expect(prompt).toContain('Do NOT suggest scalar fields');
  });
});
