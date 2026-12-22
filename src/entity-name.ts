import { confirm, input } from '@inquirer/prompts';
import { toPascalCase } from './naming.js';

const COMMON_ENTITY_NAMES = [
  'Account',
  'Address',
  'Brand',
  'Cart',
  'Category',
  'Comment',
  'Company',
  'Customer',
  'Department',
  'Document',
  'Employee',
  'Event',
  'File',
  'Image',
  'Invoice',
  'LineItem',
  'Message',
  'Notification',
  'Order',
  'Payment',
  'Permission',
  'Product',
  'Project',
  'Role',
  'Session',
  'Shipment',
  'Stock',
  'Supplier',
  'Tag',
  'Task',
  'Token',
  'User',
  'Warehouse',
];

function levenshtein(a: string, b: string): number {
  const matrix = Array.from({ length: b.length + 1 }, (_, row) =>
    Array.from({ length: a.length + 1 }, (_, col) => (row === 0 ? col : col === 0 ? row : 0)),
  );

  for (let row = 1; row <= b.length; row += 1) {
    for (let col = 1; col <= a.length; col += 1) {
      const cost = a[col - 1] === b[row - 1] ? 0 : 1;
      matrix[row]![col] = Math.min(
        matrix[row - 1]![col]! + 1,
        matrix[row]![col - 1]! + 1,
        matrix[row - 1]![col - 1]! + cost,
      );
    }
  }

  return matrix[b.length]![a.length]!;
}

function isLikelyTypo(name: string, candidate: string): boolean {
  if (name === candidate) {
    return false;
  }

  const distance = levenshtein(name.toLowerCase(), candidate.toLowerCase());
  const maxLength = Math.max(name.length, candidate.length);

  if (distance === 1) {
    return true;
  }

  if (distance === 2 && maxLength >= 4) {
    return distance / maxLength <= 0.5;
  }

  return false;
}

export function findLikelyEntityNameTypo(name: string, extraCandidates: string[] = []): string | null {
  const candidates = [...new Set([...COMMON_ENTITY_NAMES, ...extraCandidates])];

  if (candidates.includes(name)) {
    return null;
  }

  let best: { candidate: string; distance: number } | null = null;

  for (const candidate of candidates) {
    if (!isLikelyTypo(name, candidate)) {
      continue;
    }

    const distance = levenshtein(name.toLowerCase(), candidate.toLowerCase());
    if (!best || distance < best.distance) {
      best = { candidate, distance };
    }
  }

  return best?.candidate ?? null;
}

export async function resolveEntityName(
  rawEntityName: string | undefined,
  extraCandidates: string[] = [],
): Promise<string> {
  let raw = rawEntityName?.trim();

  while (true) {
    if (!raw) {
      raw = await input({
        message: 'Nombre de la entidad (PascalCase):',
        validate: (value) => (value.trim() ? true : 'Indica un nombre, por ejemplo Product'),
      });
    }

    const normalized = toPascalCase(raw);
    if (!normalized) {
      console.log('   Nombre inválido. Usa letras y números, por ejemplo Product.\n');
      raw = undefined;
      continue;
    }

    const likelyTypo = findLikelyEntityNameTypo(normalized, extraCandidates);
    if (!likelyTypo) {
      return normalized;
    }

    const useSuggestion = await confirm({
      message: `¿Quisiste decir "${likelyTypo}" en lugar de "${normalized}"?`,
      default: true,
    });

    if (useSuggestion) {
      return likelyTypo;
    }

    const keepOriginal = await confirm({
      message: `¿Usar "${normalized}" tal cual?`,
      default: false,
    });

    if (keepOriginal) {
      return normalized;
    }

    console.log('   Vuelve a indicar el nombre.\n');
    raw = undefined;
  }
}
