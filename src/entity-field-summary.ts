import type { EntityField } from './types.js';

export function formatFieldSummary(field: EntityField): string {
  const nullable = field.nullable ? 'nullable' : 'not null';
  if (field.type === 'string') {
    return `${field.name}: string(${field.length ?? 255}), ${nullable}`;
  }
  return `${field.name}: ${field.type}, ${nullable}`;
}

export function printFieldsSummary(fields: EntityField[], entityName: string): void {
  const businessFields = fields.filter((field) => field.name !== 'id');
  console.log(`\n📋 Resumen de ${entityName} (${businessFields.length} propiedades + id):`);
  for (const field of businessFields) {
    console.log(`   · ${formatFieldSummary(field)}`);
  }
  console.log('');
}
