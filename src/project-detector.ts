import path from 'node:path';
import fs from 'fs-extra';

export interface ExistingEntity {
  contextName: string;
  entityName: string;
}

async function scanDomainFile(
  entities: ExistingEntity[],
  contextName: string,
  domainDir: string,
): Promise<void> {
  if (!(await fs.pathExists(domainDir))) {
    return;
  }

  const files = await fs.readdir(domainDir);
  for (const file of files) {
    if (!file.endsWith('.php')) {
      continue;
    }

    const entityName = file.replace(/\.php$/, '');
    if (entityName.endsWith('Id') || entityName.endsWith('Repository')) {
      continue;
    }

    entities.push({ contextName, entityName });
  }
}

export async function detectProjectRoot(cwd = process.cwd()): Promise<string> {
  const root = path.resolve(cwd);

  const composerPath = path.join(root, 'composer.json');
  const servicesPath = path.join(root, 'config', 'services.yaml');
  const srcPath = path.join(root, 'src');

  if (!(await fs.pathExists(composerPath))) {
    throw new Error('No se encontró composer.json. Ejecuta este comando dentro de un proyecto Symfony.');
  }

  if (!(await fs.pathExists(servicesPath))) {
    throw new Error('No se encontró config/services.yaml. ¿Estás en la raíz del proyecto?');
  }

  if (!(await fs.pathExists(srcPath))) {
    throw new Error('No se encontró la carpeta src/.');
  }

  const composer = (await fs.readJson(composerPath)) as { autoload?: { 'psr-4'?: Record<string, string> } };
  const psr4 = composer.autoload?.['psr-4'];
  const appSrc = psr4?.['App\\'];

  if (!appSrc) {
    throw new Error('Este proyecto no parece un proyecto Symfony (falta autoload PSR-4 "App\\\\" → src/ en composer.json).');
  }

  return root;
}

export async function discoverExistingEntities(projectRoot: string): Promise<ExistingEntity[]> {
  const srcDir = path.join(projectRoot, 'src');
  const entities: ExistingEntity[] = [];

  const contextsDir = path.join(srcDir, 'Context');
  if (await fs.pathExists(contextsDir)) {
    const contexts = await fs.readdir(contextsDir, { withFileTypes: true });
    for (const context of contexts) {
      if (!context.isDirectory()) {
        continue;
      }

      await scanDomainFile(
        entities,
        context.name,
        path.join(contextsDir, context.name, 'Domain'),
      );
    }
  }

  const legacyEntityDir = path.join(srcDir, 'User', 'Domain', 'Entity');
  if (await fs.pathExists(legacyEntityDir)) {
    const files = await fs.readdir(legacyEntityDir);
    for (const file of files) {
      if (file.endsWith('.php')) {
        entities.push({
          contextName: 'User',
          entityName: file.replace(/\.php$/, ''),
        });
      }
    }
  }

  return entities.sort((a, b) => a.entityName.localeCompare(b.entityName));
}

export async function assertContextAvailable(projectRoot: string, contextName: string): Promise<void> {
  const contextPath = path.join(projectRoot, 'src', 'Context', contextName);
  if (await fs.pathExists(contextPath)) {
    throw new Error(`El contexto "${contextName}" ya existe en src/Context/${contextName}/.`);
  }
}
