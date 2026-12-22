import { describe, it, expect } from 'vitest';
import type { ProjectConfig } from './types.js';

describe('ProjectConfig', () => {
  it('acepta una configuración válida', () => {
    const config: ProjectConfig = {
      projectName: 'mi-api',
      phpVersion: '8.3',
      database: 'postgres',
      includeCaddy: true,
      webServer: 'apache',
      includeUserContext: true,
      phpExtensions: ['gd', 'intl'],
    };

    expect(config.projectName).toBe('mi-api');
  });
});
