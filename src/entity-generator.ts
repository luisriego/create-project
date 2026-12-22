import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ejs from 'ejs';
import fs from 'fs-extra';
import { buildEntityTemplateContext } from './entity-context.js';
import type { EntityConfig } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENTITY_TEMPLATES_DIR = path.resolve(__dirname, '../templates/entity');

function contextRoot(ctx: ReturnType<typeof buildEntityTemplateContext>): string {
  return `src/Context/${ctx.contextName}`;
}

async function renderTemplate(
  templateName: string,
  context: ReturnType<typeof buildEntityTemplateContext>,
  extra: Record<string, unknown> = {},
): Promise<string> {
  const templatePath = path.join(ENTITY_TEMPLATES_DIR, templateName);
  const template = await fs.readFile(templatePath, 'utf8');
  return ejs.render(template, { ...context, ...extra }, { escape: (value) => String(value) });
}

async function writeFromTemplate(
  projectRoot: string,
  relativePath: string,
  templateName: string,
  context: ReturnType<typeof buildEntityTemplateContext>,
  extra: Record<string, unknown> = {},
): Promise<void> {
  const outputPath = path.join(projectRoot, relativePath);
  await fs.ensureDir(path.dirname(outputPath));
  await fs.writeFile(outputPath, await renderTemplate(templateName, context, extra));
}

async function patchServicesYaml(
  projectRoot: string,
  context: ReturnType<typeof buildEntityTemplateContext>,
): Promise<void> {
  const servicesPath = path.join(projectRoot, 'config', 'services.yaml');
  let contents = await fs.readFile(servicesPath, 'utf8');
  const importLine = `    - { resource: '../src/Context/${context.contextName}/${context.contextYamlFile}' }`;

  if (contents.includes(context.contextYamlFile)) {
    return;
  }

  if (contents.includes('imports:')) {
    contents = contents.replace(/imports:\n/, `imports:\n${importLine}\n`);
  } else {
    contents = `imports:\n${importLine}\n\n${contents}`;
  }

  await fs.writeFile(servicesPath, contents);
}

async function patchDoctrineYaml(
  projectRoot: string,
  context: ReturnType<typeof buildEntityTemplateContext>,
): Promise<void> {
  const doctrinePath = path.join(projectRoot, 'config', 'packages', 'doctrine.yaml');
  if (!(await fs.pathExists(doctrinePath))) {
    return;
  }

  let contents = await fs.readFile(doctrinePath, 'utf8');
  if (contents.includes(`alias: ${context.contextName}`)) {
    return;
  }

  const mappingBlock = `            ${context.contextName}:
                is_bundle: false
                type: xml
                dir: '%kernel.project_dir%/src/Context/${context.contextName}/Infrastructure/Persistence/Doctrine'
                prefix: 'App\\Context\\${context.contextName}\\Domain'
                alias: ${context.contextName}`;

  if (contents.includes('when@prod:')) {
    contents = contents.replace(/\nwhen@prod:/, `\n${mappingBlock}\n\nwhen@prod:`);
  } else {
    contents = `${contents.trimEnd()}\n${mappingBlock}\n`;
  }

  await fs.writeFile(doctrinePath, contents);
}

export async function generateEntity(config: EntityConfig): Promise<void> {
  const context = buildEntityTemplateContext(config);
  const root = contextRoot(context);

  console.log('\n📋 Nuevo contexto hexagonal:');
  console.log(`   Contexto: App\\Context\\${context.contextName}`);
  console.log(`   Aggregate: ${context.entityName}`);
  console.log(`   Propiedades: ${context.fields.map((field) => field.name).join(', ')}`);
  if (context.relations.length > 0) {
    console.log(
      `   Relaciones: ${context.relations
        .map((relation) => `${relation.type} → ${relation.relatedEntity}`)
        .join('; ')}`,
    );
  }

  console.log('\n📁 Generando archivos...');

  await writeFromTemplate(
    config.projectRoot,
    `${root}/${context.contextYamlFile}`,
    'context.yaml.ejs',
    context,
  );

  await writeFromTemplate(
    config.projectRoot,
    `${root}/Domain/${context.entityName}Id.php`,
    'EntityId.php.ejs',
    context,
    { className: `${context.entityName}Id`, propertyName: 'id' },
  );

  for (const vo of context.valueObjects) {
    await writeFromTemplate(
      config.projectRoot,
      `${root}/Domain/${vo.className}.php`,
      'StringValueObject.php.ejs',
      context,
      { className: vo.className, propertyName: vo.propertyName, maxLength: vo.maxLength },
    );
  }

  const domainFiles = [
    { template: 'Aggregate.php.ejs', path: `${root}/Domain/${context.entityName}.php` },
    { template: 'EntityRepository.php.ejs', path: `${root}/Domain/${context.entityName}Repository.php` },
  ] as const;

  for (const file of domainFiles) {
    await writeFromTemplate(config.projectRoot, file.path, file.template, context);
  }

  const useCaseRoot = `${root}/Application/UseCase/Create${context.entityName}`;
  const useCaseFiles = [
    { template: 'EntityCreator.php.ejs', path: `${useCaseRoot}/${context.entityName}Creator.php` },
    { template: 'CreateCommand.php.ejs', path: `${useCaseRoot}/Create${context.entityName}Command.php` },
    {
      template: 'CreateCommandHandler.php.ejs',
      path: `${useCaseRoot}/Create${context.entityName}CommandHandler.php`,
    },
  ] as const;

  for (const file of useCaseFiles) {
    await writeFromTemplate(config.projectRoot, file.path, file.template, context);
  }

  const infraFiles = [
    {
      template: 'DoctrineRepository.php.ejs',
      path: `${root}/Infrastructure/Persistence/Doctrine/Doctrine${context.entityName}Repository.php`,
    },
    {
      template: 'Entity.orm.xml.ejs',
      path: `${root}/Infrastructure/Persistence/Doctrine/${context.entityName}.orm.xml`,
    },
    {
      template: 'CreateRequestDto.php.ejs',
      path: `${root}/Infrastructure/Http/Dto/Create${context.entityName}RequestDto.php`,
    },
    {
      template: 'CreateController.php.ejs',
      path: `${root}/Infrastructure/Http/Controller/${context.entityName}CreatorPutController.php`,
    },
    {
      template: 'HealthCheckController.php.ejs',
      path: `${root}/Infrastructure/Http/Controller/HealthCheckController.php`,
    },
    {
      template: 'routes.yaml.ejs',
      path: `${root}/Infrastructure/Http/routes.yaml`,
    },
  ] as const;

  for (const file of infraFiles) {
    await writeFromTemplate(config.projectRoot, file.path, file.template, context);
  }

  await patchServicesYaml(config.projectRoot, context);
  await patchDoctrineYaml(config.projectRoot, context);

  console.log(`\n✅ Contexto ${context.contextName} generado.`);
  console.log(`   PUT ${context.routeCreatePath}`);
  console.log(`   GET ${context.routeHealthPath}`);
  console.log(`   Import: src/Context/${context.contextName}/${context.contextYamlFile}`);
}
