import { describe, expect, it } from 'vitest';
import {
  buildAuditFieldsPromptSection,
  isReservedAuditFieldName,
  RESERVED_AUDIT_FIELD_NAMES,
} from './entity-audit-fields.js';

describe('entity-audit-fields', () => {
  it('reserva isActive, createdAt y updatedAt', () => {
    expect(RESERVED_AUDIT_FIELD_NAMES).toEqual(['isActive', 'createdAt', 'updatedAt']);
    expect(isReservedAuditFieldName('createdAt')).toBe(true);
    expect(isReservedAuditFieldName('publishedAt')).toBe(false);
  });

  it('documenta en el prompt que el generador los inyecta', () => {
    const section = buildAuditFieldsPromptSection();

    expect(section).toContain('do NOT suggest');
    expect(section).toContain('isActive');
    expect(section).toContain('createdAt');
    expect(section).toContain('updatedAt');
    expect(section).toContain('publishedAt');
  });
});
