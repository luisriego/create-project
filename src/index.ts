#!/usr/bin/env node
import path from 'node:path';
import { Command } from 'commander';
import { select, confirm, checkbox, input } from '@inquirer/prompts';
import { generateProject } from './generator.js';
import { runEntityCreationSession } from './entity-session.js';
import type { EntityPromptOptions } from './entity-llama-config.js';
import { getPhpExtensionChoices } from './php-extensions.js';
import type { ProjectConfig } from './types.js';

export type { ProjectConfig } from './types.js';

function readLlamaCliOptions(command?: Command): EntityPromptOptions {
  const opts = command?.opts?.() ?? {};
  const options: EntityPromptOptions = {};

  if (typeof opts.llamaModel === 'string') {
    options.llamaModel = opts.llamaModel;
  }
  if (typeof opts.llamaHost === 'string') {
    options.llamaHost = opts.llamaHost;
  }
  if (opts.noLlama === true) {
    options.useLlamaSuggestions = false;
  }

  return options;
}

const program = new Command();

program
  .name('create-symfony-api')
  .description('Generador de proyectos Symfony modulares con Arquitectura Hexagonal (DDD)')
  .version('1.0.0');

program
  .command('create-entity <entity-name>')
  .description('Añade un bounded context hexagonal a un proyecto Symfony existente')
  .option('--llama-model <model>', 'Modelo del servidor llama para sugerir propiedades (default: primer modelo servido)')
  .option('--llama-host <url>', 'URL del servidor llama (default: http://localhost:11434)')
  .option('--no-llama', 'No usar sugerencias del servidor llama')
  .action(async (entityName: string, command: Command) => {
    console.log(`\n🧩 Nueva entidad: ${entityName}\n`);

    try {
      await runEntityCreationSession(process.cwd(), readLlamaCliOptions(command), entityName);
    } catch (error) {
      console.error('\n❌ Ocurrió un error:', error);
      process.exit(1);
    }
  });

program
  .option('--llama-model <model>', 'Modelo del servidor llama para sugerir propiedades (default: primer modelo servido)')
  .option('--llama-host <url>', 'URL del servidor llama (default: http://localhost:11434)')
  .option('--no-llama', 'No usar sugerencias del servidor llama')
  .argument('[project-name]', 'Nombre del directorio para un nuevo proyecto')
  .action(async (projectName: string | undefined, command: Command) => {
    if (!projectName) {
      program.help();
      return;
    }

    console.log(`\n🚀 Iniciando configuración para: ${projectName}\n`);

    try {
      const includeCaddy = await confirm({
        message: '¿Incluir Caddy como reverse proxy HTTPS?',
        default: false,
      });

      const webServer = await select({
        message: '¿Qué servidor web usará para servir PHP/Symfony?',
        choices: [
          {
            value: 'apache' as const,
            name: 'Apache2 — mod_php integrado, .htaccess (recomendado para empezar)',
          },
          {
            value: 'nginx' as const,
            name: 'Nginx + PHP-FPM — habitual en producción, mejor rendimiento estático',
          },
        ],
      });

      const phpExtensionChoices = getPhpExtensionChoices();

      const config: ProjectConfig = {
        projectName,
        phpVersion: await select({
          message: '¿Qué versión de PHP quieres usar?',
          choices: [
            { value: '8.3', name: 'PHP 8.3 (Recomendado - Estable)' },
            { value: '8.4', name: 'PHP 8.4 (Última versión)' },
          ],
        }),
        database: await select({
          message: '¿Qué base de datos utilizarás?',
          choices: [
            { value: 'pgvector', name: 'PostgreSQL 16 + pgvector (Para IA)' },
            { value: 'postgres', name: 'PostgreSQL 16 (Estándar)' },
            { value: 'mysql', name: 'MySQL 8' },
          ],
        }),
        includeCaddy,
        webServer,
        includeUserContext: await confirm({
          message: '¿Incluir módulo Auth (JWT + registro)?',
          default: false,
        }),
        phpExtensions: await checkbox({
          message:
            'Complementos PHP opcionales (↑↓ mover · espacio marcar · enter confirmar)',
          choices: phpExtensionChoices,
          pageSize: phpExtensionChoices.length,
          loop: false,
        }),
      };

      await generateProject(config);

      const createFirstEntity = await confirm({
        message: '¿Crear tu primera entidad/contexto ahora? (mismo flujo que create-entity)',
        default: true,
      });

      if (createFirstEntity) {
        const entityName = await input({
          message: 'Nombre de la entidad (PascalCase):',
          validate: (value) => (value.trim() ? true : 'Indica un nombre, por ejemplo Product'),
        });

        await runEntityCreationSession(
          path.join(process.cwd(), config.projectName),
          readLlamaCliOptions(command),
          entityName.trim(),
        );
      } else {
        console.log('\n✨ Proyecto listo.\n');
        console.log('Próximos pasos:');
        console.log(`   cd ${config.projectName} && make start`);
        console.log(`   create-symfony-api create-entity Product   # añadir contextos\n`);
      }
    } catch (error) {
      console.error('\n❌ Ocurrió un error:', error);
      process.exit(1);
    }
  });

program.parse();
