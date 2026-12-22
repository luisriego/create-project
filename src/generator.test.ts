import path from 'node:path';
import os from 'node:os';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateProject } from './generator.js';
import type { ProjectConfig } from './types.js';

describe('generateProject', () => {
  let tempDir: string;
  let originalCwd: string;

  beforeEach(async () => {
    originalCwd = process.cwd();
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'create-symfony-api-'));
    process.chdir(tempDir);
  });

  afterEach(async () => {
    process.chdir(originalCwd);
    await fs.remove(tempDir);
  });

  it('genera archivos base procesando plantillas EJS', async () => {
    const config: ProjectConfig = {
      projectName: 'mi-api',
      phpVersion: '8.3',
      database: 'postgres',
      includeCaddy: false,
      webServer: 'apache',
      includeUserContext: false,
      phpExtensions: [],
    };

    await generateProject(config);

    const projectDir = path.join(tempDir, 'mi-api');

    expect(await fs.pathExists(path.join(projectDir, 'docker-compose.yml'))).toBe(true);
    expect(await fs.pathExists(path.join(projectDir, 'docker-compose.yml.ejs'))).toBe(false);

    const dockerCompose = await fs.readFile(path.join(projectDir, 'docker-compose.yml'), 'utf8');
    expect(dockerCompose).toContain('mi-api-app:');
    expect(dockerCompose).toContain('container_name: mi-api-app');
    expect(dockerCompose).toContain('context: ./docker');
    expect(dockerCompose).toContain('target: development');
    expect(dockerCompose).toContain('UID: $U_ID');
    expect(dockerCompose).toContain('1000:80');
    expect(dockerCompose).toContain('XDEBUG_CLIENT_PORT: 9003');
    expect(dockerCompose).toContain('mi-api-network');
    expect(dockerCompose).toContain('postgres:16-alpine');
    expect(dockerCompose).toContain('"5433:5432"');
    expect(dockerCompose).not.toContain('&amp;');
    expect(dockerCompose).not.toContain('caddy:');

    const envExample = await fs.readFile(path.join(projectDir, '.env.example'), 'utf8');
    expect(envExample).toContain('serverVersion=16&charset=utf8');

    expect(await fs.pathExists(path.join(projectDir, 'docker/Dockerfile'))).toBe(true);
    expect(await fs.pathExists(path.join(projectDir, 'Makefile'))).toBe(true);
    expect(await fs.pathExists(path.join(projectDir, 'Dockerfile'))).toBe(false);

    const makefile = await fs.readFile(path.join(projectDir, 'Makefile'), 'utf8');
    expect(makefile).toContain('DOCKER_BE = mi-api-app');
    expect(makefile).toContain('APP = mi-api-app');
    expect(makefile).toContain('start:');
    expect(makefile).toContain('check-docker:');
    expect(makefile).toContain('console:');
    expect(makefile).toContain('schema-update:');
    expect(makefile).toContain('db-shell:');

    expect(await fs.pathExists(path.join(projectDir, 'config/bundles.php'))).toBe(true);
    expect(await fs.pathExists(path.join(projectDir, 'src/Shared/Domain/AggregateRoot.php'))).toBe(true);
    expect(await fs.pathExists(path.join(projectDir, 'src/Kernel.php'))).toBe(true);
    expect(await fs.pathExists(path.join(projectDir, 'config/packages/framework.yaml'))).toBe(true);
    expect(await fs.pathExists(path.join(projectDir, 'public/.htaccess'))).toBe(true);

    const dockerfile = await fs.readFile(path.join(projectDir, 'docker/Dockerfile'), 'utf8');
    expect(dockerfile).toContain('default.conf');
    expect(dockerfile).toContain('php:8.3-apache');
  });

  it('lleva las reglas hexagonales al proyecto para los agentes de IA', async () => {
    await generateProject({
      projectName: 'mi-api',
      phpVersion: '8.3',
      database: 'postgres',
      includeCaddy: false,
      webServer: 'apache',
      includeUserContext: false,
      phpExtensions: [],
    });

    const projectDir = path.join(tempDir, 'mi-api');

    const agents = await fs.readFile(path.join(projectDir, 'AGENTS.md'), 'utf8');
    expect(agents).toContain('# AGENTS.md — mi-api');
    expect(agents).toContain('docs/HEXAGONAL-STRICT.md');
    expect(agents).not.toContain('<%=');

    const rules = await fs.readFile(path.join(projectDir, 'docs/HEXAGONAL-STRICT.md'), 'utf8');
    expect(rules).toContain('MODO HEXAGONAL ESTRICTO');
    expect(rules).toContain('Infrastructure  ──►  Application  ──►  Domain');
    expect(rules).toContain('Cannot redeclare');
  });

  it('incluye Caddy y contexto User cuando están activados', async () => {
    const config: ProjectConfig = {
      projectName: 'api-completa',
      phpVersion: '8.4',
      database: 'pgvector',
      includeCaddy: true,
      webServer: 'apache',
      includeUserContext: true,
      phpExtensions: ['gd', 'imagick'],
    };

    await generateProject(config);

    const projectDir = path.join(tempDir, 'api-completa');

    expect(await fs.pathExists(path.join(projectDir, 'Caddyfile'))).toBe(true);
    expect(await fs.pathExists(path.join(projectDir, 'src/Context/User/Domain/User.php'))).toBe(true);
    expect(await fs.pathExists(path.join(projectDir, 'src/Context/OrderItem'))).toBe(false);

    const services = await fs.readFile(path.join(projectDir, 'config/services.yaml'), 'utf8');
    expect(services).toContain("resource: '../src/Context/User/user.yaml'");
    expect(services).not.toContain('OrderItem');

    const makefile = await fs.readFile(path.join(projectDir, 'Makefile'), 'utf8');
    expect(makefile).toContain('DOCKER_BE = api-completa-app');

    const dockerCompose = await fs.readFile(path.join(projectDir, 'docker-compose.yml'), 'utf8');
    expect(dockerCompose).toContain('api-completa-app:');
    expect(dockerCompose).toContain('pgvector/pgvector:pg16');
    expect(dockerCompose).toContain('api-completa-caddy:');
    expect(dockerCompose).toContain('ollama_data:');

    expect(await fs.pathExists(path.join(projectDir, 'docker/postgres/init/01-pgvector.sql'))).toBe(true);

    const dockerfile = await fs.readFile(path.join(projectDir, 'docker/Dockerfile'), 'utf8');
    expect(dockerfile).toContain('docker-php-ext-configure gd');
    expect(dockerfile).toContain('pecl install -f imagick');

    const composer = await fs.readFile(path.join(projectDir, 'composer.json'), 'utf8');
    expect(composer).toContain('"ext-gd": "*"');
    expect(composer).toContain('"ext-imagick": "*"');

    expect(await fs.pathExists(path.join(projectDir, 'docker/php-extensions.txt'))).toBe(true);
    const phpExtFile = await fs.readFile(path.join(projectDir, 'docker/php-extensions.txt'), 'utf8');
    expect(phpExtFile).toContain('GD');
    expect(phpExtFile).toContain('Imagick');
  });

  it('falla si el directorio destino ya existe', async () => {
    const config: ProjectConfig = {
      projectName: 'duplicado',
      phpVersion: '8.3',
      database: 'postgres',
      includeCaddy: false,
      webServer: 'apache',
      includeUserContext: false,
      phpExtensions: [],
    };

    await fs.ensureDir(path.join(tempDir, 'duplicado'));

    await expect(generateProject(config)).rejects.toThrow('ya existe');
  });

  it('genera stack Nginx + PHP-FPM cuando webServer es nginx', async () => {
    const config: ProjectConfig = {
      projectName: 'nginx-api',
      phpVersion: '8.3',
      database: 'mysql',
      includeCaddy: true,
      webServer: 'nginx',
      includeUserContext: false,
      phpExtensions: [],
    };

    await generateProject(config);

    const projectDir = path.join(tempDir, 'nginx-api');
    const dockerCompose = await fs.readFile(path.join(projectDir, 'docker-compose.yml'), 'utf8');
    const dockerfile = await fs.readFile(path.join(projectDir, 'docker/Dockerfile'), 'utf8');
    const caddyfile = await fs.readFile(path.join(projectDir, 'Caddyfile'), 'utf8');

    expect(dockerCompose).toContain('nginx-api-nginx:');
    expect(dockerCompose).toContain('nginx:alpine');
    const appSection = dockerCompose.split('nginx-api-nginx:')[0] ?? '';
    expect(appSection).toContain('expose:');
    expect(appSection).not.toContain("1000:80");
    expect(await fs.pathExists(path.join(projectDir, 'docker/nginx/default.conf'))).toBe(true);
    expect(dockerfile).toContain('php:8.3-fpm');
    expect(dockerfile).not.toContain('default.conf');
    expect(caddyfile).toContain('reverse_proxy nginx-api-nginx:80');

    const nginxConf = await fs.readFile(path.join(projectDir, 'docker/nginx/default.conf'), 'utf8');
    expect(nginxConf).toContain('fastcgi_pass nginx-api-app:9000');
  });
});
