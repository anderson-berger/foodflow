// Hash de senha com o scrypt do node:crypto, sem dependência nativa (spec 000, 7.4).
// Formato: scrypt$N$r$p$sal_b64$hash_b64
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

export const PARAMS = { N: 2 ** 17, r: 8, p: 1 } as const;
export const MIN_PASSWORD_LENGTH = 10;

const SALT_BYTES = 16;
const KEY_BYTES = 32;
const MAX_MEMORY = 256 * 1024 * 1024;

/**
 * Verificado quando a conta não existe, para o tempo de resposta não revelar isso.
 * Gerado com os parâmetros atuais; um teste falha se PARAMS mudar sem ele.
 */
export const DUMMY_HASH =
  'scrypt$131072$8$1$4hlH40gYFlvRMVTldnPGYw==$cHSRMu0ENbQjIJDY6wsdVTE3Z+72KN/VMB3GuIJaYDE=';

// 16 bytes dão 24 caracteres em base64; 32 bytes dão 44. O tamanho fixo impede que um
// hash corrompido, com a chave vazia, aceite qualquer senha.
const FORMAT = /^scrypt\$(\d+)\$(\d+)\$(\d+)\$([A-Za-z0-9+/]{22}==)\$([A-Za-z0-9+/]{43}=)$/;

function parse(hash: string) {
  const match = FORMAT.exec(hash);
  if (!match) return undefined;
  const [, N, r, p, salt, key] = match as unknown as [string, ...string[]];
  return {
    N: Number(N),
    r: Number(r),
    p: Number(p),
    salt: Buffer.from(salt!, 'base64'),
    key: Buffer.from(key!, 'base64'),
  };
}

function derive(plain: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(plain, salt, KEY_BYTES, { ...options, maxmem: MAX_MEMORY }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

async function encode(plain: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(plain, salt, PARAMS);
  const { N, r, p } = PARAMS;
  return ['scrypt', N, r, p, salt.toString('base64'), key.toString('base64')].join('$');
}

async function matches(plain: string, hash: string): Promise<boolean> {
  const parsed = parse(hash);
  if (!parsed) return false;
  const { N, r, p, salt, key } = parsed;
  return timingSafeEqual(await derive(plain, salt, { N, r, p }), key);
}

// Um objeto, e não funções soltas: o teste A3j espia password.verify (em ESM, só assim).
export const password = {
  async hash(plain: string): Promise<string> {
    if (plain.length < MIN_PASSWORD_LENGTH) {
      throw new Error(`A senha precisa de pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
    }
    return encode(plain);
  },

  /**
   * Regrava o hash de uma senha que acabou de conferir. Não exige o tamanho mínimo:
   * se ele aumentar, o login de uma conta antiga não pode passar a falhar.
   */
  rehash(plain: string): Promise<string> {
    return encode(plain);
  },

  /** Com `hash` nulo (conta inexistente), gasta o mesmo tempo e devolve false. */
  async verify(plain: string, hash: string | null): Promise<boolean> {
    if (hash === null) {
      await matches(plain, DUMMY_HASH);
      return false;
    }
    return matches(plain, hash);
  },

  needsRehash(hash: string): boolean {
    const parsed = parse(hash);
    if (!parsed) return true;
    return parsed.N < PARAMS.N || parsed.r < PARAMS.r || parsed.p < PARAMS.p;
  },
};
