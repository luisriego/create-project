import type { PhpExtensionId } from './php-extensions.js';

export type EntityFieldType = 'string' | 'int' | 'float' | 'bool' | 'datetime';

export type RelationType = 'many-to-one' | 'one-to-many' | 'one-to-one';

export interface EntityField {
  name: string;
  type: EntityFieldType;
  nullable: boolean;
  /** Longitud máxima en BD/validación; solo aplica a type === 'string'. */
  length?: number;
}

export interface EntityRelation {
  relatedEntity: string;
  relatedContext: string;
  type: RelationType;
  propertyName: string;
}

export interface EntityConfig {
  projectRoot: string;
  entityName: string;
  contextName: string;
  fields: EntityField[];
  relations: EntityRelation[];
}

export interface ProjectConfig {
  projectName: string;
  phpVersion: string;
  database: 'pgvector' | 'postgres' | 'mysql';
  includeCaddy: boolean;
  webServer: 'apache' | 'nginx';
  includeUserContext: boolean;
  phpExtensions: PhpExtensionId[];
}

export interface TemplateContext extends ProjectConfig {
  appServiceName: string;
  dbServiceName: string;
  nginxServiceName: string;
  webProxyServiceName: string;
  networkName: string;
  databaseImage: string;
  databaseDriver: string;
  databaseUrl: string;
  dbHostPort: string;
  includePgvectorInit: boolean;
  includeOllamaVolume: boolean;
  appSecret: string;
  phpExtraAptPackages: string[];
  phpConfigureCommands: string[];
  phpExtInstallList: string[];
  phpPeclExtensions: string[];
  composerPhpExtensions: string[];
  phpExtensionLabels: string[];
}
