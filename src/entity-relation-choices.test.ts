import { describe, expect, it } from 'vitest';
import {
  buildRelationTypeChoices,
  formatRelationSelectMessage,
  pluralizeEntityName,
} from './entity-relation-choices.js';

describe('pluralizeEntityName', () => {
  it('pluraliza nombres de entidad habituales', () => {
    expect(pluralizeEntityName('Product')).toBe('Products');
    expect(pluralizeEntityName('Category')).toBe('Categories');
    expect(pluralizeEntityName('Expense')).toBe('Expenses');
  });
});

describe('buildRelationTypeChoices', () => {
  it('usa lenguaje claro Product → Category para many-to-one', () => {
    const choices = buildRelationTypeChoices('Product', 'Category');
    const manyToOne = choices.find((choice) => choice.value === 'many-to-one');

    expect(manyToOne?.name).toContain('Varios Products tienen la misma Category');
    expect(manyToOne?.name).toContain('unidireccional');
    expect(manyToOne?.name).not.toContain('N:1');
  });

  it('describe one-to-many con ambas entidades y bidireccional', () => {
    const choices = buildRelationTypeChoices('Account', 'Expense');
    const oneToMany = choices.find((choice) => choice.value === 'one-to-many');

    expect(oneToMany?.name).toContain('Un Account tiene muchos Expenses');
    expect(oneToMany?.name).toContain('bidireccional');
  });

  it('describe one-to-one con ambas entidades', () => {
    const choices = buildRelationTypeChoices('User', 'Profile');
    const oneToOne = choices.find((choice) => choice.value === 'one-to-one');

    expect(oneToOne?.name).toContain('Un User ↔ un Profile');
  });
});

describe('formatRelationSelectMessage', () => {
  it('pregunta con los nombres de entidad concretos', () => {
    expect(formatRelationSelectMessage('Product', 'Category')).toBe(
      '¿Cómo se relacionan Product y Category?',
    );
  });
});
