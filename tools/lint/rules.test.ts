import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const eslint = new ESLint({ cwd: repoRoot });

// O lint tipado exige um arquivo que exista no projeto; o conteúdo é o do teste.
async function violations(file: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath: join(repoRoot, file) });
  expect(result!.messages.filter((m) => m.fatal)).toEqual([]);
  return result!.messages.filter((m) => m.ruleId === 'no-restricted-syntax');
}

const casts = [
  'declare const x: unknown; export const tx = x as TenantTx;',
  'declare const x: unknown; export const tx = x as unknown as AccountTx;',
  'declare const x: unknown; export const tx = <TenantTx>x;',
];

describe('conversão para TenantTx e AccountTx', () => {
  it.each(casts)('é barrada fora das fábricas: %s', async (code) => {
    expect(await violations('apps/api/src/app.ts', code)).toHaveLength(1);
  });

  it.each([
    'apps/api/src/platform/db/with-tenant.ts',
    'apps/api/src/platform/db/with-account.ts',
    'apps/api/src/platform/outbox/tenant-tx.ts',
  ])('é permitida em %s', async (file) => {
    expect(await violations(file, casts[0]!)).toEqual([]);
  });
});
