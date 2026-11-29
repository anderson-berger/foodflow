// Comportamento do withTenant além do isolamento (spec 000, 6.1).
import { describe, expect, it } from 'vitest';
import { createTenant } from '../../../../test/factories.js';
import { markTxHasOutboxEvents, outboxPending } from '../../outbox/trigger.js';
import { tenantsRepo } from '../global-repos/tenants.repo.js';
import { getDb } from '../kysely.js';
import { withTenant, type TenantTx } from '../with-tenant.js';

const newScope = async () => ({ tenantId: (await createTenant()).id, accountId: null });

describe('aninhamento falha rápido', () => {
  it.each<[string, (tx: TenantTx) => Promise<unknown>]>([
    ['getDb()', () => getDb().selectFrom('tenants').select('id').limit(1).execute()],
    ['um repositório global', (tx) => tenantsRepo.findById(tx.tenantId)],
    [
      'outro withTenant',
      (tx) => withTenant({ tenantId: tx.tenantId, accountId: null }, () => Promise.resolve()),
    ],
  ])(
    '%s dentro do withTenant → timeout de conexão em menos de 6 s',
    async (_name, nested) => {
      const scope = await newScope();
      const start = performance.now();
      await expect(withTenant(scope, nested)).rejects.toThrow(/timeout/i);
      expect(performance.now() - start).toBeLessThan(6000);
      // O pool continua utilizável.
      await expect(tenantsRepo.findById(scope.tenantId)).resolves.toBeDefined();
    },
    10_000,
  );
});

describe('disparo do worker', () => {
  const inRequest = async (run: () => Promise<unknown>) => {
    const store = { pending: false };
    await outboxPending.run(store, run);
    return store.pending;
  };

  it('marca a requisição só depois do commit', async () => {
    const scope = await newScope();
    const pending = await inRequest(() =>
      withTenant(scope, (tx) => {
        markTxHasOutboxEvents(tx);
        expect(outboxPending.getStore()?.pending).toBe(false);
        return Promise.resolve();
      }),
    );
    expect(pending).toBe(true);
  });

  it('não marca quando a transação não gravou eventos', async () => {
    const scope = await newScope();
    expect(await inRequest(() => withTenant(scope, () => Promise.resolve()))).toBe(false);
  });

  it('não marca quando a transação é desfeita', async () => {
    const scope = await newScope();
    const pending = await inRequest(() =>
      expect(
        withTenant(scope, (tx) => {
          markTxHasOutboxEvents(tx);
          return Promise.reject(new Error('desfaz'));
        }),
      ).rejects.toThrow('desfaz'),
    );
    expect(pending).toBe(false);
  });

  it('fora de uma requisição, não quebra', async () => {
    const scope = await newScope();
    await expect(
      withTenant(scope, (tx) => {
        markTxHasOutboxEvents(tx);
        return Promise.resolve('ok');
      }),
    ).resolves.toBe('ok');
  });
});
