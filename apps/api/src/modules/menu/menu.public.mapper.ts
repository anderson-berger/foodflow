// Linhas do banco → PublicMenu (spec 013, seções 3.2, 4.3 e 6). Campo por campo: uma coluna
// nova não vaza na resposta. A visibilidade é decidida aqui, sobre as linhas ativas.
import type { PublicMenu } from '@foodflow/contracts';
import { compareProducts } from '@foodflow/menu-pricing';
import { imageUrl } from '../../platform/images/index.js';
import type { MenuRows } from './menu.public.repository.js';

type Product = PublicMenu['categories'][number]['products'][number];
type Group = PublicMenu['optionGroups'][number];
type Item = Group['items'][number];
type PricedSize = { sizeId: string; priceCents: number };

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

/** O banco guarda a chave; a URL sai de imageUrl. */
const toPhotoUrl = (key: string | null): string | null => (key === null ? null : imageUrl(key));

function groupBy<T, K>(list: readonly T[], key: (row: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const row of list) {
    const key_ = key(row);
    const bucket = map.get(key_);
    if (bucket) bucket.push(row);
    else map.set(key_, [row]);
  }
  return map;
}

export function toPublicMenu(rows: MenuRows): PublicMenu {
  const sizesByGrid = groupBy(rows.sizes, (size) => size.gridId);
  const grids = rows.grids
    .filter((grid) => (sizesByGrid.get(grid.id) ?? []).length > 0)
    .map((grid) => ({
      id: grid.id,
      name: grid.name,
      partLabel: grid.partLabel,
      partLabelPlural: grid.partLabelPlural,
      pricingRule: grid.pricingRule as PublicMenu['grids'][number]['pricingRule'],
      fractionOptionPricing:
        grid.fractionOptionPricing as PublicMenu['grids'][number]['fractionOptionPricing'],
      allowMixedCategories: grid.allowMixedCategories,
      sizes: (sizesByGrid.get(grid.id) ?? []).map((size) => ({
        id: size.id,
        name: size.name,
        diameterCm: size.diameterCm,
        slices: size.slices,
        maxParts: size.maxParts,
      })),
    }));
  const gridById = new Map(grids.map((grid) => [grid.id, grid]));

  // Preço por (faixa ou produto, tamanho).
  const tierPrice = new Map(
    rows.tierPrices.map((row) => [`${row.tierId}:${row.sizeId}`, row.priceCents]),
  );
  const ownPrice = new Map(
    rows.productPrices.map((row) => [`${row.productId}:${row.sizeId}`, row.priceCents]),
  );

  const variantsByProduct = groupBy(rows.variants, (variant) => variant.productId);
  const ingredientsByProduct = groupBy(rows.ingredients, (row) => row.productId);
  const productsById = new Map(rows.products.map((product) => [product.id, product]));
  const variantsById = new Map(rows.variants.map((variant) => [variant.id, variant]));

  // ── Grupos ──────────────────────────────────────────────────────
  const itemPricesByItem = groupBy(rows.itemPrices, (row) => row.itemId);
  const itemsByGroup = groupBy(rows.items, (item) => item.groupId);
  const allGroups: Group[] = rows.groups.map((group) => {
    const sizes = group.gridId ? (gridById.get(group.gridId)?.sizes ?? []) : [];
    const items = (itemsByGroup.get(group.id) ?? [])
      .flatMap((item): (Item & { sort: number })[] => {
        if (item.variantId !== null) {
          // Opção de combo: só com a variação ativa e o produto dela ativo.
          const variant = variantsById.get(item.variantId);
          const product = variant && productsById.get(variant.productId);
          if (!variant || !product) return [];
          const siblings = variantsByProduct.get(product.id) ?? [];
          return [
            {
              id: item.id,
              name: siblings.length > 1 ? `${product.name} ${variant.name}` : product.name,
              priceCents: item.priceCents,
              prices: [],
              productId: product.id,
              variantId: variant.id,
              soldOut: item.soldOutNow || variant.soldOutNow || product.soldOutNow,
              sort: item.sort,
            },
          ];
        }
        const prices: PricedSize[] = sizes.flatMap((size) => {
          const found = (itemPricesByItem.get(item.id) ?? []).find((p) => p.sizeId === size.id);
          return found ? [{ sizeId: size.id, priceCents: found.priceCents }] : [];
        });
        return [
          {
            id: item.id,
            name: item.name ?? '',
            priceCents: group.gridId ? null : item.priceCents,
            prices: group.gridId ? prices : [],
            productId: null,
            variantId: null,
            soldOut: item.soldOutNow,
            sort: item.sort,
          },
        ];
      })
      .sort((a, b) => a.sort - b.sort || collator.compare(a.name, b.name))
      .map(({ id, name, priceCents, prices, productId, variantId, soldOut }) => ({
        id,
        name,
        priceCents,
        prices,
        productId,
        variantId,
        soldOut,
      }));
    return {
      id: group.id,
      name: group.name,
      minSelect: group.minSelect,
      maxSelect: group.maxSelect,
      gridId: group.gridId,
      allowPerPart: group.allowPerPart,
      items,
    };
  });
  const optionGroups = allGroups.filter((group) => group.items.length > 0);
  const visibleGroups = new Set(optionGroups.map((group) => group.id));

  const linkedGroups = (owner: 'categoryId' | 'productId', id: string): string[] =>
    rows.links
      .filter((link) => link[owner] === id && visibleGroups.has(link.groupId))
      .map((link) => link.groupId);

  // ── Categorias e produtos ───────────────────────────────────────
  const productsByCategory = groupBy(rows.products, (product) => product.categoryId);
  const categories = rows.categories.flatMap((category) => {
    if (category.gridId && !gridById.has(category.gridId)) return [];
    const grid = category.gridId ? gridById.get(category.gridId) : undefined;

    const products = (productsByCategory.get(category.id) ?? []).flatMap((product): Product[] => {
      let prices: PricedSize[] = [];
      let variants: Product['variants'] = [];
      if (grid) {
        // Preço efetivo em todo tamanho ativo da grade (decisão 175).
        for (const size of grid.sizes) {
          const cents = product.tierId
            ? tierPrice.get(`${product.tierId}:${size.id}`)
            : ownPrice.get(`${product.id}:${size.id}`);
          if (cents === undefined) return [];
          prices.push({ sizeId: size.id, priceCents: cents });
        }
      } else {
        variants = (variantsByProduct.get(product.id) ?? []).map((variant) => ({
          id: variant.id,
          name: variant.name,
          priceCents: variant.priceCents,
          soldOut: variant.soldOutNow,
        }));
        if (variants.length === 0) return [];
        prices = [];
      }
      return [
        {
          id: product.id,
          name: product.name,
          description: product.description,
          ingredients: (ingredientsByProduct.get(product.id) ?? []).map((row) => row.name),
          color: product.color,
          featured: product.featured,
          photoUrl: toPhotoUrl(product.photoKey),
          soldOut: product.soldOutNow,
          prices,
          variants,
          optionGroupIds: linkedGroups('productId', product.id),
        },
      ];
    });
    if (products.length === 0) return [];
    return [
      {
        id: category.id,
        name: category.name,
        gridId: category.gridId,
        optionGroupIds: linkedGroups('categoryId', category.id),
        products: products.sort(compareProducts),
      },
    ];
  });

  return { grids, categories, optionGroups };
}
