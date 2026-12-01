// O version das entradas não pode estourar o integer do banco ao ser incrementado.
import { describe, expect, it } from 'vitest';
import {
  PutPizzaSettingsInput,
  UpdateOptionGroupInput,
  UpdateOptionItemInput,
  UpdatePizzaFlavorInput,
  UpdatePizzaSizeInput,
  UpdatePriceTierInput,
  UpdateUnitInput,
} from '../src/index.js';

/** O maior integer do Postgres menos 1: a gravação soma 1. */
const MAX = 2_147_483_646;

const settings = {
  pricingRule: 'highest',
  fractionOptionPricing: 'full',
  allowMixedCategories: true,
};

describe.each([
  ['UpdateUnitInput', UpdateUnitInput, { name: 'Matriz' }],
  ['UpdatePizzaSizeInput', UpdatePizzaSizeInput, { name: 'Média' }],
  ['UpdatePriceTierInput', UpdatePriceTierInput, { name: 'Nova' }],
  ['UpdatePizzaFlavorInput', UpdatePizzaFlavorInput, { name: 'Nova' }],
  ['UpdateOptionGroupInput', UpdateOptionGroupInput, { name: 'Nova' }],
  ['UpdateOptionItemInput', UpdateOptionItemInput, { name: 'Nova' }],
  ['PutPizzaSettingsInput', PutPizzaSettingsInput, settings],
])('%s', (_, schema, body) => {
  it('aceita o teto e recusa acima dele', () => {
    expect(schema.safeParse({ ...body, version: MAX }).success).toBe(true);
    expect(schema.safeParse({ ...body, version: MAX + 1 }).success).toBe(false);
  });
});
