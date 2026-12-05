// HTTP do admin do catálogo de produtos (spec 004, 9.2): contrato, permissão e chamada do service.
import {
  CategoryIdParams,
  ConfirmImageInput,
  CreateProductCategoryInput,
  CreateProductInput,
  CreateProductOptionGroupInput,
  CreateProductOptionItemInput,
  CreateProductVariantInput,
  ProductGroupIdParams,
  ProductIdParams,
  ProductItemIdParams,
  ReorderInput,
  SetProductOptionGroupsInput,
  UpdateProductCategoryInput,
  UpdateProductInput,
  UpdateProductOptionGroupInput,
  UpdateProductOptionItemInput,
  UpdateProductVariantInput,
  VariantIdParams,
} from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import {
  createCategory,
  createGroup,
  createItem,
  createProduct,
  createVariant,
  getStaffProductCatalog,
  putProductPhoto,
  removeProductPhoto,
  reorderCategories,
  reorderGroups,
  reorderItems,
  reorderProducts,
  reorderVariants,
  setProductGroups,
  updateCategory,
  updateGroup,
  updateItem,
  updateProduct,
  updateVariant,
} from './product-catalog.service.js';

const serviceContext = (c: Context<AppEnv>): ServiceContext => ({
  ...c.get('auth'),
  clock: c.get('clock'),
});

export function registerProductCatalogRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'get', path: '/staff/products/catalog', permission: 'catalog.read' },
    {},
    async (c) => c.json(await getStaffProductCatalog(serviceContext(c))),
  );

  route(
    app,
    { method: 'post', path: '/staff/products/categories', permission: 'catalog.manage' },
    { body: CreateProductCategoryInput },
    async (c, { body }) => c.json(await createCategory(serviceContext(c), body), 201),
  );

  route(
    app,
    { method: 'put', path: '/staff/products/categories/order', permission: 'catalog.manage' },
    { body: ReorderInput },
    async (c, { body }) => c.json(await reorderCategories(serviceContext(c), body.ids)),
  );

  route(
    app,
    {
      method: 'patch',
      path: '/staff/products/categories/:categoryId',
      permission: 'catalog.manage',
    },
    { params: CategoryIdParams, body: UpdateProductCategoryInput },
    async (c, { params, body }) =>
      c.json(await updateCategory(serviceContext(c), params.categoryId, body)),
  );

  route(
    app,
    { method: 'post', path: '/staff/products/products', permission: 'catalog.manage' },
    { body: CreateProductInput },
    async (c, { body }) => c.json(await createProduct(serviceContext(c), body), 201),
  );

  route(
    app,
    { method: 'patch', path: '/staff/products/products/:productId', permission: 'catalog.manage' },
    { params: ProductIdParams, body: UpdateProductInput },
    async (c, { params, body }) =>
      c.json(await updateProduct(serviceContext(c), params.productId, body)),
  );

  route(
    app,
    {
      method: 'put',
      path: '/staff/products/products/:productId/photo',
      permission: 'catalog.manage',
    },
    { params: ProductIdParams, body: ConfirmImageInput },
    async (c, { params, body }) =>
      c.json(
        await putProductPhoto(serviceContext(c), c.get('imageStorage'), params.productId, body.key),
      ),
  );

  route(
    app,
    {
      method: 'delete',
      path: '/staff/products/products/:productId/photo',
      permission: 'catalog.manage',
    },
    { params: ProductIdParams },
    async (c, { params }) => c.json(await removeProductPhoto(serviceContext(c), params.productId)),
  );

  route(
    app,
    {
      method: 'put',
      path: '/staff/products/categories/:categoryId/products/order',
      permission: 'catalog.manage',
    },
    { params: CategoryIdParams, body: ReorderInput },
    async (c, { params, body }) =>
      c.json(await reorderProducts(serviceContext(c), params.categoryId, body.ids)),
  );

  route(
    app,
    {
      method: 'post',
      path: '/staff/products/products/:productId/variants',
      permission: 'catalog.manage',
    },
    { params: ProductIdParams, body: CreateProductVariantInput },
    async (c, { params, body }) =>
      c.json(await createVariant(serviceContext(c), params.productId, body), 201),
  );

  route(
    app,
    { method: 'patch', path: '/staff/products/variants/:variantId', permission: 'catalog.manage' },
    { params: VariantIdParams, body: UpdateProductVariantInput },
    async (c, { params, body }) =>
      c.json(await updateVariant(serviceContext(c), params.variantId, body)),
  );

  route(
    app,
    {
      method: 'put',
      path: '/staff/products/products/:productId/variants/order',
      permission: 'catalog.manage',
    },
    { params: ProductIdParams, body: ReorderInput },
    async (c, { params, body }) =>
      c.json(await reorderVariants(serviceContext(c), params.productId, body.ids)),
  );

  route(
    app,
    { method: 'post', path: '/staff/products/option-groups', permission: 'catalog.manage' },
    { body: CreateProductOptionGroupInput },
    async (c, { body }) => c.json(await createGroup(serviceContext(c), body), 201),
  );

  // As rotas de ordem vêm antes das de :groupId, para "order" não ser lido como id.
  route(
    app,
    { method: 'put', path: '/staff/products/option-groups/order', permission: 'catalog.manage' },
    { body: ReorderInput },
    async (c, { body }) => c.json(await reorderGroups(serviceContext(c), body.ids)),
  );

  route(
    app,
    {
      method: 'patch',
      path: '/staff/products/option-groups/:groupId',
      permission: 'catalog.manage',
    },
    { params: ProductGroupIdParams, body: UpdateProductOptionGroupInput },
    async (c, { params, body }) =>
      c.json(await updateGroup(serviceContext(c), params.groupId, body)),
  );

  route(
    app,
    {
      method: 'post',
      path: '/staff/products/option-groups/:groupId/items',
      permission: 'catalog.manage',
    },
    { params: ProductGroupIdParams, body: CreateProductOptionItemInput },
    async (c, { params, body }) =>
      c.json(await createItem(serviceContext(c), params.groupId, body), 201),
  );

  route(
    app,
    {
      method: 'patch',
      path: '/staff/products/option-items/:itemId',
      permission: 'catalog.manage',
    },
    { params: ProductItemIdParams, body: UpdateProductOptionItemInput },
    async (c, { params, body }) => c.json(await updateItem(serviceContext(c), params.itemId, body)),
  );

  route(
    app,
    {
      method: 'put',
      path: '/staff/products/option-groups/:groupId/items/order',
      permission: 'catalog.manage',
    },
    { params: ProductGroupIdParams, body: ReorderInput },
    async (c, { params, body }) =>
      c.json(await reorderItems(serviceContext(c), params.groupId, body.ids)),
  );

  route(
    app,
    {
      method: 'put',
      path: '/staff/products/products/:productId/option-groups',
      permission: 'catalog.manage',
    },
    { params: ProductIdParams, body: SetProductOptionGroupsInput },
    async (c, { params, body }) =>
      c.json(await setProductGroups(serviceContext(c), params.productId, body.groupIds)),
  );
}
