// Contraste das combinações dos componentes, lido do tokens.css (loja/componentes-base, B12).
import { contrastRatio } from '@foodflow/store-core';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../../css/tokens.css'), 'utf8');
const color = (name: string) => {
  const match = new RegExp(`--ff-${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  if (!match) throw new Error(`Token --ff-${name} não encontrado`);
  return match[1]!.toUpperCase();
};

const TEXT: [string, string][] = [
  ['surface', 'paprika'],
  ['surface', 'info'],
  ['ink', 'saffron'],
  ['success', 'success-soft'],
  ['error', 'error-soft'],
  ['ink-2', 'surface-sunken'],
  ['error', 'surface'],
  ['ink-2', 'surface'],
  ['paprika-strong', 'paprika-soft'],
];

describe('contraste dos tokens', () => {
  it.each(TEXT)('%s sobre %s passa de 4,5:1', (a, b) => {
    expect(contrastRatio(color(a), color(b))).toBeGreaterThanOrEqual(4.5);
  });

  it('a borda de campo sobre a superfície passa de 3:1', () => {
    expect(contrastRatio(color('field-border'), color('surface'))).toBeGreaterThanOrEqual(3);
  });
});
