// Cenários dos testes de Unidades. Cada teste cria os próprios tenants.
import type { DB } from '@foodflow/db';
import type { Selectable } from 'kysely';
import {
  addMembership,
  createAccount,
  createTenant,
  createUnitRaw,
} from '../../../../test/factories.js';
import { fakeClock } from '../../../../test/http.js';
import { authApp, createLogin } from '../../../platform/auth/__tests__/helpers.js';
import { getDb } from '../../../platform/db/kysely.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';
import type { ServiceContext } from '../../../platform/http/service-context.js';

type Role = ServiceContext['role'];

/** Liga uma membership a unidades (o escopo de quem não é dono). */
export async function grantUnits(tenantId: string, membershipId: string, unitIds: string[]) {
  if (unitIds.length === 0) return;
  await withTenant({ tenantId, accountId: null }, (tx) =>
    tx
      .insertInto('membershipUnits')
      .values(unitIds.map((unitId) => ({ tenantId, membershipId, unitId })))
      .execute(),
  );
}

/** ServiceContext de um dono, para chamar o service direto. */
export async function ownerContext(): Promise<ServiceContext> {
  const tenantId = (await createTenant()).id;
  const accountId = (await createAccount()).id;
  const membershipId = await addMembership(tenantId, accountId, 'owner');
  return {
    tenantId,
    accountId,
    membershipId,
    role: 'owner',
    unitScope: 'all',
    clock: fakeClock(),
  };
}

type App = ReturnType<typeof authApp>;

/** Cria um membro do tenant e devolve o cookie da sessão dele. */
export async function signInMember(
  app: App,
  tenantId: string,
  role: Role,
  unitIds: string[] = [],
): Promise<string> {
  const account = await createLogin();
  const membershipId = await addMembership(tenantId, account.id, role);
  await grantUnits(tenantId, membershipId, unitIds);
  return app.signIn(account.email);
}

export async function tenantWithUnit(name = 'Matriz') {
  const tenantId = (await createTenant()).id;
  return { tenantId, unitId: await createUnitRaw(tenantId, name) };
}

/** Um turno de 24 h (opens_at = closes_at = 0) nos 7 dias: a unidade fica aberta pelo horário. */
export async function openAllWeek(tenantId: string, unitId: string): Promise<void> {
  await withTenant({ tenantId, accountId: null }, (tx) =>
    tx
      .insertInto('unitShifts')
      .values(
        [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
          id: newId(),
          tenantId,
          unitId,
          weekday,
          opensAt: 0,
          closesAt: 0,
        })),
      )
      .execute(),
  );
}

export const unitRow = (tenantId: string, unitId: string) =>
  withTenant({ tenantId, accountId: null }, (tx) =>
    tx.selectFrom('units').selectAll().where('id', '=', unitId).executeTakeFirstOrThrow(),
  );

export const eventsOf = (unitId: string): Promise<Selectable<DB['outboxEvents']>[]> =>
  getDb()
    .selectFrom('outboxEvents')
    .selectAll()
    .where('aggregateId', '=', unitId)
    .orderBy('id')
    .execute();

/** As rotas do funcionamento (spec 005) têm a própria matriz, em units.operation.routes.test.ts. */
export const OPERATION_SUFFIXES = [
  '/operation',
  '/shifts',
  '/settings',
  '/neighborhoods',
  '/neighborhoods/:neighborhoodId',
  '/neighborhoods/order',
  '/neighborhoods/official',
  '/pix-preview',
];
