import { describe, expect, it } from 'vitest';
import { getPhpExtensionChoices, resolvePhpExtensions, formatPhpExtensionsSummary } from './php-extensions.js';

describe('resolvePhpExtensions', () => {
  it('devuelve plan vacío sin selección', () => {
    const plan = resolvePhpExtensions([]);

    expect(plan.aptPackages).toEqual([]);
    expect(plan.dockerExtInstall).toEqual([]);
    expect(plan.peclExtensions).toEqual([]);
    expect(plan.composerExtensions).toEqual([]);
  });

  it('resuelve GD con dependencias apt y configure', () => {
    const plan = resolvePhpExtensions(['gd']);

    expect(plan.aptPackages).toContain('libpng-dev');
    expect(plan.configureCommands).toContain(
      'docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp',
    );
    expect(plan.dockerExtInstall).toEqual(['gd']);
    expect(plan.composerExtensions).toEqual(['ext-gd']);
  });

  it('resuelve imagick vía pecl', () => {
    const plan = resolvePhpExtensions(['imagick']);

    expect(plan.aptPackages).toContain('libmagickwand-dev');
    expect(plan.peclExtensions).toEqual(['imagick']);
    expect(plan.composerExtensions).toEqual(['ext-imagick']);
  });

  it('deduplica paquetes apt con varias extensiones', () => {
    const plan = resolvePhpExtensions(['gd', 'intl', 'redis']);

    expect(plan.aptPackages).toEqual([
      'libfreetype6-dev',
      'libicu-dev',
      'libjpeg62-turbo-dev',
      'libpng-dev',
      'libwebp-dev',
    ]);
    expect(plan.dockerExtInstall).toEqual(['gd', 'intl']);
    expect(plan.peclExtensions).toEqual(['redis']);
  });

  it('expone choices para el CLI', () => {
    const choices = getPhpExtensionChoices();

    expect(choices.some((c) => c.value === 'gd')).toBe(true);
    expect(choices.some((c) => c.name.includes('Imagick'))).toBe(true);
  });

  it('formatea resumen legible para el usuario', () => {
    expect(formatPhpExtensionsSummary([], 'pdo_mysql')).toContain('pdo_mysql');
    expect(formatPhpExtensionsSummary([], 'pdo_pgsql')).toContain('pdo_pgsql');
    expect(formatPhpExtensionsSummary(['gd', 'redis'], 'pdo_mysql')).toBe('GD, Redis (+ base: zip, pdo_mysql, xdebug)');
  });
});
