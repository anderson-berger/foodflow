// Exemplos da aba Regras: o mesmo quotePizza da API e da loja, sobre o cardápio do tenant.
import {
  ERRORS,
  type PizzaCategory,
  type PizzaOptionInput,
  type PizzaQuote,
  type PublicPizzaCatalog,
  type StaffPizzaCatalog,
} from '@foodflow/contracts';
import { quotePizza } from '@foodflow/pizza-pricing';
import { formatCents } from './money';

/** Os valores atuais do formulário, salvos ou não. */
export type Settings = PublicPizzaCatalog['settings'];

export interface PreviewLine {
  label: string;
  text: string;
}

export type Preview =
  { ok: true; title: string; lines: PreviewLine[] } | { ok: false; reason: string };

const NO_SIZE = 'Ative um tamanho que aceite 2 sabores ou mais.';
const NO_PRICE_GAP = 'Cadastre sabores de faixas com preços diferentes para ver a diferença.';
const NO_FLAVOR = 'Cadastre um sabor para ver o exemplo.';
const NO_EXTRA = 'Cadastre um adicional com escolha por fração para ver o exemplo.';
const NO_SWEET = 'Cadastre um sabor doce para ver o exemplo.';
const NO_SAVORY = 'Cadastre um sabor salgado para ver o exemplo.';

/** O que a loja veria com estas configurações: o mesmo filtro do GET público (spec 001, 6.1). */
export function previewCatalog(staff: StaffPizzaCatalog, settings: Settings): PublicPizzaCatalog {
  const sizes = staff.sizes.filter((size) => size.active);
  const activePrices = (prices: { sizeId: string; priceCents: number }[]) =>
    sizes.flatMap((size) => prices.filter((price) => price.sizeId === size.id));

  return {
    settings: { ...settings },
    sizes: sizes.map(({ id, name, diameterCm, slices, maxFlavors }) => ({
      id,
      name,
      diameterCm,
      slices,
      maxFlavors,
    })),
    tiers: staff.tiers.map(({ id, name, prices }) => ({ id, name, prices: activePrices(prices) })),
    // A aba Regras mostra a regra de preço, não a disponibilidade da noite:
    // por isso soldOut é sempre false, nos sabores e nas opções.
    flavors: staff.flavors
      .filter((flavor) => flavor.active)
      .map(({ id, name, description, category, tierId, color, featured }) => ({
        id,
        name,
        description,
        category,
        tierId,
        color,
        featured,
        photoUrl: null,
        soldOut: false,
      })),
    optionGroups: staff.optionGroups
      .filter((group) => group.active)
      .map(({ id, name, minSelect, maxSelect, allowPerFraction, items }) => ({
        id,
        name,
        minSelect,
        maxSelect,
        allowPerFraction,
        items: items
          .filter((item) => item.active)
          .map((item) => ({
            id: item.id,
            name: item.name,
            prices: activePrices(item.prices),
            soldOut: false,
          })),
      }))
      .filter((group) => group.items.length > 0),
  };
}

type Size = PublicPizzaCatalog['sizes'][number];
type Flavor = PublicPizzaCatalog['flavors'][number];
type Priced = { prices: { sizeId: string; priceCents: number }[] };

/** O preço no tamanho; undefined se não está configurado. */
const priceAt = (priced: Priced | undefined, size: Size) =>
  priced?.prices.find((price) => price.sizeId === size.id)?.priceCents;

/** Sem preço, vai para o fim: se ainda assim for escolhido, o quotePizza acusa a falta. */
const sortablePrice = (priced: Priced | undefined, size: Size) =>
  priceAt(priced, size) ?? Number.POSITIVE_INFINITY;

/**
 * O que os grupos obrigatórios exigem: as opções mais baratas, na pizza inteira. A opção
 * do exemplo, quando é de um deles, já conta como uma das escolhas.
 */
function requiredOptions(
  catalog: PublicPizzaCatalog,
  size: Size,
  exampleItemId?: string,
): PizzaOptionInput[] {
  return catalog.optionGroups.flatMap((group) => {
    const others = group.items.filter((item) => item.id !== exampleItemId);
    const needed = group.minSelect - (group.items.length - others.length);
    if (needed <= 0) return [];
    // O sort é estável: em empate, vale a ordem do catálogo.
    return [...others]
      .sort((a, b) => sortablePrice(a, size) - sortablePrice(b, size))
      .slice(0, needed)
      .map((item) => ({ itemId: item.id }));
  });
}

/** Uma pizza do tamanho dado, com um sabor por fração. */
function quoteOf(
  catalog: PublicPizzaCatalog,
  size: Size,
  flavors: Flavor[],
  options: PizzaOptionInput[],
) {
  return quotePizza(catalog, {
    sizeId: size.id,
    fractions: flavors.map((flavor, position) => ({ position, flavorId: flavor.id })),
    options,
    quantity: 1,
  });
}

/** Erro interno dos exemplos: vira o `reason`, sem chegar à tela como exceção. */
class Unavailable extends Error {}

function priced(...args: Parameters<typeof quoteOf>): PizzaQuote {
  const result = quoteOf(...args);
  if (!result.ok) throw new Unavailable(ERRORS[result.error].message);
  return result.quote;
}

/** Escolhe o tamanho do exemplo e transforma o que impede o exemplo em `reason`. */
function example(
  staff: StaffPizzaCatalog,
  settings: Settings,
  build: (catalog: PublicPizzaCatalog, size: Size) => { title: string; lines: PreviewLine[] },
): Preview {
  const catalog = previewCatalog(staff, settings);
  const size = catalog.sizes.find((candidate) => candidate.maxFlavors >= 2);
  if (!size) return { ok: false, reason: NO_SIZE };
  try {
    return { ok: true, ...build(catalog, size) };
  } catch (err) {
    if (err instanceof Unavailable) return { ok: false, reason: err.message };
    throw err;
  }
}

/** O mais barato e o mais caro de uma categoria; salgados antes, para não misturar. */
function priceGap(catalog: PublicPizzaCatalog, size: Size): [Flavor, Flavor] {
  const price = (flavor: Flavor) =>
    sortablePrice(
      catalog.tiers.find((tier) => tier.id === flavor.tierId),
      size,
    );
  for (const category of ['savory', 'sweet'] satisfies PizzaCategory[]) {
    const flavors = catalog.flavors.filter((flavor) => flavor.category === category);
    const prices = flavors.map(price);
    const [min, max] = [Math.min(...prices), Math.max(...prices)];
    // Em empate, o primeiro na ordem do catálogo.
    const cheapest = flavors.find((flavor) => price(flavor) === min);
    const priciest = flavors.find((flavor) => price(flavor) === max);
    if (cheapest && priciest && min !== max) return [cheapest, priciest];
  }
  throw new Unavailable(NO_PRICE_GAP);
}

export function pricingRulePreview(staff: StaffPizzaCatalog, settings: Settings): Preview {
  return example(staff, settings, (catalog, size) => {
    const flavors = priceGap(catalog, size);
    const line = (label: string, pricingRule: Settings['pricingRule']) => {
      const variant = { ...catalog, settings: { ...settings, pricingRule } };
      const quote = priced(variant, size, flavors, requiredOptions(variant, size));
      return { label, text: formatCents(quote.baseCents) };
    };
    return {
      title: `${size.name} com 1/2 ${flavors[0].name} e 1/2 ${flavors[1].name}`,
      lines: [line('Sabor mais caro', 'highest'), line('Média', 'average')],
    };
  });
}

export function optionPricingPreview(staff: StaffPizzaCatalog, settings: Settings): Preview {
  return example(staff, settings, (catalog, size) => {
    const extra = catalog.optionGroups
      .filter((group) => group.allowPerFraction)
      .flatMap((group) => group.items)
      .find((item) => (priceAt(item, size) ?? 0) > 0);
    if (!extra) throw new Unavailable(NO_EXTRA);

    const [first, ...rest] = catalog.flavors;
    if (!first) throw new Unavailable(NO_FLAVOR);
    // Os dois primeiros sabores que a pizzaria deixa juntar; com um só, ele se repete.
    const second =
      rest.find((flavor) => settings.allowMixedCategories || flavor.category === first.category) ??
      first;

    const line = (label: string, fractionOptionPricing: Settings['fractionOptionPricing']) => {
      const variant = { ...catalog, settings: { ...settings, fractionOptionPricing } };
      const quote = priced(
        variant,
        size,
        [first, second],
        [...requiredOptions(variant, size, extra.id), { itemId: extra.id, fractions: [0] }],
      );
      const charged = quote.options.find((option) => option.itemId === extra.id);
      return { label, text: formatCents(charged?.priceCents ?? 0) };
    };
    return {
      title: `${extra.name} em 1/2 da ${size.name}`,
      lines: [line('Preço cheio', 'full'), line('Pela parte', 'proportional')],
    };
  });
}

export function mixedCategoriesPreview(staff: StaffPizzaCatalog, settings: Settings): Preview {
  return example(staff, settings, (catalog, size) => {
    const first = (category: PizzaCategory) =>
      catalog.flavors.find((flavor) => flavor.category === category);
    const sweet = first('sweet');
    if (!sweet) throw new Unavailable(NO_SWEET);
    const savory = first('savory');
    if (!savory) throw new Unavailable(NO_SAVORY);

    const allowed = { ...catalog, settings: { ...settings, allowMixedCategories: true } };
    const quote = priced(allowed, size, [savory, sweet], requiredOptions(allowed, size));
    return {
      title: `${savory.name} e ${sweet.name} na ${size.name}`,
      lines: [
        { label: 'Permitido', text: formatCents(quote.unitPriceCents) },
        { label: 'Não permitido', text: 'A loja não deixa montar' },
      ],
    };
  });
}
