// Formulário de produto: valores da tela ↔ contrato.
import type { NewProduct } from '@foodflow/api-client';
import type { Product, StaffProductCatalog, UpdateProductInput } from '@foodflow/contracts';
import { parseReais } from '../pizza-catalog/money';
import { toVariantInput, type VariantFormValues } from './variant-form';

export type VariantRow = VariantFormValues;

export interface ProductFormValues {
  categoryId: string | null;
  name: string;
  description: string;
  featured: boolean;
  /** Só na criação. */
  variants: VariantRow[];
}

/** Sem produto, os valores de um novo: a primeira categoria e uma variação vazia. */
export function toProductForm(product?: Product, catalog?: StaffProductCatalog): ProductFormValues {
  if (!product) {
    return {
      categoryId: catalog?.categories[0]?.id ?? null,
      name: '',
      description: '',
      featured: false,
      variants: [{ name: '', price: '' }],
    };
  }
  return {
    categoryId: product.categoryId,
    name: product.name,
    description: product.description,
    featured: product.featured,
    variants: [],
  };
}

/** A primeira mensagem de erro, ou null. */
export function productFormError(values: ProductFormValues, creating: boolean): string | null {
  if (values.categoryId === null) return 'Escolha a categoria';
  if (values.name.trim() === '') return 'Informe o nome';
  if (!creating) return null;
  if (values.variants.length === 0) return 'Cadastre pelo menos uma variação';
  if (values.variants.some((row) => row.name.trim() === '')) {
    return 'Informe o nome de cada variação';
  }
  const bad = values.variants.find((row) => parseReais(row.price) === null);
  return bad ? `Preço inválido em ${bad.name.trim()}` : null;
}

/** Só com o form válido. */
export function toCreateProductInput(values: ProductFormValues): NewProduct {
  return {
    categoryId: values.categoryId ?? '',
    name: values.name.trim(),
    description: values.description.trim(),
    featured: values.featured,
    variants: values.variants.map(toVariantInput),
  };
}

/** Só o que mudou, sem o version; null se nada mudou. */
export function productChanges(
  before: Product,
  values: ProductFormValues,
): Omit<UpdateProductInput, 'version'> | null {
  const name = values.name.trim();
  const description = values.description.trim();
  const changes = {
    ...(values.categoryId !== null &&
      values.categoryId !== before.categoryId && { categoryId: values.categoryId }),
    ...(name !== before.name && { name }),
    ...(description !== before.description && { description }),
    ...(values.featured !== before.featured && { featured: values.featured }),
  };
  return Object.keys(changes).length === 0 ? null : changes;
}
