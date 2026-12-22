import path from 'node:path';
import { confirm, input } from '@inquirer/prompts';
import { generateEntity } from './entity-generator.js';
import { promptEntityConfig } from './entity-prompts.js';
import type { EntityPromptOptions } from './entity-ollama-config.js';

export async function runEntityCreationSession(
  projectRoot: string,
  options: EntityPromptOptions = {},
  initialEntityName?: string,
): Promise<void> {
  let entityName = initialEntityName?.trim();
  let isFirst = true;

  while (true) {
    if (!isFirst) {
      const createAnother = await confirm({
        message: '¿Crear otra entidad/contexto?',
        default: true,
      });
      if (!createAnother) {
        break;
      }

      entityName = await input({
        message: 'Nombre de la entidad (PascalCase):',
        validate: (value) => (value.trim() ? true : 'Indica un nombre, por ejemplo Order'),
      });
    }

    isFirst = false;

    const config = await promptEntityConfig(entityName!.trim(), projectRoot, options);
    await generateEntity(config);

    entityName = undefined;
  }

  const projectDir = path.basename(projectRoot);
  console.log('✨ Entidades listas.\n');
  console.log('Próximos pasos:');
  console.log(`   cd ${projectDir} && make start`);
  console.log(`   create-symfony-api create-entity OtraEntidad   # añadir más contextos\n`);
}
