import { describe, expect, it } from 'vitest';
import { DUMMY_HASH, PARAMS, password } from '../password.js';

const PLAIN = 'senha-bem-grande';
const parts = (hash: string) => hash.split('$');
const withPart = (hash: string, index: number, value: string) =>
  parts(hash).with(index, value).join('$');

describe('password', () => {
  it('hash e verify de ida e volta, no formato com os parâmetros', async () => {
    const hash = await password.hash(PLAIN);
    expect(parts(hash).slice(0, 4)).toEqual(['scrypt', '131072', '8', '1']);
    expect(Buffer.from(parts(hash)[4]!, 'base64')).toHaveLength(16);
    expect(Buffer.from(parts(hash)[5]!, 'base64')).toHaveLength(32);
    await expect(password.verify(PLAIN, hash)).resolves.toBe(true);
    await expect(password.verify('outra-senha-qualquer', hash)).resolves.toBe(false);
    expect(password.needsRehash(hash)).toBe(false);
  });

  it('usa um sal novo a cada hash', async () => {
    expect(await password.hash(PLAIN)).not.toBe(await password.hash(PLAIN));
  });

  it('recusa senha com menos de 10 caracteres e aceita com 10', async () => {
    await expect(password.hash('123456789')).rejects.toThrow('pelo menos 10');
    await expect(password.hash('1234567890')).resolves.toBeDefined();
  });

  it('verify com hash nulo devolve false', async () => {
    await expect(password.verify(PLAIN, null)).resolves.toBe(false);
  });

  it('DUMMY_HASH tem os parâmetros atuais e o formato válido', () => {
    expect(parts(DUMMY_HASH).slice(1, 4)).toEqual([
      String(PARAMS.N),
      String(PARAMS.r),
      String(PARAMS.p),
    ]);
    // Um formato inválido faria o verify responder na hora, sem rodar o scrypt.
    expect(password.needsRehash(DUMMY_HASH)).toBe(false);
  });

  it.each([
    ['N', 1, '65536'],
    ['r', 2, '4'],
    ['p', 3, '0'],
  ])('needsRehash detecta %s menor', (_name, index, value) => {
    expect(password.needsRehash(withPart(DUMMY_HASH, index, value))).toBe(true);
  });

  it.each([
    ['texto qualquer', 'sem-senha'],
    ['chave vazia', withPart(DUMMY_HASH, 5, '')],
    ['chave truncada', withPart(DUMMY_HASH, 5, 'AAAA')],
  ])('hash inválido (%s) nunca confere', async (_name, hash) => {
    await expect(password.verify(PLAIN, hash)).resolves.toBe(false);
    expect(password.needsRehash(hash)).toBe(true);
  });
});
