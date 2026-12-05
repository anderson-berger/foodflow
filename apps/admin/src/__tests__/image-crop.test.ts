// Corte e checagem da imagem (spec 007, V8).
import { describe, expect, it } from 'vitest';
import { cropRect } from '../images/crop';
import { checkInputFile, INPUT_MAX_BYTES } from '../images/prepare-image';

describe('cropRect', () => {
  it('A1: o maior retângulo da proporção, no centro', () => {
    expect(cropRect(4000, 3000, 1)).toEqual({ x: 500, y: 0, width: 3000, height: 3000 });
    expect(cropRect(4000, 3000, 8 / 3)).toEqual({ x: 0, y: 750, width: 4000, height: 1500 });
    expect(cropRect(600, 1600, 8 / 3)).toEqual({ x: 0, y: 687, width: 600, height: 225 });
    expect(cropRect(800, 800, 1)).toEqual({ x: 0, y: 0, width: 800, height: 800 });
  });
});

describe('checkInputFile', () => {
  it('A2: 15 MB exatos passam; 15 MB + 1 byte dá erro', () => {
    expect(() => checkInputFile({ size: INPUT_MAX_BYTES })).not.toThrow();
    expect(() => checkInputFile({ size: INPUT_MAX_BYTES + 1 })).toThrow(
      'A imagem passa de 15 MB. Envie uma menor.',
    );
  });
});
