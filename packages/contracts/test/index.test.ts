import { expect, it } from 'vitest';
import * as contracts from '../src/index.js';

it('o pacote de contratos pode ser importado', () => {
  expect(contracts).toBeDefined();
});
