// Nenhuma gravação do admin deixa a loja sem conseguir vender (spec 001, 6.3).
import { OptionGroup } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { withTenant } from '../../../platform/db/with-tenant.js';
import {
  catalogOf,
  errorOf,
  fullCatalogOf,
  orderOf,
  postQuote,
  pricesFor,
  staffSetup,
} from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

function named<T extends { name: string }>(list: T[], name: string): T {
  const found = list.find((entry) => entry.name === name);
  if (!found) throw new Error(`catalog without "${name}"`);
  return found;
}

async function setup() {
  const base = await staffSetup();
  const catalog = await fullCatalogOf(base.tenantId);
  const borda = named(catalog.optionGroups, 'Borda');
  const patchGroup = (id: string, body: object) =>
    base.send('PATCH', `/staff/pizza/option-groups/${id}`, body);
  const patchItem = (name: string, body: object) => {
    const item = named(
      catalog.optionGroups.flatMap((g) => g.items),
      name,
    );
    return base.send('PATCH', `/staff/pizza/option-items/${item.id}`, body);
  };
  const addItem = (groupId: string, name: string) =>
    base.send('POST', `/staff/pizza/option-groups/${groupId}/items`, {
      name,
      prices: pricesFor(catalog.sizes),
    });
  return { ...base, catalog, borda, patchGroup, patchItem, addItem };
}

async function refusal(res: Response) {
  const { status, code, details } = await errorOf(res);
  return { status, code, details };
}

const unsatisfiable = (minSelect: number, activeItems: number) => ({
  status: 422,
  code: 'option_group_unsatisfiable',
  details: [
    { path: 'minSelect', issue: String(minSelect) },
    { path: 'activeItems', issue: String(activeItems) },
  ],
});

const expectOk = async (...responses: Promise<Response>[]) => {
  for (const response of responses) expect((await response).ok).toBe(true);
};

/** A Borda passa a exigir 2 de 3 opções. */
async function bordaWithMinTwo() {
  const base = await setup();
  await expectOk(base.patchGroup(base.borda.id, { version: 1, minSelect: 2, maxSelect: 2 }));
  return base;
}

describe('desativar uma opção', () => {
  it('recusa a que deixaria o grupo abaixo do mínimo, e nada muda', async () => {
    const base = await bordaWithMinTwo();
    await expectOk(base.patchItem('Catupiry', { version: 1, active: false }));
    const before = await fullCatalogOf(base.tenantId);

    const res = await base.patchItem('Cheddar', { version: 1, active: false });

    await expect(refusal(res)).resolves.toEqual(unsatisfiable(2, 1));
    await expect(fullCatalogOf(base.tenantId)).resolves.toEqual(before);
  });

  it('com mínimo 1, desativar todas é permitido: o grupo some e a loja vende', async () => {
    const base = await setup();

    for (const name of ['Sem borda recheada', 'Catupiry', 'Cheddar']) {
      await expectOk(base.patchItem(name, { version: 1, active: false }));
    }

    const catalog = await catalogOf(base.host);
    expect(catalog.optionGroups.map((g) => g.name)).toEqual(['Adicionais']);
    expect((await postQuote(base.host, orderOf(catalog, { options: [] }))).status).toBe(200);
  });
});

describe('subir o mínimo', () => {
  it('recusa um mínimo acima das opções ativas', async () => {
    const base = await setup();
    const extras = named(base.catalog.optionGroups, 'Adicionais');

    const res = await base.patchGroup(extras.id, { version: 1, minSelect: 3, maxSelect: 3 });

    await expect(refusal(res)).resolves.toEqual(unsatisfiable(3, 2));
    await expectOk(base.patchGroup(extras.id, { version: 1, minSelect: 2, maxSelect: 3 }));
  });

  it('versão antiga continua 409, mesmo com um mínimo impossível', async () => {
    const base = await setup();

    const res = await base.patchGroup(base.borda.id, { version: 9, minSelect: 5, maxSelect: 5 });

    expect((await errorOf(res)).code).toBe('version_conflict');
  });
});

describe('montar um grupo que exige 2', () => {
  async function newGroup() {
    const base = await setup();
    const res = await base.send('POST', '/staff/pizza/option-groups', {
      name: 'Molhos',
      minSelect: 2,
      maxSelect: 2,
    });
    // Sem opções, ele fica fora da loja: pode nascer assim.
    expect(res.status).toBe(201);
    return { ...base, group: OptionGroup.parse(await res.json()) };
  }

  it('com o grupo ativo, a primeira opção é recusada', async () => {
    const base = await newGroup();

    const res = await base.addItem(base.group.id, 'Alho');

    await expect(refusal(res)).resolves.toEqual(unsatisfiable(2, 1));
  });

  it('caminho 1: criar as opções com mínimo 1 e depois subir', async () => {
    const base = await newGroup();

    await expectOk(base.patchGroup(base.group.id, { version: 1, minSelect: 1, maxSelect: 2 }));
    await expectOk(base.addItem(base.group.id, 'Alho'), base.addItem(base.group.id, 'Barbecue'));
    await expectOk(base.patchGroup(base.group.id, { version: 2, minSelect: 2, maxSelect: 2 }));
  });

  it('caminho 2: montar com o grupo desativado; reativar só quando der', async () => {
    const base = await newGroup();
    await expectOk(base.patchGroup(base.group.id, { version: 1, active: false }));
    await expectOk(base.addItem(base.group.id, 'Alho'));

    const early = await base.patchGroup(base.group.id, { version: 2, active: true });

    await expect(refusal(early)).resolves.toEqual(unsatisfiable(2, 1));
    await expectOk(base.addItem(base.group.id, 'Barbecue'));
    await expectOk(base.patchGroup(base.group.id, { version: 2, active: true }));
  });
});

describe('grupo que já estava impossível (gravado fora do admin)', () => {
  /** A Borda exigindo 5 de 3 opções, direto no banco. */
  async function broken() {
    const base = await setup();
    await withTenant({ tenantId: base.tenantId, accountId: null }, (tx) =>
      tx
        .updateTable('optionGroups')
        .set({ minSelect: 5, maxSelect: 5 })
        .where('id', '=', base.borda.id)
        .execute(),
    );
    return base;
  }

  it('aceita editar o nome, mexer nas opções e consertar o mínimo', async () => {
    const base = await broken();

    await expectOk(
      base.patchGroup(base.borda.id, { version: 1, name: 'Bordas' }),
      base.patchItem('Cheddar', { version: 1, active: false }),
      base.addItem(base.borda.id, 'Chocolate'),
      base.patchGroup(base.borda.id, { version: 2, minSelect: 1, maxSelect: 1 }),
    );
  });
});
