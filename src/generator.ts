import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ejs from 'ejs';
import fs from 'fs-extra';
import { buildTemplateContext } from './template-context.js';
import { formatPhpExtensionsSummary } from './php-extensions.js';
import type { ProjectConfig } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = path.resolve(__dirname, '../templates');
const PROMPTS_DIR = path.resolve(__dirname, '../prompts');

async function collectFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(fullPath)));
    } else {
      files.push(fullPath);
    }
  }

  return files;
}

async function processTemplateFile(
  sourcePath: string,
  templatesRoot: string,
  targetDir: string,
  context: ReturnType<typeof buildTemplateContext>,
): Promise<void> {
  const relativePath = path.relative(templatesRoot, sourcePath);
  const isEjs = relativePath.endsWith('.ejs');
  const outputRelativePath = isEjs ? relativePath.slice(0, -4) : relativePath;
  const targetPath = path.join(targetDir, outputRelativePath);

  await fs.ensureDir(path.dirname(targetPath));

  if (isEjs) {
    const template = await fs.readFile(sourcePath, 'utf8');
    const content = ejs.render(template, context);
    await fs.writeFile(targetPath, content);
    return;
  }

  await fs.copy(sourcePath, targetPath);
}

async function copyTemplateTree(
  templatesRoot: string,
  targetDir: string,
  context: ReturnType<typeof buildTemplateContext>,
): Promise<void> {
  if (!(await fs.pathExists(templatesRoot))) {
    throw new Error(`No se encontró la carpeta de plantillas: ${templatesRoot}`);
  }

  const files = await collectFiles(templatesRoot);

  for (const file of files) {
    await processTemplateFile(file, templatesRoot, targetDir, context);
  }
}

/** Copia el prompt de arquitectura para que los agentes de IA del proyecto generado lo sigan. */
export async function copyArchitecturePrompt(targetDir: string): Promise<void> {
  const source = path.join(PROMPTS_DIR, 'hexagonal-strict.md');

  if (!(await fs.pathExists(source))) {
    return;
  }

  await fs.copy(source, path.join(targetDir, 'docs', 'HEXAGONAL-STRICT.md'));
}

export async function generateProject(config: ProjectConfig): Promise<void> {
  const targetDir = path.resolve(process.cwd(), config.projectName);

  if (await fs.pathExists(targetDir)) {
    throw new Error(`El directorio "${config.projectName}" ya existe.`);
  }

  const context = buildTemplateContext(config);

  console.log('\n📋 Configuración:');
  console.log(`   Proyecto: ${config.projectName}`);
  console.log(`   PHP: ${config.phpVersion}`);
  console.log(`   Base de datos: ${config.database}`);
  console.log(`   Caddy (proxy HTTPS): ${config.includeCaddy ? 'Sí' : 'No'}`);
  console.log(`   Servidor web: ${config.webServer === 'apache' ? 'Apache2' : 'Nginx + PHP-FPM'}`);
  console.log(`   Contexto User: ${config.includeUserContext ? 'Sí' : 'No'}`);
  console.log(`   Complementos PHP: ${formatPhpExtensionsSummary(config.phpExtensions, context.databaseDriver as 'pdo_mysql' | 'pdo_pgsql')}`);

  console.log('\n📁 Generando proyecto...');

  await copyTemplateTree(path.join(TEMPLATES_DIR, 'base'), targetDir, context);

  if (config.database === 'pgvector') {
    await copyTemplateTree(path.join(TEMPLATES_DIR, 'optional', 'pgvector'), targetDir, context);
  }

  if (config.includeCaddy) {
    await copyTemplateTree(path.join(TEMPLATES_DIR, 'optional', 'caddy'), targetDir, context);
  }

  if (config.webServer === 'nginx') {
    await copyTemplateTree(path.join(TEMPLATES_DIR, 'optional', 'nginx'), targetDir, context);
  }

  if (config.includeUserContext) {
    await copyTemplateTree(path.join(TEMPLATES_DIR, 'optional', 'user'), targetDir, context);
  }

  await copyArchitecturePrompt(targetDir);

  console.log(`\n✅ Proyecto generado en: ${targetDir}`);
  console.log('\nPróximo paso:');
  console.log(`   cd ${config.projectName} && make start`);
}
