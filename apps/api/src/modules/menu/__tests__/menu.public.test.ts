// Rotas públicas do cardápio novo (cardapio/api-publica: visibilidade, preço, ordem, combo, mistura, cotação, isolamento).
import { MenuQuote } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { DEMO_MENU_SEED, type MenuSeed } from '../index.js';
import {
  errorOf,
  getMenu,
  inTenant,
  menuOf,
  menuStore,
  postQuote,
  productOf,
  sizedItem,
  sizeOf,
  variantItem,
} from './fixtures.public.js';

vi.setConfig({ testTimeout: 30_000 });

const one = (name: string, active = true) => [{ name, priceCents: 1000, active }];
const names = (menu: Awaited<ReturnType<typeof menuOf>>) =>
  menu.categories.map((c) => [c.name, c.products.map((p) => p.name)]);

describe('visibilidade', () => {
  it('esconde o inativo, o que não tem preço e o vazio; tamanho inativo não pesa', async () => {
    const seed: MenuSeed = {
      grids: [
        {
          name: 'G',
          partLabel: 'parte',
          partLabelPlural: 'partes',
          sizes: [
            { name: 'P', maxParts: 1 },
            { name: 'M', maxParts: 2, active: false },
          ],
          tiers: [{ name: 'T', prices: { P: 1000, M: 2000 } }],
        },
        {
          name: 'Sem tamanho ativo',
          partLabel: 'parte',
          partLabelPlural: 'partes',
          sizes: [{ name: 'X', maxParts: 1, active: false }],
          tiers: [],
        },
      ],
      categories: [
        {
          name: 'Grade',
          grid: 'G',
          products: [
            { name: 'Com faixa', tier: 'T' },
            { name: 'Só no ativo', prices: { P: 500 } }, // falta preço só no tamanho inativo: aparece
            { name: 'Sem preço', prices: { M: 500 } }, // falta o P: fora
            { name: 'Inativo', tier: 'T', active: false },
          ],
        },
        { name: 'Inativa', active: false, products: [{ name: 'Da inativa', variants: one('U') }] },
        {
          name: 'Vazia',
          products: [
            { name: 'Sem variação ativa', variants: one('Velha', false) },
            { name: 'Inativo', active: false, variants: one('U') },
          ],
        },
        { name: 'Grade sem tamanho', grid: 'Sem tamanho ativo', products: [{ name: 'Y' }] },
        {
          name: 'Simples',
          groups: ['Visível', 'Inativo', 'Sem opção'],
          products: [{ name: 'Visível', variants: [...one('Velha', false), ...one('Nova')] }],
        },
      ],
      optionGroups: [
        {
          name: 'Visível',
          minSelect: 0,
          maxSelect: 2,
          items: [
            { name: 'Ativa', priceCents: 100 },
            { name: 'Inativa', priceCents: 100, active: false },
          ],
        },
        {
          name: 'Inativo',
          minSelect: 0,
          maxSelect: 1,
          active: false,
          items: [{ name: 'X', priceCents: 1 }],
        },
        {
          name: 'Sem opção',
          minSelect: 0,
          maxSelect: 1,
          items: [{ name: 'Y', priceCents: 1, active: false }],
        },
      ],
    };
    const { host } = await menuStore(seed);

    const menu = await menuOf(host);

    expect(menu.grids.map((g) => [g.name, g.sizes.map((s) => s.name)])).toEqual([['G', ['P']]]);
    expect(names(menu)).toEqual([
      ['Grade', ['Com faixa', 'Só no ativo']],
      ['Simples', ['Visível']],
    ]);
    expect(productOf(menu, 'Com faixa').prices).toEqual([
      { sizeId: sizeOf(menu, 'P').id, priceCents: 1000 },
    ]);
    expect(productOf(menu, 'Visível').variants.map((v) => v.name)).toEqual(['Nova']);
    expect(menu.optionGroups.map((g) => [g.name, g.items.map((i) => i.name)])).toEqual([
      ['Visível', ['Ativa']],
    ]);
    expect(menu.categories[1]!.optionGroupIds).toEqual([menu.optionGroups[0]!.id]);
  });
});

describe('preço efetivo (decisão 175)', () => {
  it('faixa e preço próprio, na mesma grade, trazem os prices certos', async () => {
    const { host } = await menuStore();
    const menu = await menuOf(host);
    const sizes = menu.grids[0]!.sizes.map((s) => s.name);
    const pricesOf = (name: string) =>
      productOf(menu, name).prices.map((p) => [
        sizes[menu.grids[0]!.sizes.findIndex((s) => s.id === p.sizeId)],
        p.priceCents,
      ]);

    expect(sizes).toEqual(['Pequena', 'Média', 'Grande', 'Gigante']);
    const traditional = [
      ['Pequena', 3490],
      ['Média', 4990],
      ['Grande', 6490],
      ['Gigante', 7990],
    ];
    expect(pricesOf('Calabresa')).toEqual(traditional); // próprio
    expect(pricesOf('Portuguesa')).toEqual(traditional); // faixa
    expect(pricesOf('Quatro queijos')).toEqual([
      ['Pequena', 3990],
      ['Média', 5790],
      ['Grande', 7490],
      ['Gigante', 8990],
    ]);
    expect(productOf(menu, 'Calabresa').variants).toEqual([]);
    expect(productOf(menu, 'Coca-Cola').prices).toEqual([]);
  });

  it('o preço próprio diferente da faixa vale no menu e na cotação', async () => {
    const { host, tenant } = await menuStore();
    const menu = await menuOf(host);
    await inTenant(tenant.id, (tx) =>
      tx
        .updateTable('menuProductPrices')
        .set({ priceCents: 1234 })
        .where('productId', '=', productOf(menu, 'Calabresa').id)
        .where('sizeId', '=', sizeOf(menu, 'Média').id)
        .execute(),
    );

    const res = await postQuote(
      host,
      sizedItem(menu, 'Média', ['Calabresa'], ['Sem borda recheada']),
    );

    expect(MenuQuote.parse(await res.json()).baseCents).toBe(1234);
  });
});

describe('ordem (4.3)', () => {
  it('destaque primeiro e depois o nome, ignorando o acento', async () => {
    const { host } = await menuStore({
      grids: [],
      optionGroups: [],
      categories: [
        {
          name: 'Ordem',
          products: ['Écler', 'Zebra', 'Abacaxi', 'Árvore'].map((name) => ({
            name,
            featured: name === 'Zebra',
            variants: one('U'),
          })),
        },
      ],
    });

    const menu = await menuOf(host);

    expect(names(menu)).toEqual([['Ordem', ['Zebra', 'Abacaxi', 'Árvore', 'Écler']]]);
  });
});

describe('combo (C5, API)', () => {
  it('o nome é composto, e esgotar a variação deixa a opção esgotada e a cotação recusa', async () => {
    const { host, tenant } = await menuStore();
    const before = await menuOf(host);
    const group = before.optionGroups.find((g) => g.name === 'Escolha a bebida')!;
    expect(group.items.map((i) => i.name)).toEqual(['Coca-Cola Lata 350 ml', 'Coca-Cola 2 L']);
    expect(group.items.map((i) => i.priceCents)).toEqual([0, 800]);
    const cola = productOf(before, 'Coca-Cola');
    expect(group.items[0]).toMatchObject({
      productId: cola.id,
      variantId: cola.variants.find((v) => v.name === 'Lata 350 ml')!.id,
      prices: [],
      soldOut: false,
    });
    const combo = productOf(before, 'Combo Calabresa');
    expect(combo.optionGroupIds).toEqual([]);
    expect(before.categories.find((c) => c.name === 'Combos')!.optionGroupIds).toEqual([group.id]);

    const ok = await postQuote(
      host,
      variantItem(before, 'Combo Calabresa', 'Único', ['Coca-Cola 2 L']),
    );
    expect(ok.status).toBe(200);
    expect(MenuQuote.parse(await ok.json()).unitPriceCents).toBe(5990 + 800);

    await inTenant(tenant.id, (tx) =>
      tx
        .updateTable('menuVariants')
        .set({ soldOut: true })
        .where('id', '=', cola.variants.find((v) => v.name === '2 L')!.id)
        .execute(),
    );
    const after = await menuOf(host);
    expect(
      after.optionGroups
        .find((g) => g.name === 'Escolha a bebida')!
        .items.map((i) => [i.name, i.soldOut]),
    ).toEqual([
      ['Coca-Cola Lata 350 ml', false],
      ['Coca-Cola 2 L', true],
    ]);
    const refused = await postQuote(
      host,
      variantItem(before, 'Combo Calabresa', 'Único', ['Coca-Cola 2 L']),
    );
    expect(await errorOf(refused)).toMatchObject({ status: 422, code: 'option_sold_out' });
  });

  it('produto esgotado esgota a opção; produto com uma só variação usa só o nome', async () => {
    const seed: MenuSeed = {
      grids: [],
      categories: [
        {
          name: 'Bebidas',
          products: [
            { name: 'Água', variants: one('Garrafa') },
            { name: 'Suco', variants: [...one('Copo'), ...one('Jarra'), ...one('Velha', false)] },
            { name: 'Velha', active: false, variants: one('U') },
          ],
        },
        { name: 'Combos', groups: ['Bebida'], products: [{ name: 'Combo', variants: one('U') }] },
      ],
      optionGroups: [
        {
          name: 'Bebida',
          minSelect: 0,
          maxSelect: 1,
          items: [
            { product: 'Água', variant: 'Garrafa', priceCents: 0 },
            { product: 'Suco', variant: 'Copo', priceCents: 0 },
            { product: 'Suco', variant: 'Velha', priceCents: 0 }, // variação inativa: fora
            { product: 'Velha', variant: 'U', priceCents: 0 }, // produto inativo: fora
          ],
        },
      ],
    };
    const { host, tenant } = await menuStore(seed);
    const menu = await menuOf(host);
    expect(menu.optionGroups[0]!.items.map((i) => i.name)).toEqual(['Água', 'Suco Copo']);

    await inTenant(tenant.id, (tx) =>
      tx
        .updateTable('menuProducts')
        .set({ soldOut: true })
        .where('id', '=', productOf(menu, 'Água').id)
        .execute(),
    );
    const after = await menuOf(host);
    expect(after.optionGroups[0]!.items.map((i) => i.soldOut)).toEqual([true, false]);
  });
});

describe('mistura de categorias (C2, API)', () => {
  it('meio a meio de salgada e doce passa; com a grade proibindo, 422', async () => {
    const { host, tenant } = await menuStore();
    const menu = await menuOf(host);
    const mixed = sizedItem(
      menu,
      'Média',
      ['Calabresa', 'Chocolate com morango'],
      ['Sem borda recheada'],
    );

    const ok = await postQuote(host, mixed);
    expect(ok.status).toBe(200);
    const quote = MenuQuote.parse(await ok.json());
    expect(quote).toMatchObject({ kind: 'sized', label: 'Média', baseCents: 4990 });
    expect(quote.parts.map((p) => [p.productName, p.label])).toEqual([
      ['Calabresa', '1/2'],
      ['Chocolate com morango', '1/2'],
    ]);

    await inTenant(tenant.id, (tx) =>
      tx.updateTable('menuSizeGrids').set({ allowMixedCategories: false }).execute(),
    );
    const refused = await postQuote(host, mixed);
    expect(await errorOf(refused)).toMatchObject({
      status: 422,
      code: 'mixed_categories_not_allowed',
    });
  });
});

describe('cotação e cache', () => {
  it('200 com o corpo certo e no-store; 422 com o código e os details', async () => {
    const { host } = await menuStore();
    const menu = await menuOf(host);

    const ok = await postQuote(
      host,
      sizedItem(menu, 'Grande', ['Calabresa'], ['Sem borda recheada']),
    );
    expect(ok.status).toBe(200);
    expect(ok.headers.get('cache-control')).toBe('no-store');
    expect(MenuQuote.parse(await ok.json())).toMatchObject({
      unitPriceCents: 6490,
      totalCents: 6490,
      summary: 'Calabresa (inteira)',
    });

    const tooMany = await postQuote(host, sizedItem(menu, 'Pequena', ['Calabresa', 'Portuguesa']));
    expect(await errorOf(tooMany)).toMatchObject({
      status: 422,
      code: 'too_many_parts',
      details: [{ path: 'maxParts', issue: '1' }],
    });
  });

  it('o GET manda cache de 10 s; erro não manda', async () => {
    const { host } = await menuStore();

    const res = await getMenu(host);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=10');

    const unknown = await getMenu('nao-existe.loja.localhost');
    expect(unknown.status).toBe(404);
    expect(unknown.headers.get('cache-control') ?? '').not.toContain('max-age=10');
  });
});

describe('isolamento', () => {
  it('o host de outro tenant não vê o cardápio deste', async () => {
    const mine = await menuStore();
    const other = await menuStore(null);

    expect((await menuOf(other.host)).categories).toEqual([]);
    expect((await menuOf(mine.host)).categories.length).toBe(DEMO_MENU_SEED.categories.length);
    const menu = await menuOf(mine.host);
    const res = await postQuote(other.host, sizedItem(menu, 'Média', ['Calabresa']));
    expect(await errorOf(res)).toMatchObject({ status: 422, code: 'size_not_found' });
  });
});
