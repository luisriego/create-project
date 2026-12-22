#!/usr/bin/env node
/**
 * Launcher del CLI.
 * Usa dist/ compilado si existe; si no, tsx del propio paquete (ruta absoluta).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(__dirname, '..');
const distEntry = path.join(packageRoot, 'dist/index.js');
const srcEntry = path.join(packageRoot, 'src/index.ts');
const tsxBin = path.join(packageRoot, 'node_modules/.bin/tsx');
const args = process.argv.slice(2);

let command;
let commandArgs;

if (fs.existsSync(distEntry)) {
  command = process.execPath;
  commandArgs = [distEntry, ...args];
} else if (fs.existsSync(tsxBin)) {
  command = tsxBin;
  commandArgs = [srcEntry, ...args];
} else {
  console.error(
    '❌ No se encontró dist/index.js ni tsx.\n' +
      '   Ejecuta: npm install && npm run build',
  );
  process.exit(1);
}

const result = spawnSync(command, commandArgs, {
  stdio: 'inherit',
  cwd: process.cwd(),
  env: process.env,
});

process.exit(result.status ?? 1);
