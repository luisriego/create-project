import { describe, it, expect } from 'vitest';
import { buildTemplateContext } from './template-context.js';
import type { ProjectConfig } from './types.js';

describe('buildTemplateContext', () => {
  it('mapea pgvector con su preset de servicios', () => {
    const config: ProjectConfig = {
      projectName: 'newapp',
      phpVersion: '8.3',
      database: 'pgvector',
      includeCaddy: true,
      includeUserContext: false,
      webServer: 'nginx',
      phpExtensions: ['redis'],
    };

    const context = buildTemplateContext(config);

    expect(context.phpPeclExtensions).toEqual(['redis']);
    expect(context.composerPhpExtensions).toEqual(['ext-redis']);
    expect(context.webProxyServiceName).toBe('newapp-nginx');

    expect(context.appServiceName).toBe('newapp-app');
    expect(context.dbServiceName).toBe('newapp-db');
    expect(context.networkName).toBe('newapp-network');
    expect(context.databaseImage).toBe('pgvector/pgvector:pg16');
    expect(context.databaseUrl).toContain('newapp-db:5432');
    expect(context.databaseUrl).toContain('password');
    expect(context.dbHostPort).toBe('5433');
    expect(context.includeOllamaVolume).toBe(true);
  });
});
