import { describe, expect, it } from 'vitest';
import { elapsedText } from '../modules/orders/elapsed-text';

describe('elapsedText', () => {
  it('minutos, horas e dias', () => {
    expect(elapsedText(0)).toBe('agora');
    expect(elapsedText(1)).toBe('há 1 min');
    expect(elapsedText(59)).toBe('há 59 min');
    expect(elapsedText(60)).toBe('há 1 h');
    expect(elapsedText(23 * 60)).toBe('há 23 h');
    expect(elapsedText(24 * 60)).toBe('há 1 dia');
    expect(elapsedText(48 * 60)).toBe('há 2 dias');
    expect(elapsedText(7692)).toBe('há 5 dias');
  });
});
