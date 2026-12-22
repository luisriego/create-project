import { describe, expect, it } from 'vitest';
import { resolveOllamaConfig, DEFAULT_OLLAMA_MODEL } from './entity-ollama-config.js';
import { parseSuggestionResponse, buildSuggestionPrompt } from './entity-suggestions.js';

describe('resolveOllamaConfig', () => {
  it('usa qwen2.5-coder:7b por defecto', () => {
    const previous = process.env.CREATE_PROJECT_OLLAMA_MODEL;
    delete process.env.CREATE_PROJECT_OLLAMA_MODEL;

    expect(resolveOllamaConfig().model).toBe(DEFAULT_OLLAMA_MODEL);

    if (previous) {
      process.env.CREATE_PROJECT_OLLAMA_MODEL = previous;
    }
  });

  it('prioriza flag sobre env', () => {
    process.env.CREATE_PROJECT_OLLAMA_MODEL = 'from-env';
    expect(resolveOllamaConfig({ ollamaModel: 'qwen3.6:35b-a3b' }).model).toBe('qwen3.6:35b-a3b');
    delete process.env.CREATE_PROJECT_OLLAMA_MODEL;
  });
});

describe('parseSuggestionResponse', () => {
  it('parsea campos válidos para Product', () => {
    const raw = JSON.stringify({
      fields: [
        { name: 'name', type: 'string', nullable: false, length: 100 },
        { name: 'sku', type: 'string', nullable: false, length: 32 },
        { name: 'categoryid', type: 'string', nullable: false, length: 36 },
        { name: 'id', type: 'string', nullable: false, length: 36 },
        { name: '123bad', type: 'string', nullable: false, length: 10 },
      ],
    });

    const fields = parseSuggestionResponse(raw, 'Product');
    expect(fields).toEqual([
      { name: 'name', type: 'string', nullable: false, length: 100 },
      { name: 'sku', type: 'string', nullable: false, length: 32 },
      { name: 'categoryId', type: 'string', nullable: false, length: 36 },
    ]);
  });

  it('omite campos de auditoría que el generador ya incluye', () => {
    const raw = JSON.stringify({
      fields: [
        { name: 'sku', type: 'string', nullable: false, length: 32 },
        { name: 'createdAt', type: 'datetime', nullable: false },
        { name: 'updatedAt', type: 'datetime', nullable: true },
        { name: 'isActive', type: 'bool', nullable: false },
      ],
    });

    expect(parseSuggestionResponse(raw, 'Product').map((field) => field.name)).toEqual(['sku']);
  });

  it('extrae JSON embebido en texto', () => {
    const raw = `Here is the answer:\n{"fields":[{"name":"price","type":"float","nullable":false}]}\nThanks`;
    expect(parseSuggestionResponse(raw, 'Product')).toEqual([
      { name: 'price', type: 'float', nullable: false },
    ]);
  });

  it('devuelve vacío con JSON inválido', () => {
    expect(parseSuggestionResponse('not json', 'Product')).toEqual([]);
  });
});

describe('buildSuggestionPrompt', () => {
  it('incluye el nombre de entidad', () => {
    expect(buildSuggestionPrompt('Invoice')).toContain('Invoice');
  });

  it('prioriza tipos de dominio sobre CRUD genérico', () => {
    const prompt = buildSuggestionPrompt('Product');
    expect(prompt).toContain('unitPriceCents');
    expect(prompt).toContain('Never float for currency');
  });

  it('indica a Ollama que no sugiera campos de auditoría inyectados por el generador', () => {
    const prompt = buildSuggestionPrompt('Product');

    expect(prompt).toContain('do NOT suggest them in JSON');
    expect(prompt).toContain('isActive');
    expect(prompt).toContain('createdAt');
    expect(prompt).toContain('updatedAt');
    expect(prompt).toContain('Do not include id, isActive, createdAt, or updatedAt');
    expect(prompt).not.toContain('datetime for createdAt, updatedAt, publishedAt');
  });
});
