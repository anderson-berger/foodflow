// O checkout (pedidos/api-checkout: C1 a C11 e C14 a C18).
import { PlaceOrderResult } from '@foodflow/contracts';
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';
import { createTenant } from '../../../../test/factories.js';
import { captureLogger } from '../../../../test/http.js';
import { suspendTenant } from '../../../platform/auth/__tests__/helpers.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import {
  ADDRESS,
  addUnit,
  colaItem,
  countersOf,
  errorOf,
  eventsOfType,
  inTenant,
  neighborhoodId,
  newToken,
  orderStore,
  ordersOf,
  pizzaItem,
  postOrder,
  readyOrder,
  validOrder,
} from './fixtures.js';

vi.setConfig({ testTimeout: 30_000 });

const reais = (cents: number) =>
  `${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
/** O campo 54 do Pix: tamanho e valor. */
const pixField = (cents: number) =>
  `54${String(reais(cents).length).padStart(2, '0')}${reais(cents)}`;

describe('C1. pedido válido no forno-alto', () => {
  it('grava o pedido, os itens com input e quote, o Pix e um order.created', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);

    const res = await postOrder(store.host, body);

    expect(res.status).toBe(201);
    const result = PlaceOrderResult.parse(await res.json());
    expect(result).toEqual({ number: 1, trackingToken: body.trackingToken });

    const [order] = await ordersOf(store.tenant.id);
    const items = await inTenant(store.tenant.id, (tx) =>
      tx.selectFrom('orderItems').selectAll().orderBy('position').execute(),
    );
    expect(items.map((item) => [item.position, item.kind])).toEqual([
      [0, 'item'],
      [1, 'item'],
    ]);
    const subtotal = items.reduce((sum, item) => sum + item.totalCents, 0);
    expect(order).toMatchObject({
      unitId: store.unitId,
      number: 1,
      status: 'pending',
      fulfillment: 'delivery',
      neighborhoodName: 'Jardim',
      deliveryFeeCents: 600,
      subtotalCents: subtotal,
      totalCents: subtotal + 600,
      minutesMin: 45,
      minutesMax: 70,
      customerName: 'Maria Souza',
      customerPhone: '11987654321',
      addressLine: 'Rua das Flores, 10 – Jardim, São Paulo/SP',
      addressDetails: 'Apto 4',
      postalCode: '01310100',
      street: 'Rua das Flores',
      streetNumber: '10',
      district: 'Jardim',
      city: 'São Paulo',
      state: 'SP',
      autoCancelAt: null,
    });
    expect(order!.totalCents).toBe(body.expectedTotalCents);
    expect(order!.pixPayload).toContain('PED1');
    expect(order!.pixPayload).toContain(pixField(order!.totalCents));
    expect(items[0]).toMatchObject({ sizeName: 'Média', input: body.items[0]!.input });
    expect(items[0]!.name).toBe((items[0]!.quote as { summary: string }).summary);
    expect(items[1]).toMatchObject({
      sizeName: 'Lata 350 ml',
      name: 'Coca-Cola · Lata 350 ml',
      unitPriceCents: 600,
    });
    expect((items[1]!.quote as { totalCents: number }).totalCents).toBe(600);

    const events = await eventsOfType(store.tenant.id, 'order.created');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      aggregateId: order!.id,
      payload: { orderId: order!.id, unitId: store.unitId, number: 1 },
    });
    await expect(eventsOfType(store.tenant.id, 'order.auto_cancel_due')).resolves.toEqual([]);
  });

  it('entrega sem CEP nem complemento: grava só os campos obrigatórios', async () => {
    const store = await orderStore();
    const noCep: Record<string, string> = { ...ADDRESS };
    delete noCep.postalCode;
    const body = await readyOrder(store, {
      fulfillment: {
        type: 'delivery',
        neighborhoodId: neighborhoodId(store, 'Jardim'),
        address: noCep,
      },
    });

    expect((await postOrder(store.host, body)).status).toBe(201);

    const [order] = await ordersOf(store.tenant.id);
    expect(order).toMatchObject({
      addressLine: 'Rua das Flores, 10 – Jardim, São Paulo/SP',
      addressDetails: null,
      postalCode: null,
      street: 'Rua das Flores',
      state: 'SP',
    });
  });

  it('retirada: sem taxa, sem endereço, com os minutos da retirada', async () => {
    const store = await orderStore();
    const body = await readyOrder(store, { fulfillment: { type: 'pickup' } });

    expect((await postOrder(store.host, body)).status).toBe(201);

    const [order] = await ordersOf(store.tenant.id);
    expect(order).toMatchObject({
      fulfillment: 'pickup',
      deliveryFeeCents: 0,
      neighborhoodId: null,
      addressLine: null,
      addressDetails: null,
      postalCode: null,
      street: null,
      streetNumber: null,
      district: null,
      city: null,
      state: null,
      minutesMin: 20,
      minutesMax: 30,
    });
  });
});

describe('C2. numeração por unidade', () => {
  it('o segundo da unidade é 2; o primeiro de outra unidade é 1', async () => {
    const store = await orderStore();
    const other = await addUnit(store.tenant.id, 'Filial');

    const first = await postOrder(store.host, await readyOrder(store));
    const second = await postOrder(store.host, await readyOrder(store));
    const otherBody = await readyOrder(store, { unitId: other, fulfillment: { type: 'pickup' } });
    const third = await postOrder(store.host, otherBody);

    expect([first, second, third].map((res) => res.status)).toEqual([201, 201, 201]);
    expect(await second.json()).toMatchObject({ number: 2 });
    expect(await third.json()).toMatchObject({ number: 1 });
  });
});

describe('C3. loja fechada', () => {
  it('pausada e sem turno → store_closed, nada gravado', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);
    await inTenant(store.tenant.id, (tx) =>
      tx
        .updateTable('units')
        .set({ pausedUntil: sql<Date>`now() + interval '1 hour'` })
        .where('id', '=', store.unitId)
        .execute(),
    );

    const paused = await postOrder(store.host, body);
    expect(await errorOf(paused)).toMatchObject({ status: 422, code: 'store_closed' });

    await inTenant(store.tenant.id, (tx) =>
      tx.updateTable('units').set({ pausedUntil: null }).where('id', '=', store.unitId).execute(),
    );
    await inTenant(store.tenant.id, (tx) => tx.deleteFrom('unitShifts').execute());
    const noShift = await postOrder(store.host, body);
    expect(await errorOf(noShift)).toMatchObject({ status: 422, code: 'store_closed' });

    await expect(ordersOf(store.tenant.id)).resolves.toEqual([]);
    await expect(countersOf(store.tenant.id)).resolves.toEqual([]);
  });

  it('unidade de outro tenant → unit_not_found', async () => {
    const store = await orderStore();
    const other = await orderStore();

    const res = await postOrder(
      store.host,
      validOrder(store, { unitId: other.unitId, expectedTotalCents: 1 }),
    );

    expect(await errorOf(res)).toMatchObject({ status: 422, code: 'unit_not_found' });
  });
});

describe('C4. produto esgotado', () => {
  it('product_sold_out com o path do item, nada gravado', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);
    await inTenant(store.tenant.id, (tx) =>
      tx
        .updateTable('menuProducts')
        .set({ soldOut: true })
        .where('name', '=', 'Calabresa')
        .execute(),
    );

    const res = await postOrder(store.host, body);

    const error = await errorOf(res);
    expect(error).toMatchObject({ status: 422, code: 'product_sold_out' });
    expect(error.details).toContainEqual({ path: 'items.0', issue: 'product_sold_out' });
    await expect(ordersOf(store.tenant.id)).resolves.toEqual([]);
    await expect(countersOf(store.tenant.id)).resolves.toEqual([]);
  });

  it('erro no segundo item aponta items.1', async () => {
    const store = await orderStore();
    const cola = colaItem(store);
    const broken = { ...cola, input: { ...cola.input, variantId: newUuid() } };

    const res = await postOrder(
      store.host,
      validOrder(store, { items: [pizzaItem(store), broken] }),
    );

    const error = await errorOf(res);
    expect(error.status).toBe(422);
    expect(error.details).toContainEqual({ path: 'items.1', issue: error.code });
  });
});

function newUuid(): string {
  return crypto.randomUUID();
}

describe('C5. bairro', () => {
  it('inativo · de outra unidade · de outro tenant → neighborhood_not_found', async () => {
    const store = await orderStore();
    const other = await orderStore();
    const filial = await addUnit(store.tenant.id, 'Filial');
    const filialNeighborhood = await inTenant(store.tenant.id, (tx) =>
      tx
        .selectFrom('unitNeighborhoods')
        .select('id')
        .where('unitId', '=', filial)
        .executeTakeFirstOrThrow(),
    );
    await inTenant(store.tenant.id, (tx) =>
      tx
        .updateTable('unitNeighborhoods')
        .set({ active: false })
        .where('id', '=', neighborhoodId(store, 'Centro'))
        .execute(),
    );
    const delivery = (id: string | null) => ({
      type: 'delivery',
      neighborhoodId: id,
      address: ADDRESS,
    });

    const ids = [
      neighborhoodId(store, 'Centro'),
      filialNeighborhood.id,
      neighborhoodId(other, 'Jardim'),
      null,
    ];
    for (const id of ids) {
      const res = await postOrder(
        store.host,
        validOrder(store, { fulfillment: delivery(id), expectedTotalCents: 5000 }),
      );
      expect(await errorOf(res)).toMatchObject({ status: 422, code: 'neighborhood_not_found' });
    }
    await expect(ordersOf(store.tenant.id)).resolves.toEqual([]);
  });

  it('taxa fixa: o bairro enviado é ignorado e o pedido grava bairro nulo', async () => {
    const store = await orderStore();
    await inTenant(store.tenant.id, (tx) =>
      tx
        .updateTable('unitSettings')
        .set({ deliveryMode: 'fixed', deliveryFeeCents: 700 })
        .where('unitId', '=', store.unitId)
        .execute(),
    );
    const body = await readyOrder(store);

    expect((await postOrder(store.host, body)).status).toBe(201);

    const [order] = await ordersOf(store.tenant.id);
    expect(order).toMatchObject({
      deliveryFeeCents: 700,
      neighborhoodId: null,
      neighborhoodName: null,
    });
  });
});

describe('C6. regras do pedido', () => {
  it('abaixo do mínimo → below_min_order com o mínimo', async () => {
    const store = await orderStore();
    const body = validOrder(store, { items: [colaItem(store)], expectedTotalCents: 1200 });

    const error = await errorOf(await postOrder(store.host, body));

    expect(error).toMatchObject({ status: 422, code: 'below_min_order' });
    expect(error.details).toContainEqual({ path: 'minOrderCents', issue: '2000' });
  });

  it('retirada desligada → fulfillment_unavailable', async () => {
    const store = await orderStore();
    await inTenant(store.tenant.id, (tx) =>
      tx.updateTable('unitSettings').set({ pickupEnabled: false }).execute(),
    );

    const res = await postOrder(store.host, validOrder(store, { fulfillment: { type: 'pickup' } }));

    expect(await errorOf(res)).toMatchObject({ status: 422, code: 'fulfillment_unavailable' });
  });

  it('entrega desligada → fulfillment_unavailable', async () => {
    const store = await orderStore();
    await inTenant(store.tenant.id, (tx) =>
      tx.updateTable('unitSettings').set({ deliveryMode: 'off' }).execute(),
    );

    const res = await postOrder(store.host, validOrder(store));

    expect(await errorOf(res)).toMatchObject({ status: 422, code: 'fulfillment_unavailable' });
  });

  it('Pix desligado → payment_method_unavailable', async () => {
    const store = await orderStore();
    await inTenant(store.tenant.id, (tx) =>
      tx.updateTable('unitSettings').set({ payPix: false }).execute(),
    );

    const res = await postOrder(store.host, validOrder(store));

    expect(await errorOf(res)).toMatchObject({ status: 422, code: 'payment_method_unavailable' });
  });

  it('troco menor que o total → change_too_small; igual ao total grava', async () => {
    const store = await orderStore();
    const cash = await readyOrder(store, { payment: { method: 'cash' } });
    const total = cash.expectedTotalCents;

    const small = await postOrder(store.host, {
      ...cash,
      payment: { method: 'cash', changeForCents: total - 1 },
    });
    expect(await errorOf(small)).toMatchObject({ status: 422, code: 'change_too_small' });

    const enough = await postOrder(store.host, {
      ...cash,
      payment: { method: 'cash', changeForCents: total },
    });
    expect(enough.status).toBe(201);
    const [order] = await ordersOf(store.tenant.id);
    expect(order).toMatchObject({ paymentMethod: 'cash', changeForCents: total, pixPayload: null });
  });
});

describe('C7. total diferente', () => {
  it('order_total_changed com o total certo, nada gravado', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);

    const res = await postOrder(store.host, {
      ...body,
      expectedTotalCents: body.expectedTotalCents - 1,
    });

    const error = await errorOf(res);
    expect(error).toMatchObject({ status: 422, code: 'order_total_changed' });
    expect(error.details).toEqual([{ path: 'totalCents', issue: String(body.expectedTotalCents) }]);
    await expect(ordersOf(store.tenant.id)).resolves.toEqual([]);
  });
});

describe('C8. idempotência em sequência', () => {
  it('a repetição devolve 200 com o mesmo número e token, e grava um pedido só', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);

    const first = await postOrder(store.host, body);
    const again = await postOrder(store.host, body);

    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(await first.json());
    await expect(ordersOf(store.tenant.id)).resolves.toHaveLength(1);
    await expect(eventsOfType(store.tenant.id, 'order.created')).resolves.toHaveLength(1);
  });

  it('a repetição vale mesmo com a loja fechada e sem cobrar o limite', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);
    const ip = '203.0.113.9';
    await postOrder(store.host, body, { ip });
    await inTenant(store.tenant.id, (tx) => tx.deleteFrom('unitShifts').execute());

    const again = await postOrder(store.host, body, { ip });

    expect(again.status).toBe(200);
    const row = await sql<{ failures: number }>`
      select failures from auth_throttle where key = ${`order_ip:${ip}`}`.execute(
      (await import('../../../platform/db/kysely.js')).getDb(),
    );
    expect(row.rows[0]!.failures).toBe(1);
  });
});

describe('C16. mesma chave com outro token', () => {
  it('403, sem revelar o pedido', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);
    await postOrder(store.host, body);

    const res = await postOrder(store.host, { ...body, trackingToken: newToken() });

    const text = await res.text();
    expect(res.status).toBe(403);
    expect(text).not.toContain(body.trackingToken);
    expect(JSON.parse(text)).toMatchObject({ error: { code: 'forbidden' } });
    await expect(ordersOf(store.tenant.id)).resolves.toHaveLength(1);
  });
});

describe('C9. origem', () => {
  it('Origin de outra loja · ausente · Content-Type de formulário → 403', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);

    const other = await postOrder(store.host, body, { origin: 'https://outra.loja.localhost' });
    const missing = await postOrder(store.host, body, { origin: null });
    const form = await postOrder(store.host, 'a=b', {
      contentType: 'application/x-www-form-urlencoded',
    });

    expect([other.status, missing.status, form.status]).toEqual([403, 403, 403]);
    await expect(ordersOf(store.tenant.id)).resolves.toEqual([]);
  });
});

describe('C10. limite', () => {
  it('o 11º pedido do mesmo telefone na hora → 429', async () => {
    const store = await orderStore();
    const body = (): Record<string, unknown> => ({ ...validOrder(store), expectedTotalCents: 1 });

    // Cada pedido recusado (total errado) também é cobrado: o limite conta tentativas.
    for (let i = 0; i < 10; i++) {
      expect((await postOrder(store.host, body())).status).toBe(422);
    }
    const res = await postOrder(store.host, body());

    expect(await errorOf(res)).toMatchObject({ status: 429, code: 'too_many_attempts' });
  });

  it('o 21º pedido do mesmo IP → 429', async () => {
    const store = await orderStore();
    const ip = '198.51.100.7';
    for (let i = 0; i < 20; i++) {
      const body = validOrder(store, {
        customer: { name: 'Maria Souza', phone: `1198765${String(1000 + i)}` },
        expectedTotalCents: 1,
      });
      expect((await postOrder(store.host, body, { ip })).status).toBe(422);
    }

    const res = await postOrder(store.host, validOrder(store, { expectedTotalCents: 1 }), { ip });

    expect(await errorOf(res)).toMatchObject({ status: 429, code: 'too_many_attempts' });
  });

  it('a chave do telefone não leva o número em claro', async () => {
    const store = await orderStore();
    await postOrder(store.host, validOrder(store, { expectedTotalCents: 1 }));

    const { getDb } = await import('../../../platform/db/kysely.js');
    const { rows } = await sql<{ key: string }>`
      select key from auth_throttle where key like 'order_phone:%' and key like '%'`.execute(
      getDb(),
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const { key } of rows) expect(key).not.toContain('11987654321');
  });
});

describe('C11. tenant suspenso', () => {
  it('→ 404', async () => {
    const tenant = await createTenant();
    const host = `${tenant.slug}.loja.localhost`;
    await tenantDomainsRepo.insert({ host, tenantId: tenant.id, kind: 'platform' });
    await suspendTenant(tenant.id);

    const res = await postOrder(host, {
      ...validOrderShell(),
    });

    expect(res.status).toBe(404);
  });

  it('host inexistente → 404', async () => {
    const res = await postOrder('nao-existe.loja.localhost', validOrderShell());

    expect(res.status).toBe(404);
  });
});

function validOrderShell() {
  const id = crypto.randomUUID();
  return {
    idempotencyKey: id,
    trackingToken: newToken(),
    unitId: id,
    customer: { name: 'Maria Souza', phone: '11987654321' },
    fulfillment: { type: 'pickup' },
    payment: { method: 'pix' },
    items: [
      { kind: 'item', input: { kind: 'variant', productId: id, variantId: id, quantity: 1 } },
    ],
    expectedTotalCents: 1000,
  };
}

describe('C9. só o item do cardápio novo', () => {
  it.each(['pizza', 'product'])('kind %s no corpo → 400 e nada gravado', async (kind) => {
    const store = await orderStore();
    const id = newUuid();
    const items = [{ kind, input: { productId: id, variantId: id, quantity: 1 } }];

    const res = await postOrder(store.host, validOrder(store, { items, expectedTotalCents: 1 }));

    expect(await errorOf(res)).toMatchObject({ status: 400, code: 'validation_failed' });
    await expect(ordersOf(store.tenant.id)).resolves.toEqual([]);
  });
});

describe('C14. retrato', () => {
  it('mudar o preço do sabor depois do pedido não muda o quote nem o total', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);
    await postOrder(store.host, body);
    const [before] = await ordersOf(store.tenant.id);
    const itemsBefore = await inTenant(store.tenant.id, (tx) =>
      tx.selectFrom('orderItems').selectAll().orderBy('position').execute(),
    );

    await inTenant(store.tenant.id, (tx) =>
      sql`update menu_tier_prices set price_cents = price_cents + 1000`.execute(tx),
    );

    const [after] = await ordersOf(store.tenant.id);
    const itemsAfter = await inTenant(store.tenant.id, (tx) =>
      tx.selectFrom('orderItems').selectAll().orderBy('position').execute(),
    );
    expect(after!.totalCents).toBe(before!.totalCents);
    expect(itemsAfter.map((item) => [item.quote, item.totalCents])).toEqual(
      itemsBefore.map((item) => [item.quote, item.totalCents]),
    );
    // E um pedido novo já paga o preço novo.
    const changed = await postOrder(store.host, { ...body, idempotencyKey: newUuid() });
    expect(await errorOf(changed)).toMatchObject({ code: 'order_total_changed' });
  });
});

describe('C15. log', () => {
  it('um pedido não deixa telefone, nome, endereço ou token em nenhuma linha', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);
    const { logger, lines } = captureLogger();

    const res = await postOrder(store.host, body, { app: { logger } });
    expect(res.status).toBe(201);
    // Também no erro: a repetição com outro token.
    await postOrder(store.host, { ...body, trackingToken: newToken() }, { app: { logger } });

    const text = JSON.stringify(lines());
    for (const secret of ['11987654321', 'Maria', 'Rua das Flores', body.trackingToken, 'Apto']) {
      expect(text).not.toContain(secret);
    }
    expect(lines().some((line) => line.number === 1 && line.unitId === store.unitId)).toBe(true);
  });
});

describe('C17. prazo de cancelamento automático', () => {
  it('auto_cancel_at = created_at + 15 min, e um order.auto_cancel_due agendado', async () => {
    const store = await orderStore();
    await inTenant(store.tenant.id, (tx) =>
      tx.updateTable('unitSettings').set({ autoCancelMinutes: 15 }).execute(),
    );

    const res = await postOrder(store.host, await readyOrder(store));
    expect(res.status).toBe(201);

    const [order] = await ordersOf(store.tenant.id);
    const [due] = await eventsOfType(store.tenant.id, 'order.auto_cancel_due');
    const expected = order!.createdAt.getTime() + 15 * 60_000;
    // O created_at tem microssegundos; o Date do JS, milissegundos.
    expect(Math.abs(order!.autoCancelAt!.getTime() - expected)).toBeLessThan(2);
    expect(due).toMatchObject({ aggregateId: order!.id, payload: { orderId: order!.id } });
    expect(due!.nextAttemptAt.getTime()).toBe(order!.autoCancelAt!.getTime());
    expect(due!.processedAt).toBeNull();
    // O order.created sai já; o prazo só no momento certo.
    const [created] = await eventsOfType(store.tenant.id, 'order.created');
    expect(created!.nextAttemptAt.getTime()).toBeLessThan(due!.nextAttemptAt.getTime());
  });
});

describe('C18. no-store', () => {
  it('na resposta de sucesso e na de erro', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);

    const ok = await postOrder(store.host, body);
    const bad = await postOrder(store.host, {
      ...body,
      expectedTotalCents: 1,
      idempotencyKey: newUuid(),
    });
    const forbidden = await postOrder(store.host, body, { origin: null });
    const repeat = await postOrder(store.host, body);

    expect([ok.status, bad.status, forbidden.status, repeat.status]).toEqual([201, 422, 403, 200]);
    for (const res of [ok, bad, forbidden, repeat]) {
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
  });
});

describe('C19. resumo longo do item', () => {
  it('o nome é cortado em 300 caracteres; o quote guarda o resumo inteiro', async () => {
    const store = await orderStore();
    const pudim = store.menu.categories
      .flatMap((category) => category.products)
      .find((product) => product.name === 'Pudim')!;
    const ids = Array.from({ length: 6 }, () => newUuid());
    await inTenant(store.tenant.id, async (tx) => {
      const group = await tx
        .selectFrom('menuOptionGroups')
        .select(['id', 'tenantId'])
        .where('name', '=', 'Calda extra')
        .executeTakeFirstOrThrow();
      await tx.updateTable('menuOptionGroups').set({ maxSelect: 6 }).execute();
      await tx
        .insertInto('menuOptionItems')
        .values(
          ids.map((id, index) => ({
            id,
            tenantId: group.tenantId,
            groupId: group.id,
            name: `${index}${'x'.repeat(59)}`,
            priceCents: 100,
          })),
        )
        .execute();
    });
    const item = {
      kind: 'item',
      input: {
        kind: 'variant',
        productId: pudim.id,
        variantId: pudim.variants[0]!.id,
        options: ids.map((itemId) => ({ itemId })),
        quantity: 2,
      },
    };

    const res = await postOrder(store.host, await readyOrder(store, { items: [item] }));

    expect(res.status).toBe(201);
    const [row] = await inTenant(store.tenant.id, (tx) =>
      tx.selectFrom('orderItems').selectAll().execute(),
    );
    const { summary } = row!.quote as { summary: string };
    expect(summary.length).toBeGreaterThan(300);
    expect(row!.name).toBe(summary.slice(0, 300));
  });
});

describe('C20. mesmo token com chave nova', () => {
  it('403, e grava um pedido só', async () => {
    const store = await orderStore();
    const body = await readyOrder(store);
    await postOrder(store.host, body);

    const res = await postOrder(store.host, { ...body, idempotencyKey: newUuid() });

    expect(await errorOf(res)).toMatchObject({ status: 403, code: 'forbidden' });
    await expect(ordersOf(store.tenant.id)).resolves.toHaveLength(1);
  });
});

describe('C21. texto que o banco recusa', () => {
  it('nome de um emoji, endereço sem rua e observação quebrada → 400', async () => {
    const store = await orderStore();
    const delivery = {
      type: 'delivery',
      neighborhoodId: neighborhoodId(store, 'Jardim'),
      address: { ...ADDRESS, street: '' },
    };
    const cola = colaItem(store);
    const broken = [
      { customer: { name: '😀', phone: '11987654321' } },
      { fulfillment: delivery },
      { items: [{ ...cola, input: { ...cola.input, notes: '\ud800' } }] },
    ];

    for (const over of broken) {
      const res = await postOrder(store.host, validOrder(store, over));
      expect(res.status).toBe(400);
    }
  });
});
