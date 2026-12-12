// Formulário do produto do cardápio novo (spec 013, tarefa 8): valores ↔ contrato.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VARIANT_NAME,
  allowedCategories,
  changeCategory,
  cloneForm,
  defaultCategoryId,
  findIngredient,
  groupsForProductCategory,
  inheritedGroups,
  isDirty,
  isSinglePrice,
  nextProductForm,
  previewPrice,
  productChanges,
  productFormErrors,
  sectionSummaries,
  sectionsWithErrors,
  tierPriceLine,
  toCreateProduct,
  toProductForm,
  variantPlan,
} from '../modules/menu/product-form';
import { grid as gridFixture, id, product, staffMenu, variant } from './menu-fixtures';

const menu = staffMenu();
const SALGADAS = id(21);
const BEBIDAS = id(23);

const filled = (categoryId: string, extra = {}) => ({
  ...toProductForm(menu, undefined, categoryId),
  name: 'Calabresa',
  ...extra,
});

describe('ingrediente repetido', () => {
  it('acha pelo nome sem diferença de caixa e acento', () => {
    expect(findIngredient(menu.ingredients, 'MUSSARELA')?.id).toBe(id(40));
    expect(findIngredient(menu.ingredients, ' cebola ')?.id).toBe(id(42));
    expect(findIngredient(menu.ingredients, 'Alho poró')).toBeNull();
  });
});

describe('categorias do seletor', () => {
  it('produto novo: todas as ativas', () => {
    expect(allowedCategories(menu, null).map((c) => c.name)).toEqual([
      'Salgadas',
      'Bebidas',
      'Combos',
      'Calzones',
    ]);
  });

  it('produto com grade: só a mesma grade, com a atual mesmo inativa', () => {
    const doce = product(1, { categoryId: id(22) });

    expect(allowedCategories(menu, doce).map((c) => c.name)).toEqual(['Salgadas', 'Doces']);
  });

  it('produto sem grade: só as categorias sem grade', () => {
    const coca = product(1, { categoryId: BEBIDAS });

    expect(allowedCategories(menu, coca).map((c) => c.name)).toEqual(['Bebidas', 'Combos']);
  });

  it('a categoria inicial é a pedida, ou a primeira ativa', () => {
    expect(defaultCategoryId(menu, BEBIDAS)).toBe(BEBIDAS);
    expect(defaultCategoryId(menu, 'inexistente')).toBe(SALGADAS);
    expect(defaultCategoryId(menu)).toBe(SALGADAS);
    expect(defaultCategoryId(staffMenu({ categories: [] }))).toBe('');
  });
});

describe('trocar a categoria num produto novo', () => {
  it('com grade para sem grade: limpa o preço e abre a linha "Único"', () => {
    const values = filled(SALGADAS, { tierId: id(30), priceMode: 'own' });
    const next = changeCategory(menu, values, BEBIDAS);

    expect(next.categoryId).toBe(BEBIDAS);
    expect(next.tierId).toBe('');
    expect(next.variants).toEqual([
      { id: null, name: DEFAULT_VARIANT_NAME, price: '', active: true },
    ]);
    expect(next.name).toBe('Calabresa');
  });

  it('sem grade para com grade: limpa as variações e cria as células', () => {
    const next = changeCategory(menu, filled(BEBIDAS), SALGADAS);

    expect(next.variants).toEqual([]);
    expect(Object.keys(next.cells)).toEqual([id(10), id(11), id(12)]);
    expect(next.priceMode).toBe('tier');
  });

  it('entre categorias da mesma grade o preço fica', () => {
    const values = filled(SALGADAS, { tierId: id(31) });

    expect(changeCategory(menu, values, id(22)).tierId).toBe(id(31));
  });

  it('grade sem faixa começa em preço próprio', () => {
    expect(toProductForm(menu, undefined, id(25)).priceMode).toBe('own');
  });
});

describe('validação', () => {
  it('nome, categoria e faixa', () => {
    const errors = productFormErrors(filled(SALGADAS, { name: '  ' }), menu);

    expect(errors).toEqual({ name: 'De 1 a 60 letras', tierId: 'Escolha a faixa' });
    expect(productFormErrors(filled(''), menu).categoryId).toBe('Escolha a categoria');
  });

  it('preço próprio: os tamanhos ativos são obrigatórios, o inativo não', () => {
    const values = filled(SALGADAS, { priceMode: 'own' });
    values.cells[id(11)] = '39,90';

    expect(Object.keys(productFormErrors(values, menu))).toEqual([`cell:${id(12)}`]);
    values.cells[id(10)] = 'abc';
    expect(Object.keys(productFormErrors(values, menu))).toContain(`cell:${id(10)}`);
  });

  it('variações: rótulo de 1 a 40, preço válido, de 1 a 10 linhas', () => {
    const values = filled(BEBIDAS);

    expect(productFormErrors(values, menu)).toEqual({ 'variant:0:price': 'Informe o preço' });
    values.variants[0]!.name = 'x'.repeat(41);
    values.variants[0]!.price = '6';
    expect(productFormErrors(values, menu)).toEqual({ 'variant:0:name': 'De 1 a 40 letras' });
    values.variants = [];
    expect(productFormErrors(values, menu).variants).toBe('Cadastre pelo menos uma variação');
    values.variants = Array.from({ length: 11 }, () => ({
      id: null,
      name: 'a',
      price: '1',
      active: true,
    }));
    expect(productFormErrors(values, menu).variants).toBe('No máximo 10');
  });
});

describe('criar', () => {
  it('com faixa', () => {
    const values = filled(SALGADAS, {
      tierId: id(30),
      description: ' Boa ',
      ingredientIds: [id(41), id(40)],
      featured: true,
    });

    expect(toCreateProduct(values, menu)).toEqual({
      categoryId: SALGADAS,
      name: 'Calabresa',
      description: 'Boa',
      featured: true,
      ingredientIds: [id(41), id(40)],
      tierId: id(30),
    });
  });

  it('com preço próprio: os tamanhos digitados, sem os vazios', () => {
    const values = filled(SALGADAS, { priceMode: 'own' });
    values.cells[id(11)] = '39,90';
    values.cells[id(12)] = '59';

    expect(toCreateProduct(values, menu)).toMatchObject({
      prices: [
        { sizeId: id(11), priceCents: 3990 },
        { sizeId: id(12), priceCents: 5900 },
      ],
    });
    expect(toCreateProduct(values, menu)).not.toHaveProperty('tierId');
  });

  it('sem grade: variações', () => {
    const values = filled(BEBIDAS);
    values.variants = [
      { id: null, name: ' 350 ml ', price: '6', active: true },
      { id: null, name: '2 L', price: '14,00', active: true },
    ];
    const input = toCreateProduct(values, menu);

    expect(input.variants).toEqual([
      { name: '350 ml', priceCents: 600 },
      { name: '2 L', priceCents: 1400 },
    ]);
  });
});

describe('editar', () => {
  const tiered = product(100, { categoryId: SALGADAS, name: 'Calabresa', tierId: id(30) });
  const own = product(101, {
    categoryId: SALGADAS,
    name: 'Margherita',
    prices: [
      { sizeId: id(11), priceCents: 3900 },
      { sizeId: id(12), priceCents: 5900 },
    ],
  });

  it('nada mudou: null', () => {
    expect(productChanges(tiered, toProductForm(menu, tiered), menu)).toBeNull();
    expect(productChanges(own, toProductForm(menu, own), menu)).toBeNull();
  });

  it('só o que mudou, com o version', () => {
    const values = toProductForm(menu, tiered);
    values.name = 'Calabresa 2';
    values.featured = true;

    expect(productChanges(tiered, values, menu)).toEqual({
      version: 3,
      name: 'Calabresa 2',
      featured: true,
    });
  });

  it('trocar a faixa manda só o tierId', () => {
    const values = toProductForm(menu, tiered);
    values.tierId = id(31);

    expect(productChanges(tiered, values, menu)).toEqual({ version: 3, tierId: id(31) });
  });

  it('da faixa para o preço próprio: tierId nulo e prices juntos', () => {
    const values = toProductForm(menu, tiered);
    values.priceMode = 'own';
    values.cells[id(11)] = '40';
    values.cells[id(12)] = '50';

    expect(productChanges(tiered, values, menu)).toEqual({
      version: 3,
      tierId: null,
      prices: [
        { sizeId: id(11), priceCents: 4000 },
        { sizeId: id(12), priceCents: 5000 },
      ],
    });
  });

  it('do preço próprio para a faixa: só o tierId', () => {
    const values = toProductForm(menu, own);
    values.priceMode = 'tier';
    values.tierId = id(30);

    expect(productChanges(own, values, menu)).toEqual({ version: 3, tierId: id(30) });
  });

  it('preço próprio alterado manda só os prices; igual, nada', () => {
    const values = toProductForm(menu, own);
    values.cells[id(12)] = '60,00';

    expect(productChanges(own, values, menu)).toMatchObject({
      version: 3,
      prices: expect.arrayContaining([{ sizeId: id(12), priceCents: 6000 }]) as unknown,
    });
    expect(productChanges(own, toProductForm(menu, own), menu)).toBeNull();
  });

  it('trocar de categoria da mesma grade', () => {
    const values = toProductForm(menu, tiered);
    values.categoryId = id(22);

    expect(productChanges(tiered, values, menu)).toEqual({ version: 3, categoryId: id(22) });
  });

  it('sujo é qualquer diferença do que foi gravado', () => {
    const values = toProductForm(menu, tiered);
    const saved = cloneForm(values);

    expect(isDirty(values, saved)).toBe(false);
    values.ingredientIds.push(id(40));
    expect(isDirty(values, saved)).toBe(true);
  });
});

describe('variações no editar', () => {
  const coca = product(100, {
    categoryId: BEBIDAS,
    variants: [
      variant(1, { name: '350 ml', priceCents: 600 }),
      variant(2, { name: '2 L', priceCents: 1400 }),
    ],
  });

  it('sem mudança, nada a gravar', () => {
    const plan = variantPlan(coca, toProductForm(menu, coca).variants);

    expect(plan).toEqual({ updates: [], creates: [], reorder: false });
  });

  it('só o que mudou vai, com o version da variação', () => {
    const rows = toProductForm(menu, coca).variants;
    rows[0]!.price = '6,50';
    rows[1]!.active = false;
    const plan = variantPlan(coca, rows);

    expect(plan.updates).toEqual([
      { id: id(1), input: { version: 2, priceCents: 650 } },
      { id: id(2), input: { version: 2, active: false } },
    ]);
  });

  it('linha nova no fim cria sem reordenar; no meio, reordena', () => {
    const rows = toProductForm(menu, coca).variants;
    const added = { id: null, name: '1 L', price: '9', active: true };

    expect(variantPlan(coca, [...rows, added])).toMatchObject({
      creates: [{ name: '1 L', priceCents: 900 }],
      reorder: false,
    });
    expect(variantPlan(coca, [rows[0]!, added, rows[1]!]).reorder).toBe(true);
  });

  it('trocar a ordem das antigas reordena', () => {
    const rows = toProductForm(menu, coca).variants;

    expect(variantPlan(coca, [rows[1]!, rows[0]!]).reorder).toBe(true);
  });
});

describe('adicionais', () => {
  it('os herdados são os da categoria, na ordem da ligação', () => {
    expect(inheritedGroups(menu, SALGADAS).map((g) => g.name)).toEqual(['Borda']);
    expect(inheritedGroups(menu, BEBIDAS)).toEqual([]);
  });

  it('o filtro da C4: grupo de grade só na mesma grade; combo só sem grade', () => {
    const names = (categoryId: string) =>
      groupsForProductCategory(menu, categoryId).map((g) => g.name);

    expect(names(SALGADAS)).toEqual(['Borda', 'Calda extra']);
    expect(names(BEBIDAS)).toEqual(['Calda extra', 'Escolha a bebida']);
    expect(names(id(25))).toEqual(['Calda extra']);
  });
});

describe('tela do cadastro (spec 015)', () => {
  it('resumo das seções fechadas', () => {
    const values = filled(SALGADAS, {
      description: 'Calabresa fatiada, cebola roxa, orégano e azeitonas pretas',
      ingredientIds: [id(41)],
      optionGroupIds: [id(51)],
      featured: true,
    });

    expect(sectionSummaries(values, menu)).toEqual({
      details: 'Calabresa fatiada, cebola roxa, orégano… · 1 ingrediente',
      options: 'Da categoria: Borda · + 1 deste produto',
      featured: 'Sim',
    });
  });

  it('resumo sem nada preenchido', () => {
    expect(sectionSummaries(filled(BEBIDAS), menu)).toEqual({
      details: 'Nenhuma',
      options: 'Nenhum',
      featured: 'Não',
    });
    expect(
      sectionSummaries(filled(BEBIDAS, { ingredientIds: [id(40), id(41), id(42)] }), menu).details,
    ).toBe('3 ingredientes');
  });

  it('a seção com erro abre; erro do essencial não abre nenhuma', () => {
    expect(sectionsWithErrors({ description: 'x', name: 'y' })).toEqual(['details']);
    expect(sectionsWithErrors({ name: 'y', tierId: 'z' })).toEqual([]);
  });

  it('os preços da faixa, só dos tamanhos ativos', () => {
    expect(tierPriceLine(menu, id(30))).toBe('Média R$ 40,00 · Grande R$ 50,00');
    expect(tierPriceLine(menu, '')).toBe('');
  });

  it('preço único só sem grade e com uma variação ativa', () => {
    const drink = filled(BEBIDAS);
    expect(isSinglePrice(drink, null)).toBe(true);
    expect(isSinglePrice(drink, gridFixture())).toBe(false);
    const two = filled(BEBIDAS, {
      variants: [...drink.variants, { id: null, name: '2 L', price: '14', active: true }],
    });
    expect(isSinglePrice(two, null)).toBe(false);
    const off = filled(BEBIDAS, { variants: [{ ...drink.variants[0]!, active: false }] });
    expect(isSinglePrice(off, null)).toBe(false);
  });

  it('cadastrar outro: limpa e mantém a categoria', () => {
    const next = nextProductForm(menu, filled(BEBIDAS, { description: 'Gelada' }));

    expect(next.categoryId).toBe(BEBIDAS);
    expect(next.name).toBe('');
    expect(next.description).toBe('');
    expect(next.variants).toEqual([
      { id: null, name: DEFAULT_VARIANT_NAME, price: '', active: true },
    ]);
  });

  it('preço da prévia: faixa, por tamanho e variações', () => {
    expect(previewPrice(filled(SALGADAS, { tierId: id(30) }), menu)).toEqual({
      cents: 4000,
      from: true,
    });
    const own = filled(SALGADAS, { priceMode: 'own' });
    own.cells[id(10)] = '10';
    own.cells[id(11)] = '39,90';
    expect(previewPrice(own, menu)).toEqual({ cents: 3990, from: false });
    const drink = filled(BEBIDAS);
    drink.variants[0]!.price = '6';
    expect(previewPrice(drink, menu)).toEqual({ cents: 600, from: false });
    expect(previewPrice(filled(SALGADAS), menu)).toEqual({ cents: null, from: false });
  });
});
