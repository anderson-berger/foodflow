// /api/staff/menu (spec 013, seção 7): grades, tamanhos, faixas, categorias e ingredientes.
import {
  MenuCategory,
  MenuGrid,
  MenuIngredient,
  MenuSize,
  MenuTier,
  StaffMenu,
  type CreateCategoryInput,
  type CreateGridInput,
  type CreateIngredientInput,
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
  };
}
