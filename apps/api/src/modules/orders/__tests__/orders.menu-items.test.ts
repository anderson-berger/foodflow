// O item do cardápio no pedido (C9 na API): grava com kind 'item' e aparece no painel;
// o pedido antigo (pizza e product), gravado direto no banco, também abre.
import { PlaceOrderResult, StaffOrder } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { addMembership } from '../../../../test/factories.js';
import { authApp, createLogin } from '../../../platform/auth/__tests__/helpers.js';
import type { loadPublicMenu } from '../../menu/index.js';
import {
  errorOf,
  inTenant,
  orderStore,
  ordersOf,
  postOrder,
  readyOrder,
  validOrder,
  type OrderStore,
} from './fixtures.js';

vi.setConfig({ testTimeout: 60_000 });

async function menuOrderStore() {
  const store = await orderStore();
  return { store, menu: store.menu };
}

const byName = <T extends { id: string; name: string }>(list: T[], name: string): T => {
  const found = list.find((entry) => entry.name === name);
  if (!found) throw new Error(`menu without "${name}"`);
  return found;
};

function menuItems(menu: Awaited<ReturnType<typeof loadPublicMenu>>) {
  const products = menu.categories.flatMap((c) => c.products);
  const options = menu.optionGroups.flatMap((g) => g.items);
  const cola = byName(products, 'Coca-Cola');
  return [
    // Pizza meio a meio, com adicional só na primeira metade.
    {
      kind: 'item' as const,
      input: {
        kind: 'sized' as const,
        sizeId: byName(menu.grids[0]!.sizes, 'Média').id,
        parts: [
          { position: 0, productId: byName(products, 'Calabresa').id },
          { position: 1, productId: byName(products, 'Quatro queijos').id },
        ],
        options: [
          { itemId: byName(options, 'Sem borda recheada').id },
          { itemId: byName(options, 'Bacon').id, parts: [0] },
        ],
        quantity: 1,
      },
    },
    // Variação.
    {
      kind: 'item' as const,
      input: {
        kind: 'variant' as const,
        productId: cola.id,
        variantId: byName(cola.variants, 'Lata 350 ml').id,
        options: [],
        quantity: 2,
      },
    },
    // Combo com a bebida de acréscimo.
    {
      kind: 'item' as const,
      input: {
        kind: 'variant' as const,
        productId: byName(products, 'Combo Calabresa').id,
        variantId: byName(products, 'Combo Calabresa').variants[0]!.id,
        options: [{ itemId: byName(options, 'Coca-Cola 2 L').id }],
        quantity: 1,
      },
    },
  ];
}

async function ownerCall(store: OrderStore, path: string) {
  const app = authApp();
  const account = await createLogin();
  await addMembership(store.tenant.id, account.id, 'owner');
  const cookie = await app.signIn(account.email);
  return app.request(path, { method: 'GET', cookie });
}

describe('C9. pedido com item do cardápio novo', () => {
  it('grava os três itens com kind item, os rótulos e os totais', async () => {
    const { store, menu } = await menuOrderStore();
    const items = menuItems(menu);
    const body = await readyOrder(store, { items });

    const res = await postOrder(store.host, body);

    expect(res.status).toBe(201);
    PlaceOrderResult.parse(await res.json());
    const rows = await inTenant(store.tenant.id, (tx) =>
      tx.selectFrom('orderItems').selectAll().orderBy('position').execute(),
    );
    expect(
      rows.map((row) => [row.kind, row.sizeName, row.name, row.unitPriceCents, row.totalCents]),
    ).toEqual([
      // Média pelo maior preço (Quatro queijos, 5790), mais o Bacon da Média (600), com a borda a 0.
      ['item', 'Média', '1/2 Calabresa · 1/2 Quatro queijos', 6390, 6390],
      ['item', 'Lata 350 ml', 'Coca-Cola · Lata 350 ml', 600, 1200],
      ['item', null, 'Combo Calabresa + Coca-Cola 2 L', 5990 + 800, 5990 + 800],
    ]);
    expect(rows[0]!.input).toEqual(items[0]!.input);
    const [order] = await ordersOf(store.tenant.id);
    expect(order!.subtotalCents).toBe(rows.reduce((sum, row) => sum + row.totalCents, 0));
  });

  it('o StaffOrder traz os três itens', async () => {
    const { store, menu } = await menuOrderStore();
    const body = await readyOrder(store, { items: menuItems(menu) });
    expect((await postOrder(store.host, body)).status).toBe(201);
    const [order] = await ordersOf(store.tenant.id);

    const res = await ownerCall(store, `/staff/orders/${order!.id}`);

    expect(res.status).toBe(200);
    const staff = StaffOrder.parse(await res.json());
    expect(staff.items.map((item) => [item.kind, item.sizeName])).toEqual([
      ['item', 'Média'],
      ['item', 'Lata 350 ml'],
      ['item', null],
    ]);
    const first = staff.items[0]!;
    if (first.kind !== 'item') throw new Error('esperava item');
    expect(first.quote.kind).toBe('sized');
    expect(first.quote.parts.map((part) => [part.productName, part.label])).toEqual([
      ['Calabresa', '1/2'],
      ['Quatro queijos', '1/2'],
    ]);
    expect(first.quote.options.map((option) => [option.name, option.parts])).toEqual([
      ['Sem borda recheada', null],
      ['Bacon', [0]],
    ]);
  });

  it('um erro de regra do item novo vira 422 com o caminho do item', async () => {
    const { store, menu } = await menuOrderStore();
    const items = menuItems(menu);
    const broken = { ...items[0]!, input: { ...items[0]!.input, parts: [] } };

    const res = await postOrder(store.host, validOrder(store, { items: [broken] }));

    expect(await errorOf(res)).toMatchObject({ status: 422, code: 'no_parts' });
  });

  it('pedido antigo de pizza e produto, gravado direto no banco, abre no painel (decisão 176)', async () => {
    const { store } = await menuOrderStore();
    // O pedido nasce pelo checkout; os itens são trocados pelos do formato antigo.
    expect((await postOrder(store.host, await readyOrder(store))).status).toBe(201);
    const [order] = await ordersOf(store.tenant.id);
    const id = () => crypto.randomUUID();
    const pizzaQuote = {
      pricingRule: 'highest',
      baseCents: 5790,
      optionsCents: 0,
      unitPriceCents: 5790,
      totalCents: 5790,
      summary: '1/2 Calabresa · 1/2 Quatro queijos',
      fractions: [
        { position: 0, flavorId: id(), flavorName: 'Calabresa', label: '1/2' },
        { position: 1, flavorId: id(), flavorName: 'Quatro queijos', label: '1/2' },
      ],
      options: [],
    };
    const productQuote = {
      productId: id(),
      productName: 'Coca-Cola',
      variantId: id(),
      variantName: null,
      options: [],
      unitPriceCents: 600,
      totalCents: 600,
      summary: 'Coca-Cola',
    };
    await inTenant(store.tenant.id, async (tx) => {
      await tx.deleteFrom('orderItems').execute();
      await tx
        .insertInto('orderItems')
        .values([
          {
            id: id(),
            tenantId: store.tenant.id,
            orderId: order!.id,
            position: 0,
            kind: 'pizza',
            quantity: 1,
            name: pizzaQuote.summary,
            sizeName: 'Média',
            unitPriceCents: 5790,
            totalCents: 5790,
            notes: null,
            input: JSON.stringify({ sizeId: id(), fractions: [], options: [], quantity: 1 }),
            quote: JSON.stringify(pizzaQuote),
          },
          {
            id: id(),
            tenantId: store.tenant.id,
            orderId: order!.id,
            position: 1,
            kind: 'product',
            quantity: 1,
            name: 'Coca-Cola',
            sizeName: null,
            unitPriceCents: 600,
            totalCents: 600,
            notes: null,
            input: JSON.stringify({ productId: id(), variantId: id(), options: [], quantity: 1 }),
            quote: JSON.stringify(productQuote),
          },
        ])
        .execute();
    });

    const res = await ownerCall(store, `/staff/orders/${order!.id}`);

    expect(res.status).toBe(200);
    const staff = StaffOrder.parse(await res.json());
    expect(staff.items.map((item) => [item.kind, item.sizeName, item.name])).toEqual([
      ['pizza', 'Média', '1/2 Calabresa · 1/2 Quatro queijos'],
      ['product', null, 'Coca-Cola'],
    ]);
  });
});
