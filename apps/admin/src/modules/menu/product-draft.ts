// O rascunho do produto novo (spec 017, decisão 192): o formulário guardado no navegador, por
// pessoa e por restaurante. A foto não entra. Tudo aqui é puro, menos o acesso ao localStorage.
import type { StaffMenu } from '@foodflow/contracts';
import {
  allowedCategories,
  changeCategory,
  cloneForm,
  defaultCategoryId,
  gridOfCategory,
  groupsForProductCategory,
  DEFAULT_VARIANT_NAME,
  type ProductFormValues,
} from './product-form';

export const PRODUCT_DRAFT_KEY = 'ff.admin.product-draft.v1';

export interface ProductDraft {
  v: 1;
  savedAt: string;
  values: ProductFormValues;
  /** Havia uma foto escolhida; ela não foi guardada. */
  hadPhoto: boolean;
}

/** Sem os dois ids não há rascunho. */
export function draftKey(tenantId?: string | null, accountId?: string | null): string | null {
  return tenantId && accountId ? `${PRODUCT_DRAFT_KEY}:${tenantId}:${accountId}` : null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function isValues(value: unknown): value is ProductFormValues {
  if (!isRecord(value)) return false;
  if (typeof value.name !== 'string' || typeof value.description !== 'string') return false;
  if (typeof value.categoryId !== 'string' || typeof value.featured !== 'boolean') return false;
  if (!isStrings(value.ingredientIds) || !isStrings(value.optionGroupIds)) return false;
  if (value.priceMode !== 'tier' && value.priceMode !== 'own') return false;
  if (typeof value.tierId !== 'string') return false;
  if (
    !isRecord(value.cells) ||
    !Object.values(value.cells).every((cell) => typeof cell === 'string')
  )
    return false;
  return (
    Array.isArray(value.variants) &&
    value.variants.every(
      (row) =>
        isRecord(row) &&
        typeof row.name === 'string' &&
        typeof row.price === 'string' &&
        typeof row.active === 'boolean',
    )
  );
}

export function clearDraft(key: string | null): void {
  if (!key) return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Sem localStorage, não há o que apagar.
  }
}

/** O rascunho guardado; JSON inválido, outra versão ou forma errada: apaga e devolve null. */
export function readDraft(key: string | null): ProductDraft | null {
  if (!key) return null;
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return null;
  }
  if (raw === null) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (
      isRecord(data) &&
      data.v === 1 &&
      typeof data.savedAt === 'string' &&
      typeof data.hadPhoto === 'boolean' &&
      isValues(data.values)
    ) {
      return data as unknown as ProductDraft;
    }
  } catch {
    // Cai no apagar abaixo.
  }
  clearDraft(key);
  return null;
}

export function writeDraft(key: string | null, values: ProductFormValues, hadPhoto: boolean): void {
  if (!key) return;
  const draft: ProductDraft = {
    v: 1,
    savedAt: new Date().toISOString(),
    values: cloneForm(values),
    hadPhoto,
  };
  try {
    localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Cota cheia ou navegação privada: o formulário funciona, só não lembra.
  }
}

/** O texto do botão da lista: "Continuar: Calabresa", ou "Continuar produto" sem nome. */
export function continueLabel(draft: ProductDraft): string {
  const name = draft.values.name.trim();
  if (name === '') return 'Continuar produto';
  return `Continuar: ${name.length > 24 ? `${name.slice(0, 24)}…` : name}`;
}

/** Confere o rascunho contra o cardápio de hoje. `changed`: algo saiu ou foi trocado. */
export function restoreDraft(
  menu: StaffMenu,
  draft: ProductDraft,
): { values: ProductFormValues; changed: boolean } {
  let values = cloneForm(draft.values);
  let changed = false;

  if (!allowedCategories(menu, null).some((category) => category.id === values.categoryId)) {
    // Categoria que sumiu: a padrão, com o preço recomeçado.
    values = changeCategory(menu, { ...values, categoryId: '' }, defaultCategoryId(menu));
    changed = true;
  }

  const grid = gridOfCategory(menu, values.categoryId);
  if (
    values.tierId !== '' &&
    !menu.tiers.some((t) => t.id === values.tierId && t.gridId === grid?.id)
  ) {
    values.tierId = '';
    changed = true;
  }

  const cells: Record<string, string> = {};
  for (const size of grid?.sizes ?? []) cells[size.id] = values.cells[size.id] ?? '';
  if (Object.entries(values.cells).some(([id, text]) => text !== '' && !(id in cells))) {
    changed = true;
  }
  values.cells = cells;

  // As linhas ficam, mas viram novas: o produto ainda não existe.
  values.variants = grid
    ? []
    : (values.variants.length > 0
        ? values.variants
        : [{ id: null, name: DEFAULT_VARIANT_NAME, price: '', active: true }]
      ).map((row) => ({ ...row, id: null }));

  const ingredients = new Set(menu.ingredients.map((ingredient) => ingredient.id));
  const keptIngredients = values.ingredientIds.filter((id) => ingredients.has(id));
  const groups = new Set(groupsForProductCategory(menu, values.categoryId).map((g) => g.id));
  const keptGroups = values.optionGroupIds.filter((id) => groups.has(id));
  if (
    keptIngredients.length !== values.ingredientIds.length ||
    keptGroups.length !== values.optionGroupIds.length
  ) {
    changed = true;
  }
  values.ingredientIds = keptIngredients;
  values.optionGroupIds = keptGroups;

  return { values, changed };
}
