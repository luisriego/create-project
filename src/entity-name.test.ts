import { describe, expect, it } from 'vitest';
import { findLikelyEntityNameTypo } from './entity-name.js';

describe('findLikelyEntityNameTypo', () => {
  it('no sugiere corrección para nombres correctos', () => {
    expect(findLikelyEntityNameTypo('Product')).toBeNull();
    expect(findLikelyEntityNameTypo('Category')).toBeNull();
    expect(findLikelyEntityNameTypo('OrderItem')).toBeNull();
  });

  it('detecta typos cercanos', () => {
    expect(findLikelyEntityNameTypo('Poduct')).toBe('Product');
    expect(findLikelyEntityNameTypo('Crategory')).toBe('Category');
    expect(findLikelyEntityNameTypo('Usre')).toBe('User');
  });

  it('prioriza entidades existentes del proyecto', () => {
    expect(findLikelyEntityNameTypo('OrderIten', ['OrderItem'])).toBe('OrderItem');
  });
});
