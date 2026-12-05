// Trava da foto (spec 007): G1 e G2.
import { describe, expect, it } from 'vitest';
import { photoLock } from '../images/photo-lock';

describe('photoLock', () => {
  it('G1: criando, a mensagem de criar (produto e sabor)', () => {
    expect(photoLock({ creating: true, dirty: false, noun: 'produto' })).toBe(
      'Salve o produto para enviar a foto.',
    );
    expect(photoLock({ creating: true, dirty: false, noun: 'sabor' })).toBe(
      'Salve o sabor para enviar a foto.',
    );
  });

  it('G1: com alteração pendente, a mensagem de salvar antes', () => {
    expect(photoLock({ creating: false, dirty: true, noun: 'produto' })).toBe(
      'Salve as alterações antes de trocar a foto.',
    );
  });

  it('G1: limpo, sem trava', () => {
    expect(photoLock({ creating: false, dirty: false, noun: 'sabor' })).toBeNull();
  });

  it('G2: criando e com alteração, vale a de criar', () => {
    expect(photoLock({ creating: true, dirty: true, noun: 'produto' })).toBe(
      'Salve o produto para enviar a foto.',
    );
  });
});
