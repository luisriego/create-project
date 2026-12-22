import { describe, expect, it } from 'vitest';
import { formatManyToOneConfirm, formatManyToOneExplanation } from './entity-relation-labels.js';

describe('formatManyToOneExplanation', () => {
  it('aclara que es una categoría por producto, no al revés', () => {
    const lines = formatManyToOneExplanation('Product', 'Category', 'categoryId', 'categoryId');
    const text = lines.join('\n');

    expect(text).toContain('Product → Category');
    expect(text).toContain('Cada Product tiene UNA Category (no varias)');
    expect(text).toContain('Varios Product tienen la misma Category');
    expect(text).not.toContain('N:1');
  });
});

describe('formatManyToOneConfirm', () => {
  it('usa una pregunta corta sin jerga ORM', () => {
    expect(formatManyToOneConfirm('Product', 'Category', 'categoryId')).toBe(
      '¿Crear relación Product → Category (categoryId)?',
    );
  });
});
