import { describe, expect, it } from 'vitest';
import {
  applyReviewActions,
  buildFieldsFromSuggestions,
  resolveFieldsForSuggestionMode,
} from './entity-suggestion-fields.js';
import type { FieldSuggestion } from './entity-suggestions.js';

const productSuggestions: FieldSuggestion[] = [
  { name: 'name', type: 'string', nullable: false, length: 100 },
  { name: 'sku', type: 'string', nullable: false, length: 32 },
  { name: 'unitPriceCents', type: 'int', nullable: false },
  { name: 'price', type: 'float', nullable: false },
];

describe('buildFieldsFromSuggestions (accept-all)', () => {
  it('incluye id y convierte todas las sugerencias', () => {
    const fields = buildFieldsFromSuggestions(productSuggestions);

    expect(fields.map((field) => field.name)).toEqual([
      'id',
      'name',
      'sku',
      'unitPriceCents',
      'price',
    ]);
    expect(fields[3]).toEqual({ name: 'unitPriceCents', type: 'int', nullable: false });
  });
});

describe('resolveFieldsForSuggestionMode', () => {
  it('accept-all devuelve todos los campos sugeridos', () => {
    const result = resolveFieldsForSuggestionMode('accept-all', productSuggestions);

    expect(result.mode).toBe('accept-all');
    expect(result.fields).toHaveLength(5);
    if (result.mode === 'accept-all') {
      expect(result.fields[1]?.name).toBe('name');
    }
  });

  it('discard deja solo id y marca entrada manual', () => {
    const result = resolveFieldsForSuggestionMode('discard', productSuggestions);

    expect(result).toEqual({
      mode: 'discard',
      fields: [{ name: 'id', type: 'string', nullable: false }],
      manual: true,
    });
  });

  it('review usa campos revisados cuando se pasan', () => {
    const reviewed = [
      { name: 'id', type: 'string' as const, nullable: false },
      { name: 'sku', type: 'string' as const, nullable: false, length: 32 },
      { name: 'unitPriceCents', type: 'int' as const, nullable: false },
    ];

    const result = resolveFieldsForSuggestionMode('review', productSuggestions, reviewed);

    expect(result.mode).toBe('review');
    if (result.mode === 'review') {
      expect(result.fields).toEqual(reviewed);
    }
  });
});

describe('applyReviewActions (revisar y ajustar)', () => {
  it('acepta solo las sugerencias marcadas como accept', () => {
    const fields = applyReviewActions(productSuggestions, ['accept', 'skip', 'accept', 'skip']);

    expect(fields.map((field) => field.name)).toEqual(['id', 'name', 'unitPriceCents']);
  });

  it('permite editar tipo sugerido (price float → unitPriceCents int)', () => {
    const fields = applyReviewActions(
      productSuggestions,
      ['accept', 'accept', 'skip', 'edit'],
      {
        3: { name: 'unitPriceCents', type: 'int', nullable: false },
      },
    );

    expect(fields.map((field) => field.name)).toEqual(['id', 'name', 'sku', 'unitPriceCents']);
    expect(fields.find((field) => field.name === 'unitPriceCents')).toEqual({
      name: 'unitPriceCents',
      type: 'int',
      nullable: false,
    });
    expect(fields.some((field) => field.name === 'price')).toBe(false);
  });

  it('omite duplicados si dos acciones producen el mismo nombre', () => {
    const fields = applyReviewActions(
      [
        { name: 'sku', type: 'string', nullable: false, length: 32 },
        { name: 'barcode', type: 'string', nullable: false, length: 32 },
      ],
      ['edit', 'edit'],
      {
        0: { name: 'sku', type: 'string', nullable: false, length: 32 },
        1: { name: 'sku', type: 'string', nullable: false, length: 64 },
      },
    );

    expect(fields).toHaveLength(2);
    expect(fields[1]).toEqual({ name: 'sku', type: 'string', nullable: false, length: 32 });
  });
});
