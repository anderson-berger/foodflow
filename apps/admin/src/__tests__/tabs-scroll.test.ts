// Rolagem das abas que não cabem (correção do celular, spec 009c).
import { describe, expect, it } from 'vitest';
import { edgeFade, scrollToCenter } from '../components/ui/tabs-scroll';

describe('edgeFade', () => {
  it('tudo cabe: nenhuma borda esmaece', () => {
    expect(edgeFade(0, 400, 400)).toEqual({ start: false, end: false });
  });

  it('no começo, só o fim esmaece', () => {
    expect(edgeFade(0, 300, 500)).toEqual({ start: false, end: true });
  });

  it('no meio, as duas bordas esmaecem', () => {
    expect(edgeFade(100, 300, 500)).toEqual({ start: true, end: true });
  });

  it('no fim, só o começo esmaece, com folga de arredondamento', () => {
    expect(edgeFade(199.5, 300, 500)).toEqual({ start: true, end: false });
  });
});

describe('scrollToCenter', () => {
  it('centraliza a aba do meio', () => {
    expect(scrollToCenter(300, 100, 300, 800)).toBe(200);
  });

  it('não passa do começo', () => {
    expect(scrollToCenter(10, 100, 300, 800)).toBe(0);
  });

  it('não passa do fim', () => {
    expect(scrollToCenter(750, 50, 300, 800)).toBe(500);
  });

  it('tudo cabe: fica em 0', () => {
    expect(scrollToCenter(200, 100, 400, 400)).toBe(0);
  });
});
