// O version das entradas não pode estourar o integer do banco ao ser incrementado.
import { describe, expect, it } from 'vitest';
import {
  UpdateGridInput,
  UpdateMenuOptionGroupInput,
  UpdateMenuOptionItemInput,
  UpdateMenuProductInput,
  UpdateSizeInput,
  UpdateTierInput,
  UpdateUnitInput,
} from '../src/index.js';

/** O maior integer do Postgres menos 1: a gravação soma 1. */
const MAX = 2_147_483_646;

describe.each([
  ['UpdateUnitInput', UpdateUnitInput, { name: 'Matriz' }],
  ['UpdateGridInput', UpdateGridInput, { name: 'Nova' }],
  ['UpdateSizeInput', UpdateSizeInput, { name: 'Média' }],
  ['UpdateTierInput', UpdateTierInput, { name: 'Nova' }],
  ['UpdateMenuProductInput', UpdateMenuProductInput, { name: 'Nova' }],
  ['UpdateMenuOptionGroupInput', UpdateMenuOptionGroupInput, { name: 'Nova' }],
  ['UpdateMenuOptionItemInput', UpdateMenuOptionItemInput, { name: 'Nova' }],
])('%s', (_, schema, body) => {
  it('aceita o teto e recusa acima dele', () => {
    expect(schema.safeParse({ ...body, version: MAX }).success).toBe(true);
    expect(schema.safeParse({ ...body, version: MAX + 1 }).success).toBe(false);
  });
});
