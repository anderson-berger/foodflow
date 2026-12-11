// Modelo de pizzaria (spec 013, decisão 174, C8): grade, categorias, borda e ingredientes comuns.
// Só entra num cardápio vazio. Faixa, produto e preço dos sabores ficam com o dono.
import type { StaffMenu } from '@foodflow/contracts';
import { withTenant } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { newId } from '../../platform/ids.js';
import { lockMenu } from './menu.lock.js';
import { toStaffMenu } from './menu.mapper.js';
import * as repo from './menu.repository.js';
import { nameKey } from './menu.service.js';

/** O que o modelo cria, em texto, para a revisão e para o teste. */
export const PIZZERIA_STARTER = {
  grid: {
    name: 'Pizza',
    partLabel: 'sabor',
    partLabelPlural: 'sabores',
    pricingRule: 'highest',
    fractionOptionPricing: 'full',
    allowMixedCategories: true,
  },
  sizes: [
    { name: 'Broto', diameterCm: 25, slices: 4, maxParts: 1 },
    { name: 'Média', diameterCm: 30, slices: 6, maxParts: 2 },
    { name: 'Grande', diameterCm: 35, slices: 8, maxParts: 3 },
  ],
  categories: ['Pizzas salgadas', 'Pizzas doces'],
  group: {
    name: 'Borda',
    minSelect: 0,
    maxSelect: 1,
    // Um preço por tamanho, na ordem de `sizes`.
    items: [
      { name: 'Catupiry', prices: [800, 1000, 1200] },
      { name: 'Cheddar', prices: [800, 1000, 1200] },
      { name: 'Chocolate', prices: [800, 1000, 1200] },
    ],
  },
  ingredients: [
    'Mussarela',
    'Calabresa',
    'Cebola',
    'Tomate',
    'Manjericão',
    'Orégano',
    'Azeitona',
    'Presunto',
    'Ovo',
    'Ervilha',
    'Milho',
    'Palmito',
    'Catupiry',
    'Cheddar',
    'Provolone',
    'Parmesão',
    'Gorgonzola',
    'Frango desfiado',
    'Bacon',
    'Pepperoni',
    'Lombo canadense',
    'Atum',
    'Champignon',
    'Pimentão',
    'Rúcula',
    'Tomate seco',
    'Alho',
    'Brócolis',
    'Chocolate',
    'Morango',
    'Banana',
    'Canela',
    'Goiabada',
    'Leite condensado',
  ],
} as const;

/** Tudo numa transação, com a trava. Responde com o cardápio inteiro. */
export function applyPizzeriaStarter(ctx: ServiceContext): Promise<StaffMenu> {
  return withTenant(ctx, async (tx) => {
    await lockMenu(tx);
    if ((await repo.listGrids(tx)).length > 0 || (await repo.listCategories(tx)).length > 0) {
      throw new AppError('menu_not_empty');
    }
    const starter = PIZZERIA_STARTER;

    const grid = await repo.insertGrid(tx, { id: newId(), ...starter.grid, sort: 0 });
    const sizes = [];
    for (const [sort, size] of starter.sizes.entries()) {
      sizes.push(
        await repo.insertSize(tx, { id: newId(), gridId: grid.id, ...size, sort, active: true }),
      );
    }

    const categories = [];
    for (const [sort, name] of starter.categories.entries()) {
      categories.push(await repo.insertCategory(tx, { id: newId(), name, gridId: grid.id, sort }));
    }

    const { items, ...fields } = starter.group;
    const group = await repo.insertOptionGroup(tx, {
      id: newId(),
      ...fields,
      gridId: grid.id,
      allowPerPart: false,
      sort: 0,
      active: true,
    });
    for (const [sort, item] of items.entries()) {
      const itemId = newId();
      await repo.insertOptionItem(tx, {
        id: itemId,
        groupId: group.id,
        name: item.name,
        sort,
        active: true,
      });
      await repo.replaceOptionItemPrices(
        tx,
        itemId,
        sizes.map((size, index) => ({ sizeId: size.id, priceCents: item.prices[index]! })),
      );
    }
    for (const category of categories) {
      await repo.replaceOptionLinks(tx, { categoryId: category.id }, [group.id]);
    }

    // Um ingrediente que o dono já cadastrou fica como está.
    const taken = new Set((await repo.listIngredients(tx)).map((row) => nameKey(row.name)));
    for (const name of starter.ingredients) {
      if (!taken.has(nameKey(name))) await repo.insertIngredient(tx, { id: newId(), name });
    }
    return toStaffMenu(await repo.loadStaffMenu(tx));
  });
}
