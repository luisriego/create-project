import { randomBytes } from 'node:crypto';
import { resolvePhpExtensions, formatPhpExtensionLabels } from './php-extensions.js';
import type { ProjectConfig, TemplateContext } from './types.js';

const DATABASE_PRESETS = {
  pgvector: {
    databaseImage: 'pgvector/pgvector:pg16',
    databaseDriver: 'pdo_pgsql',
    dbHostPort: '5433',
    includePgvectorInit: true,
    includeOllamaVolume: true,
  },
  postgres: {
    databaseImage: 'postgres:16-alpine',
    databaseDriver: 'pdo_pgsql',
    dbHostPort: '5433',
    includePgvectorInit: false,
    includeOllamaVolume: false,
  },
  mysql: {
    databaseImage: 'mysql:8.0',
    databaseDriver: 'pdo_mysql',
    dbHostPort: '3306',
    includePgvectorInit: false,
    includeOllamaVolume: false,
  },
} as const;

function buildDatabaseUrl(config: ProjectConfig, dbServiceName: string): string {
  if (config.database === 'mysql') {
    return `mysql://app:password@${dbServiceName}:3306/app?serverVersion=8.0&charset=utf8mb4`;
  }

  return `postgresql://app:password@${dbServiceName}:5432/app?serverVersion=16&charset=utf8`;
}

export function buildTemplateContext(config: ProjectConfig): TemplateContext {
  const preset = DATABASE_PRESETS[config.database];
  const appServiceName = `${config.projectName}-app`;
  const dbServiceName = `${config.projectName}-db`;
  const nginxServiceName = `${config.projectName}-nginx`;
  const networkName = `${config.projectName}-network`;
  const webProxyServiceName =
    config.webServer === 'nginx' ? nginxServiceName : appServiceName;
  const phpPlan = resolvePhpExtensions(config.phpExtensions);

  return {
    ...config,
    appServiceName,
    dbServiceName,
    nginxServiceName,
    webProxyServiceName,
    networkName,
    databaseImage: preset.databaseImage,
    databaseDriver: preset.databaseDriver,
    databaseUrl: buildDatabaseUrl(config, dbServiceName),
    dbHostPort: preset.dbHostPort,
    includePgvectorInit: preset.includePgvectorInit,
    includeOllamaVolume: preset.includeOllamaVolume,
    appSecret: randomBytes(16).toString('hex'),
    phpExtraAptPackages: phpPlan.aptPackages,
    phpConfigureCommands: phpPlan.configureCommands,
    phpExtInstallList: phpPlan.dockerExtInstall,
    phpPeclExtensions: phpPlan.peclExtensions,
    composerPhpExtensions: phpPlan.composerExtensions,
    phpExtensionLabels: formatPhpExtensionLabels(config.phpExtensions),
  };
}
