import type { EntityField } from './types.js';

export const RESERVED_AUDIT_FIELD_NAMES = ['isActive', 'createdAt', 'updatedAt'] as const;

const RESERVED_AUDIT_FIELDS = new Set<string>(RESERVED_AUDIT_FIELD_NAMES);

export function isReservedAuditFieldName(name: string): boolean {
  return RESERVED_AUDIT_FIELDS.has(name);
}

export function isReservedAuditField(field: EntityField): boolean {
  return isReservedAuditFieldName(field.name);
}

/** Texto para el prompt del servidor llama: el generador ya inyecta estos campos. */
export function buildAuditFieldsPromptSection(): string {
  return [
    'Audit fields (added automatically by the code generator — do NOT suggest them in JSON):',
    '- isActive (bool) — soft enable/disable',
    '- createdAt (datetime_immutable) — record creation timestamp',
    '- updatedAt (datetime, nullable) — last modification timestamp',
    'Domain timestamps like publishedAt, archivedAt, or expiresAt are OK when they express business rules.',
  ].join('\n');
}
