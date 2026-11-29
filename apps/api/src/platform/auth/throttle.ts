// Limite de tentativas de login: a tentativa é cobrada antes de verificar a senha (spec 000, 7.4).
import { createHash } from 'node:crypto';
import { getDb } from '../db/kysely.js';
import { AppError } from '../http/errors.js';
import { throttleRepo, type Charge } from './throttle.repo.js';

export const LIMITS = {
  emailIp: { limit: 5, windowSeconds: 15 * 60 },
  email: { limit: 30, windowSeconds: 60 * 60 },
  ip: { limit: 50, windowSeconds: 60 * 60 },
} as const;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/** E-mail e IP chegam normalizados. A chave nunca contém o e-mail em claro. */
export function throttleKeys(email: string, ip: string) {
  return {
    emailIp: `email_ip:${sha256(`${email}|${ip}`)}`,
    email: `email:${sha256(email)}`,
    ip: `ip:${ip}`,
  };
}

// Toda transação trava as linhas na mesma ordem, para duas não se travarem. A comparação
// é por código de caractere, que não depende do idioma do ambiente.
const byKey = <T extends { key: string }>(a: T, b: T) => (a.key < b.key ? -1 : 1);

export const throttle = {
  /** Cobra as três chaves, ou nenhuma: se uma estourou, desfaz e lança 429. */
  async reserve(email: string, ip: string, now: Date): Promise<void> {
    const keys = throttleKeys(email, ip);
    const charges: Charge[] = [
      { key: keys.emailIp, ...LIMITS.emailIp },
      { key: keys.email, ...LIMITS.email },
      { key: keys.ip, ...LIMITS.ip },
    ].sort(byKey);

    await getDb()
      .transaction()
      .execute(async (trx) => {
        for (const charge of charges) {
          // A exceção faz o ROLLBACK, e o 429 não conta como tentativa.
          if (!(await throttleRepo.reserve(charge, now, trx))) {
            throw new AppError('too_many_attempts');
          }
        }
      });
  },

  /** Login certo não consome cota: estorna `email` e `ip` e apaga `email_ip`. */
  async refundOnSuccess(email: string, ip: string): Promise<void> {
    const keys = throttleKeys(email, ip);
    const steps = [
      { key: keys.emailIp, run: throttleRepo.remove },
      { key: keys.email, run: throttleRepo.refundOnSuccess },
      { key: keys.ip, run: throttleRepo.refundOnSuccess },
    ].sort(byKey);

    await getDb()
      .transaction()
      .execute(async (trx) => {
        for (const { key, run } of steps) await run(key, trx);
      });
  },

  cleanupExpired(now: Date): Promise<void> {
    const longest = Math.max(...Object.values(LIMITS).map((l) => l.windowSeconds));
    return throttleRepo.cleanupExpired(now, longest);
  },
};
