// As regras do montador (spec 001, 001c, itens 2 a 5). As telas só ligam botões a este
// estado; o preço e os textos vêm do pizza-pricing, o mesmo cálculo do servidor.
import type { PizzaCategory, PizzaItemInput, PublicPizzaCatalog } from '@foodflow/contracts';
import { quotePizza } from '@foodflow/pizza-pricing';
import { computed, readonly, shallowRef, type Ref } from 'vue';

type Size = PublicPizzaCatalog['sizes'][number];
type Group = PublicPizzaCatalog['optionGroups'][number];

/** Por itemId: as frações que levam a opção, ou null para a pizza inteira. */
type Options = ReadonlyMap<string, number[] | null>;

export interface GroupCost {
  groupId: string;
  name: string;
  cents: number;
}

export interface Breakdown {
  pizzaCents: number;
  groups: GroupCost[];
}

/** O primeiro tamanho que aceita dividir a pizza; sem nenhum, o primeiro. */
const defaultSize = (catalog: PublicPizzaCatalog): Size | undefined =>
  catalog.sizes.find((size) => size.maxFlavors >= 2) ?? catalog.sizes[0];

/** Cada grupo obrigatório sem escolha ganha a primeira opção grátis no tamanho, se houver. */
function withRequiredDefaults(
  catalog: PublicPizzaCatalog,
  sizeId: string,
  options: Options,
): Options {
  const result = new Map(options);
  for (const group of catalog.optionGroups) {
    if (group.minSelect !== 1 || group.items.some((item) => result.has(item.id))) continue;
    const free = group.items.find(
      (item) =>
        !item.soldOut &&
        item.prices.some((price) => price.sizeId === sizeId && price.priceCents === 0),
    );
    if (free) result.set(free.id, null);
  }
  return result;
}

const wholePizzaOnly = (options: Options): Options =>
  new Map([...options].filter(([, positions]) => positions === null));

export function usePizzaBuilder(catalog: Ref<PublicPizzaCatalog>, initialFlavorId?: string) {
  const initialSizeId = defaultSize(catalog.value)?.id ?? '';
  const sizeId = shallowRef(initialSizeId);
  const fractions = shallowRef<string[]>(
    // Um sabor esgotado do ?sabor= não entra (spec 004, D9).
    catalog.value.flavors.some((flavor) => flavor.id === initialFlavorId && !flavor.soldOut)
      ? [initialFlavorId!]
      : [],
  );
  const options = shallowRef<Options>(
    withRequiredDefaults(catalog.value, initialSizeId, new Map()),
  );

  const size = computed(() => catalog.value.sizes.find((s) => s.id === sizeId.value));
  const maxFlavors = computed(() => size.value?.maxFlavors ?? 0);
  const isFull = computed(() => fractions.value.length >= maxFlavors.value);
  const countOf = (flavorId: string) => fractions.value.filter((id) => id === flavorId).length;

  /** As posições mudam de dono: as escolhas por fração deixam de fazer sentido. */
  function setFractions(next: string[]) {
    const unchanged =
      next.length === fractions.value.length && next.every((id, i) => id === fractions.value[i]);
    if (unchanged) return;
    fractions.value = next;
    options.value = wholePizzaOnly(options.value);
  }

  /** Falso se o sabor não existe ou está esgotado (spec 004, D9). */
  function canAddFlavor(flavorId: string): boolean {
    const flavor = catalog.value.flavors.find((candidate) => candidate.id === flavorId);
    return flavor !== undefined && !flavor.soldOut;
  }

  function addFlavor(flavorId: string) {
    if (!canAddFlavor(flavorId)) return;
    if (maxFlavors.value === 1) setFractions([flavorId]);
    else if (!isFull.value) setFractions([...fractions.value, flavorId]);
  }

  function removeFlavor(flavorId: string) {
    const position = fractions.value.lastIndexOf(flavorId);
    if (position >= 0) setFractions(fractions.value.toSpliced(position, 1));
  }

  /** Com allowMixedCategories = false, a categoria que não pode mais ser escolhida. */
  const lockedCategory = computed<PizzaCategory | null>(() => {
    if (catalog.value.settings.allowMixedCategories) return null;
    const first = catalog.value.flavors.find((flavor) => flavor.id === fractions.value[0]);
    if (!first) return null;
    return first.category === 'savory' ? 'sweet' : 'savory';
  });

  function sizeById(id: string): Size {
    const found = catalog.value.sizes.find((s) => s.id === id);
    if (!found) throw new Error(`pizza builder: unknown size ${id}`);
    return found;
  }

  const excessFor = (target: Size) => Math.max(0, fractions.value.length - target.maxFlavors);

  function requestSize(id: string): { ok: true } | { ok: false; mustRemove: number } {
    const mustRemove = excessFor(sizeById(id));
    if (mustRemove > 0) return { ok: false, mustRemove };
    sizeId.value = id;
    return { ok: true };
  }

  function applySize(id: string, positionsToRemove: readonly number[]) {
    const mustRemove = excessFor(sizeById(id));
    const removed = new Set(positionsToRemove);
    const valid =
      positionsToRemove.length === mustRemove &&
      removed.size === mustRemove &&
      positionsToRemove.every((position) => fractions.value[position] !== undefined);
    if (!valid) throw new Error(`pizza builder: expected ${mustRemove} positions to remove`);
    sizeId.value = id;
    setFractions(fractions.value.filter((_, position) => !removed.has(position)));
  }

  const groupOf = (itemId: string): Group | undefined =>
    catalog.value.optionGroups.find((group) => group.items.some((item) => item.id === itemId));

  function toggleOption(itemId: string) {
    const group = groupOf(itemId);
    if (!group) return;
    const next = new Map(options.value);
    const chosen = group.items.filter((item) => next.has(item.id));

    if (next.has(itemId)) {
      // Um grupo obrigatório não fica vazio.
      if (group.minSelect === 1 && chosen.length === 1) return;
      next.delete(itemId);
    } else {
      // Uma opção esgotada não liga; desligar sempre pode.
      if (group.items.find((item) => item.id === itemId)?.soldOut) return;
      if (group.maxSelect === 1) chosen.forEach((item) => next.delete(item.id));
      else if (chosen.length >= group.maxSelect) return;
      next.set(itemId, null);
    }
    options.value = next;
  }

  /** Só vale para uma opção ligada. Lista vazia é o mesmo que a pizza inteira. */
  function setOptionFractions(itemId: string, positions: readonly number[] | null) {
    if (!options.value.has(itemId)) return;
    const sorted = [...new Set(positions)].sort((a, b) => a - b);
    options.value = new Map(options.value).set(itemId, sorted.length > 0 ? sorted : null);
  }

  const input = computed<PizzaItemInput>(() => ({
    sizeId: sizeId.value,
    fractions: fractions.value.map((flavorId, position) => ({ position, flavorId })),
    // Na ordem do cardápio, e não na ordem em que o cliente tocou.
    options: catalog.value.optionGroups.flatMap((group) =>
      group.items.flatMap((item) => {
        const positions = options.value.get(item.id);
        if (positions === undefined) return [];
        return [{ itemId: item.id, ...(positions ? { fractions: [...positions] } : {}) }];
      }),
    ),
    quantity: 1,
  }));

  const result = computed(() => quotePizza(catalog.value, input.value));

  const breakdown = computed<Breakdown | null>(() => {
    if (!result.value.ok) return null;
    const { quote } = result.value;
    const groups = catalog.value.optionGroups.map((group) => ({
      groupId: group.id,
      name: group.name,
      cents: quote.options
        .filter((option) => option.groupId === group.id)
        .reduce((sum, option) => sum + option.priceCents, 0),
    }));
    return { pizzaCents: quote.baseCents, groups: groups.filter((group) => group.cents > 0) };
  });

  /** Depois de recarregar o cardápio: tira o que não existe mais. */
  function pruneMissing() {
    const target = size.value ?? defaultSize(catalog.value);
    sizeId.value = target?.id ?? '';

    const flavorIds = new Set(
      catalog.value.flavors.filter((flavor) => !flavor.soldOut).map((flavor) => flavor.id),
    );
    // O corte cobre o tamanho trocado, ou alterado, que aceita menos sabores.
    setFractions(
      fractions.value.filter((id) => flavorIds.has(id)).slice(0, target?.maxFlavors ?? 0),
    );

    const kept = new Map(
      [...options.value].filter(
        ([itemId]) =>
          !groupOf(itemId)?.items.find((item) => item.id === itemId)?.soldOut && groupOf(itemId),
      ),
    );
    options.value = withRequiredDefaults(catalog.value, sizeId.value, kept);
  }

  return {
    sizeId: readonly(sizeId),
    fractions: computed<readonly string[]>(() => fractions.value),
    options: computed<Options>(() => options.value),
    size,
    maxFlavors,
    isFull,
    countOf,
    addFlavor,
    canAddFlavor,
    removeFlavor,
    lockedCategory,
    requestSize,
    applySize,
    toggleOption,
    setOptionFractions,
    input,
    result,
    breakdown,
    pruneMissing,
  };
}

export type PizzaBuilder = ReturnType<typeof usePizzaBuilder>;
