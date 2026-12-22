export function formatManyToOneExplanation(
  currentEntityName: string,
  relatedEntityName: string,
  propertyName: string,
  inputLabel?: string,
): string[] {
  const typed = inputLabel ? `"${inputLabel}"` : relatedEntityName;
  return [
    `Relación propuesta: ${currentEntityName} → ${relatedEntityName} (campo ${propertyName})`,
    `  • Cada ${currentEntityName} tiene UNA ${relatedEntityName} (no varias).`,
    `  • Varios ${currentEntityName} tienen la misma ${relatedEntityName}.`,
    `  • ${typed} deja de ser texto suelto y pasa a ser clave foránea hacia ${relatedEntityName}.`,
  ];
}

export function formatManyToOneConfirm(
  currentEntityName: string,
  relatedEntityName: string,
  propertyName: string,
): string {
  return `¿Crear relación ${currentEntityName} → ${relatedEntityName} (${propertyName})?`;
}

export function formatManyToOneHint(currentEntityName: string, relatedEntityName: string): string {
  return `relación con ${relatedEntityName} (varios ${currentEntityName} tienen la misma ${relatedEntityName})`;
}

export function formatManyToOneAdded(
  currentEntityName: string,
  relatedEntityName: string,
  propertyName: string,
): string {
  return `Relación añadida: cada ${currentEntityName} → una ${relatedEntityName} (${propertyName})`;
}

export function formatManyToOneRecommended(
  currentEntityName: string,
  relatedEntityName: string,
  propertyName: string,
): string {
  return `cada ${currentEntityName} → una ${relatedEntityName} (${propertyName})`;
}
