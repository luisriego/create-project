import path from 'node:path';
import os from 'node:os';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { detectProjectRoot } from './project-detector.js';

describe('detectProjectRoot', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'detect-root-'));
    await fs.writeJson(path.join(tempDir, 'composer.json'), {
      autoload: { 'psr-4': { 'App\\': 'src/' } },
    });
    await fs.ensureDir(path.join(tempDir, 'config'));
    await fs.writeFile(path.join(tempDir, 'config', 'services.yaml'), 'services: {}');
    await fs.ensureDir(path.join(tempDir, 'src'));
  });

  afterEach(async () => {
    await fs.remove(tempDir);
  });

  it('reconoce la clave PSR-4 "App\\\\" de composer.json', async () => {
    await expect(detectProjectRoot(tempDir)).resolves.toBe(tempDir);
  });

  it('falla si falta el namespace App en autoload', async () => {
    await fs.writeJson(path.join(tempDir, 'composer.json'), {
      autoload: { 'psr-4': { 'Vendor\\': 'src/' } },
    });

    await expect(detectProjectRoot(tempDir)).rejects.toThrow('App\\\\');
  });
});
