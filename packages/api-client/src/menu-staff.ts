// /api/staff/menu (spec 013, seção 7): grades, tamanhos, faixas, categorias e ingredientes.
import {
  MenuCategory,
  MenuProduct,
  MenuVariant,
  MenuGrid,
  MenuIngredient,
  MenuOptionGroup,
  MenuOptionItem,
  MenuSize,
  MenuTier,
  StaffMenu,
  type CreateCategoryInput,
  type CreateGridInput,
  type ConfirmImageInput,
  type CreateIngredientInput,
  type CreateMenuOptionGroupInput,
  type CreateMenuOptionItemInput,
  type CreateMenuProductInput,
  type CreateMenuVariantInput,
  type SetOptionGroupLinksInput,
  type SetProductIngredientsInput,
  type UpdateMenuOptionGroupInput,
  type UpdateMenuOptionItemInput,
  type UpdateMenuProductInput,
  type UpdateMenuVariantInput,
  type CreateSizeInput,
  type CreateTierInput,
  type UpdateCategoryInput,
  type UpdateGridInput,
  type UpdateIngredientInput,
  type UpdateSizeInput,
  type UpdateTierInput,
} from '@foodflow/contracts';
import { z } from 'zod';
import type { Request } from './http.js';

/** Na criação, os campos com padrão no contrato podem ser omitidos. */
export type NewMenuGrid = z.input<typeof CreateGridInput>;
export type NewMenuSize = z.input<typeof CreateSizeInput>;
export type NewMenuTier = z.input<typeof CreateTierInput>;
export type NewMenuCategory = z.input<typeof CreateCategoryInput>;
export type NewMenuIngredient = z.input<typeof CreateIngredientInput>;
export type NewMenuProduct = z.input<typeof CreateMenuProductInput>;
export type NewMenuOptionGroup = z.input<typeof CreateMenuOptionGroupInput>;

const base = '/staff/menu';
const at = (kind: string, id: string) => `${base}/${kind}/${encodeURIComponent(id)}`;
const put = (ids: string[]) => ({ method: 'PUT', body: { ids } }) as const;

export function menuStaffApi(request: Request) {
  return {
    getStaffMenu: () => request(base, StaffMenu),

    createMenuGrid: (input: NewMenuGrid) =>
      request(`${base}/grids`, MenuGrid, { method: 'POST', body: input }),
    updateMenuGrid: (gridId: string, input: UpdateGridInput) =>
      request(at('grids', gridId), MenuGrid, { method: 'PATCH', body: input }),
    reorderMenuGrids: (ids: string[]) =>
      request(`${base}/grids/order`, z.array(MenuGrid), put(ids)),

    createMenuSize: (input: NewMenuSize) =>
      request(`${base}/sizes`, MenuSize, { method: 'POST', body: input }),
    updateMenuSize: (sizeId: string, input: UpdateSizeInput) =>
      request(at('sizes', sizeId), MenuSize, { method: 'PATCH', body: input }),
    reorderMenuSizes: (gridId: string, ids: string[]) =>
      request(`${at('grids', gridId)}/sizes/order`, z.array(MenuSize), put(ids)),

    createMenuTier: (input: NewMenuTier) =>
      request(`${base}/tiers`, MenuTier, { method: 'POST', body: input }),
    updateMenuTier: (tierId: string, input: UpdateTierInput) =>
      request(at('tiers', tierId), MenuTier, { method: 'PATCH', body: input }),
    reorderMenuTiers: (gridId: string, ids: string[]) =>
      request(`${at('grids', gridId)}/tiers/order`, z.array(MenuTier), put(ids)),

    createMenuCategory: (input: NewMenuCategory) =>
      request(`${base}/categories`, MenuCategory, { method: 'POST', body: input }),
    updateMenuCategory: (categoryId: string, input: UpdateCategoryInput) =>
      request(at('categories', categoryId), MenuCategory, { method: 'PATCH', body: input }),
    reorderMenuCategories: (ids: string[]) =>
      request(`${base}/categories/order`, z.array(MenuCategory), put(ids)),

    createMenuIngredient: (input: NewMenuIngredient) =>
      request(`${base}/ingredients`, MenuIngredient, { method: 'POST', body: input }),
    updateMenuIngredient: (ingredientId: string, input: UpdateIngredientInput) =>
      request(at('ingredients', ingredientId), MenuIngredient, { method: 'PATCH', body: input }),
    deleteMenuIngredient: (ingredientId: string) =>
      request(at('ingredients', ingredientId), z.undefined(), { method: 'DELETE' }),

    createMenuProduct: (input: NewMenuProduct) =>
      request(`${base}/products`, MenuProduct, { method: 'POST', body: input }),
    updateMenuProduct: (productId: string, input: UpdateMenuProductInput) =>
      request(at('products', productId), MenuProduct, { method: 'PATCH', body: input }),
    setMenuProductIngredients: (productId: string, input: SetProductIngredientsInput) =>
      request(`${at('products', productId)}/ingredients`, MenuProduct, {
        method: 'PUT',
        body: input,
      }),
    putMenuProductPhoto: (productId: string, input: ConfirmImageInput) =>
      request(`${at('products', productId)}/photo`, MenuProduct, { method: 'PUT', body: input }),
    deleteMenuProductPhoto: (productId: string) =>
      request(`${at('products', productId)}/photo`, MenuProduct, { method: 'DELETE' }),

    createMenuVariant: (productId: string, input: CreateMenuVariantInput) =>
      request(`${at('products', productId)}/variants`, MenuVariant, {
        method: 'POST',
        body: input,
      }),
    updateMenuVariant: (variantId: string, input: UpdateMenuVariantInput) =>
      request(at('variants', variantId), MenuVariant, { method: 'PATCH', body: input }),
    reorderMenuVariants: (productId: string, ids: string[]) =>
      request(`${at('products', productId)}/variants/order`, z.array(MenuVariant), put(ids)),

    createMenuOptionGroup: (input: NewMenuOptionGroup) =>
      request(`${base}/option-groups`, MenuOptionGroup, { method: 'POST', body: input }),
    updateMenuOptionGroup: (groupId: string, input: UpdateMenuOptionGroupInput) =>
      request(at('option-groups', groupId), MenuOptionGroup, { method: 'PATCH', body: input }),
    reorderMenuOptionGroups: (ids: string[]) =>
      request(`${base}/option-groups/order`, z.array(MenuOptionGroup), put(ids)),

    createMenuOptionItem: (groupId: string, input: CreateMenuOptionItemInput) =>
      request(`${at('option-groups', groupId)}/items`, MenuOptionItem, {
        method: 'POST',
        body: input,
      }),
    updateMenuOptionItem: (itemId: string, input: UpdateMenuOptionItemInput) =>
      request(at('option-items', itemId), MenuOptionItem, { method: 'PATCH', body: input }),
    reorderMenuOptionItems: (groupId: string, ids: string[]) =>
      request(`${at('option-groups', groupId)}/items/order`, z.array(MenuOptionItem), put(ids)),

    setMenuCategoryOptionGroups: (categoryId: string, input: SetOptionGroupLinksInput) =>
      request(`${at('categories', categoryId)}/option-groups`, MenuCategory, {
        method: 'PUT',
        body: input,
      }),
    setMenuProductOptionGroups: (productId: string, input: SetOptionGroupLinksInput) =>
      request(`${at('products', productId)}/option-groups`, MenuProduct, {
        method: 'PUT',
        body: input,
      }),

    applyMenuPizzeriaStarter: () =>
      request(`${base}/starter/pizzeria`, StaffMenu, { method: 'POST' }),
  };
}
