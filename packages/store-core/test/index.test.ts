import { expect, it } from 'vitest';
import * as core from '../src/index.js';

it('ainda não exporta nada', () => {
  expect(Object.keys(core)).toEqual([]);
});
