// Exemplos da aba Regras (001/T20), com o cardápio de demonstração.
import type { StaffPizzaCatalog } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import {
  mixedCategoriesPreview,
  optionPricingPreview,
  previewCatalog,
  pricingRulePreview,
  type Preview,
  type Settings,
} from '../modules/pizza-catalog/rules-preview';
import { demoStaffCatalog } from './fixtures';

const DEFAULTS: Settings = {
  pricingRule: 'highest',
  fractionOptionPricing: 'full',
  allowMixedCategories: true,
};

/** O Intl usa um espaço que não quebra linha depois do R$. */
const plain = (preview: Preview) =>
  preview.ok
    ? {
        title: preview.title,
        lines: preview.lines.map((l) => [l.label, l.text.replace(/\u00a0/g, ' ')]),
      }
    : preview;

function demo(change: (catalog: StaffPizzaCatalog) => void = () => {}) {
  const catalog = demoStaffCatalog();
  change(catalog);
  return catalog;
}

function named<T extends { name: string }>(list: T[], name: string): T {
  const found = list.find((entry) => entry.name === name);
  if (!found) throw new Error(`catalog without "${name}"`);
  return found;
}

const deactivate =
  (...names: string[]) =>
  (catalog: StaffPizzaCatalog) => {
    for (const name of names) named(catalog.flavors, name).active = false;
  };

describe('regra de preço', () => {
  const expected = {
    title: 'Média com 1/2 Calabresa e 1/2 Quatro queijos',
    lines: [
      ['Sabor mais caro', 'R$ 57,90'],
      ['Média', 'R$ 53,90'],
    ],
  };

  it('compara as duas regras, sem os preços da borda', () => {
    expect(plain(pricingRulePreview(demo(), DEFAULTS))).toEqual(expected);
  });

  it('não depende de permitir salgada com doce, nem da regra escolhida', () => {
    const settings: Settings = {
      ...DEFAULTS,
      pricingRule: 'average',
      allowMixedCategories: false,
    };

    expect(plain(pricingRulePreview(demo(), settings))).toEqual(expected);
  });

  it('usa os doces quando os salgados custam o mesmo', () => {
    const catalog = demo((c) => {
      deactivate('Quatro queijos', 'Parma e rúcula')(c);
      named(c.flavors, 'Romeu e Julieta').tierId = 'Especial';
    });

    expect(plain(pricingRulePreview(catalog, DEFAULTS))).toMatchObject({
      title: 'Média com 1/2 Chocolate com morango e 1/2 Romeu e Julieta',
    });
  });

  it('sem preços diferentes numa mesma categoria, explica', () => {
    const catalog = demo(deactivate('Quatro queijos', 'Parma e rúcula'));

    expect(pricingRulePreview(catalog, DEFAULTS)).toEqual({
      ok: false,
      reason: 'Cadastre sabores de faixas com preços diferentes para ver a diferença.',
    });
  });
});

describe('adicional em parte da pizza', () => {
  const lines = [
    ['Preço cheio', 'R$ 6,00'],
    ['Pela parte', 'R$ 3,00'],
  ];

  it('compara o preço cheio com o proporcional', () => {
    expect(plain(optionPricingPreview(demo(), DEFAULTS))).toEqual({
      title: 'Bacon em 1/2 da Média',
      lines,
    });
  });

  it('um grupo obrigatório por fração não escolhe o adicional duas vezes', () => {
    const catalog = demo((c) => {
      Object.assign(named(c.optionGroups, 'Adicionais'), { minSelect: 1, maxSelect: 1 });
    });

    expect(plain(optionPricingPreview(catalog, DEFAULTS))).toMatchObject({ lines });
  });

  it('sem mistura, não junta um salgado com um doce', () => {
    const catalog = demo((c) => {
      c.flavors = [
        named(c.flavors, 'Calabresa'),
        named(c.flavors, 'Romeu e Julieta'),
        named(c.flavors, 'Margherita'),
      ];
    });
    const settings = { ...DEFAULTS, allowMixedCategories: false };

    expect(plain(optionPricingPreview(catalog, settings))).toMatchObject({ lines });
  });

  it('sem adicional por fração, explica', () => {
    const catalog = demo((c) => {
      named(c.optionGroups, 'Adicionais').active = false;
    });

    expect(optionPricingPreview(catalog, DEFAULTS)).toEqual({
      ok: false,
      reason: 'Cadastre um adicional com escolha por fração para ver o exemplo.',
    });
  });

  it('sem sabor nenhum, explica', () => {
    const catalog = demo((c) => void (c.flavors = []));

    expect(optionPricingPreview(catalog, DEFAULTS)).toMatchObject({ ok: false });
  });
});

describe('salgada e doce', () => {
  it.each([
    ['highest', 'R$ 49,90'],
    ['average', 'R$ 47,90'],
  ] as const)('com a regra %s, permitido custa %s', (pricingRule, price) => {
    const settings = { ...DEFAULTS, pricingRule, allowMixedCategories: false };

    expect(plain(mixedCategoriesPreview(demo(), settings))).toEqual({
      title: 'Calabresa e Chocolate com morango na Média',
      lines: [
        ['Permitido', price],
        ['Não permitido', 'A loja não deixa montar'],
      ],
    });
  });

  it('sem sabor doce ativo, explica', () => {
    const catalog = demo(deactivate('Chocolate com morango', 'Romeu e Julieta'));

    expect(mixedCategoriesPreview(catalog, DEFAULTS)).toEqual({
      ok: false,
      reason: 'Cadastre um sabor doce para ver o exemplo.',
    });
  });
});

const PREVIEWS = [pricingRulePreview, optionPricingPreview, mixedCategoriesPreview];

describe('quando não dá para calcular', () => {
  it('sem tamanho ativo de 2 sabores ou mais, os três explicam', () => {
    const catalog = demo((c) => {
      for (const size of c.sizes) size.active = size.maxFlavors === 1;
    });

    for (const preview of PREVIEWS) {
      expect(preview(catalog, DEFAULTS)).toEqual({
        ok: false,
        reason: 'Ative um tamanho que aceite 2 sabores ou mais.',
      });
    }
  });

  it('faixa sem preço no tamanho → mensagem do erro, sem exceção', () => {
    const catalog = demo((c) => {
      const tier = named(c.tiers, 'Tradicional');
      tier.prices = tier.prices.filter((price) => price.sizeId !== 'Média');
    });

    for (const preview of PREVIEWS) {
      expect(preview(catalog, DEFAULTS)).toEqual({ ok: false, reason: 'Preço não configurado' });
    }
  });
});

describe('previewCatalog', () => {
  it('tira o que a loja não vê', () => {
    const catalog = demo((c) => {
      deactivate('Margherita')(c);
      named(c.sizes, 'Gigante').active = false;
      named(c.optionGroups, 'Adicionais').active = false;
      named(c.optionGroups, 'Borda').items[1]!.active = false;
    });

    const seen = previewCatalog(catalog, DEFAULTS);

    expect(seen.sizes.map((s) => s.id)).toEqual(['Pequena', 'Média', 'Grande']);
    expect(seen.flavors.map((f) => f.name)).not.toContain('Margherita');
    expect(seen.optionGroups.map((g) => [g.name, g.items.map((i) => i.name)])).toEqual([
      ['Borda', ['Sem borda recheada', 'Cheddar']],
    ]);
    const prices = [...seen.tiers, ...seen.optionGroups.flatMap((g) => g.items)].flatMap(
      (entry) => entry.prices,
    );
    expect(prices.map((p) => p.sizeId)).not.toContain('Gigante');
  });

  it('grupo sem opção ativa fica de fora', () => {
    const catalog = demo((c) => {
      for (const item of named(c.optionGroups, 'Borda').items) item.active = false;
    });

    expect(previewCatalog(catalog, DEFAULTS).optionGroups.map((g) => g.name)).toEqual([
      'Adicionais',
    ]);
  });
});
