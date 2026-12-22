import { describe, expect, it } from 'vitest';
import { normalizePropertyName } from './naming.js';

describe('normalizePropertyName', () => {
  it('repara nombres planos del LLM', () => {
    expect(normalizePropertyName('categoryid')).toBe('categoryId');
    expect(normalizePropertyName('categoryslug')).toBe('categorySlug');
    expect(normalizePropertyName('createdat')).toBe('createdAt');
    expect(normalizePropertyName('updatedat')).toBe('updatedAt');
    expect(normalizePropertyName('ispublished')).toBe('isPublished');
  });

  it('conserva camelCase existente', () => {
    expect(normalizePropertyName('unitPriceCents')).toBe('unitPriceCents');
    expect(normalizePropertyName('categoryId')).toBe('categoryId');
  });
});
