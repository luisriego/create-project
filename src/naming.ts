export function toPascalCase(value: string): string {
  return value
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join('');
}

export function toCamelCase(value: string): string {
  const pascal = toPascalCase(value);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

const PROPERTY_TOKENS = [
  'description',
  'published',
  'updated',
  'created',
  'manufacturer',
  'category',
  'quantity',
  'dimensions',
  'weight',
  'address',
  'barcode',
  'status',
  'phone',
  'email',
  'price',
  'stock',
  'slug',
  'name',
  'unit',
  'sku',
  'code',
  'type',
  'amount',
  'total',
  'count',
  'cents',
  'level',
  'image',
  'title',
  'label',
  'value',
  'number',
  'reference',
  'notes',
  'comment',
  'product',
  'order',
  'parent',
  'child',
];

const PROPERTY_SUFFIXES = ['id', 'at', 'by', 'to', 'in', 'on', 'of', 'or'];

/** Repara nombres planos del LLM (categoryid → categoryId, createdat → createdAt). */
export function normalizePropertyName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return trimmed;
  }

  if (/[a-z][A-Z]/.test(trimmed)) {
    return trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
  }

  let remaining = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!remaining) {
    return toCamelCase(trimmed);
  }

  const parts: string[] = [];

  for (const prefix of ['should', 'has', 'can', 'is']) {
    if (remaining.startsWith(prefix) && remaining.length > prefix.length) {
      parts.push(prefix);
      remaining = remaining.slice(prefix.length);
      break;
    }
  }

  const vocabulary = [...PROPERTY_TOKENS, ...PROPERTY_SUFFIXES].sort((a, b) => b.length - a.length);

  while (remaining.length > 0) {
    let matched = false;
    for (const token of vocabulary) {
      if (remaining.startsWith(token)) {
        parts.push(token);
        remaining = remaining.slice(token.length);
        matched = true;
        break;
      }
    }
    if (!matched) {
      parts.push(remaining);
      break;
    }
  }

  if (parts.length === 0) {
    return toCamelCase(trimmed);
  }

  return parts
    .map((part, index) => (index === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1)))
    .join('');
}

export function toKebabPlural(value: string): string {
  const words = value
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .split('-')
    .filter(Boolean);

  const last = words[words.length - 1] ?? value.toLowerCase();

  if (last.endsWith('y') && !/[aeiou]y$/i.test(last)) {
    words[words.length - 1] = `${last.slice(0, -1)}ies`;
  } else if (
    last.endsWith('s') ||
    last.endsWith('x') ||
    last.endsWith('z') ||
    last.endsWith('ch') ||
    last.endsWith('sh')
  ) {
    words[words.length - 1] = `${last}es`;
  } else {
    words[words.length - 1] = `${last}s`;
  }

  return words.join('-');
}
