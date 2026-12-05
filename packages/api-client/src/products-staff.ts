// /api/staff/products (spec 004, seção 8).
import {
  Product,
  ProductCategory,
  ProductOptionGroup,
  ProductOptionItem,
  ProductVariant,
  StaffProductCatalog,
  type ConfirmImageInput,
  type CreateProductCategoryInput,
  type CreateProductInput,
  type CreateProductOptionGroupInput,
  type CreateProductOptionItemInput,
  type CreateProductVariantInput,
  type UpdateProductCategoryInput,
  type UpdateProductInput,
  type UpdateProductOptionGroupInput,
  type UpdateProductOptionItemInput,
  type UpdateProductVariantInput,
} from '@foodflow/contracts';
import { z } from 'zod';
import type { Request } from './http.js';

/** Na criação, os campos com padrão no contrato podem ser omitidos. */
export type NewProduct = z.input<typeof CreateProductInput>;
export type NewProductCategory = z.input<typeof CreateProductCategoryInput>;
export type NewProductVariant = z.input<typeof CreateProductVariantInput>;
export type NewProductOptionGroup = z.input<typeof CreateProductOptionGroupInput>;
export type NewProductOptionItem = z.input<typeof CreateProductOptionItemInput>;

const base = '/staff/products';
const at = (kind: string, id: string) => `${base}/${kind}/${encodeURIComponent(id)}`;
const put = (ids: string[]) => ({ method: 'PUT', body: { ids } }) as const;

export function productsStaffApi(request: Request) {
  return {
    getStaffProductCatalog: () => request(`${base}/catalog`, StaffProductCatalog),

    createProductCategory: (input: NewProductCategory) =>
      request(`${base}/categories`, ProductCategory, { method: 'POST', body: input }),
    updateProductCategory: (categoryId: string, input: UpdateProductCategoryInput) =>
      request(at('categories', categoryId), ProductCategory, { method: 'PATCH', body: input }),
    reorderProductCategories: (ids: string[]) =>
      request(`${base}/categories/order`, z.array(ProductCategory), put(ids)),

    createProduct: (input: NewProduct) =>
      request(`${base}/products`, Product, { method: 'POST', body: input }),
    updateProduct: (productId: string, input: UpdateProductInput) =>
      request(at('products', productId), Product, { method: 'PATCH', body: input }),
    putProductPhoto: (productId: string, input: ConfirmImageInput) =>
      request(`${at('products', productId)}/photo`, Product, { method: 'PUT', body: input }),
    deleteProductPhoto: (productId: string) =>
      request(`${at('products', productId)}/photo`, Product, { method: 'DELETE' }),
    reorderProducts: (categoryId: string, ids: string[]) =>
      request(`${at('categories', categoryId)}/products/order`, z.array(Product), put(ids)),

    createProductVariant: (productId: string, input: NewProductVariant) =>
      request(`${at('products', productId)}/variants`, ProductVariant, {
        method: 'POST',
        body: input,
      }),
    updateProductVariant: (variantId: string, input: UpdateProductVariantInput) =>
      request(at('variants', variantId), ProductVariant, { method: 'PATCH', body: input }),
    reorderProductVariants: (productId: string, ids: string[]) =>
      request(`${at('products', productId)}/variants/order`, z.array(ProductVariant), put(ids)),

    setProductOptionGroups: (productId: string, groupIds: string[]) =>
      request(`${at('products', productId)}/option-groups`, Product, {
        method: 'PUT',
        body: { groupIds },
      }),

    createProductOptionGroup: (input: NewProductOptionGroup) =>
      request(`${base}/option-groups`, ProductOptionGroup, { method: 'POST', body: input }),
    updateProductOptionGroup: (groupId: string, input: UpdateProductOptionGroupInput) =>
      request(at('option-groups', groupId), ProductOptionGroup, { method: 'PATCH', body: input }),
    reorderProductOptionGroups: (ids: string[]) =>
      request(`${base}/option-groups/order`, z.array(ProductOptionGroup), put(ids)),

    createProductOptionItem: (groupId: string, input: NewProductOptionItem) =>
      request(`${at('option-groups', groupId)}/items`, ProductOptionItem, {
        method: 'POST',
        body: input,
      }),
    updateProductOptionItem: (itemId: string, input: UpdateProductOptionItemInput) =>
      request(at('option-items', itemId), ProductOptionItem, { method: 'PATCH', body: input }),
    reorderProductOptionItems: (groupId: string, ids: string[]) =>
      request(`${at('option-groups', groupId)}/items/order`, z.array(ProductOptionItem), put(ids)),
  };
}
