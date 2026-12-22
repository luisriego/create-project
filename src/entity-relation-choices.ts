import type { RelationType } from './types.js';

export function pluralizeEntityName(entityName: string): string {
  if (entityName.endsWith('y') && entityName.length > 1) {
    return `${entityName.slice(0, -1)}ies`;
  }
  if (entityName.endsWith('s')) {
    return `${entityName}es`;
  }
  return `${entityName}s`;
}

export function formatRelationSelectMessage(currentEntityName: string, relatedEntityName: string): string {
  return `¿Cómo se relacionan ${currentEntityName} y ${relatedEntityName}?`;
}

export function buildRelationTypeChoices(
  currentEntityName: string,
  relatedEntityName: string,
): { value: RelationType; name: string }[] {
  const currentPlural = pluralizeEntityName(currentEntityName);
  const relatedPlural = pluralizeEntityName(relatedEntityName);

  return [
    {
      value: 'many-to-one',
      name: `Varios ${currentPlural} tienen la misma ${relatedEntityName} — FK en ${currentEntityName} (unidireccional)`,
    },
    {
      value: 'one-to-many',
      name: `Un ${currentEntityName} tiene muchos ${relatedPlural} — colección aquí; FK en ${relatedEntityName} (bidireccional)`,
    },
    {
      value: 'one-to-one',
      name: `Un ${currentEntityName} ↔ un ${relatedEntityName} — enlace 1:1 (FK en ${currentEntityName}, unidireccional)`,
    },
  ];
}
