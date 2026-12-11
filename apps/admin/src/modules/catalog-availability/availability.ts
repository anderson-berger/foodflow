// Linhas da tela de disponibilidade (spec 004, 11.2): regras puras, sem Vue.
import type { Availability, AvailabilityTarget, StaffMenu } from '@foodflow/contracts';

export interface AvailabilityRow {
  target: AvailabilityTarget;
  id: string;
  /** Título da seção. */
  section: string;
  name: string;
  /** A variação mostra o produto; a opção mostra o grupo. */
  parent: string | null;
  soldOut: boolean;
  until: string | null;
}

const row = (
  target: AvailabilityTarget,
  section: string,
  item: { id: string; name: string; availability: Availability },
  parent: string | null = null,
): AvailabilityRow => ({
  target,
  id: item.id,
  section,
  name: item.name,
  parent,
  soldOut: item.availability.soldOut,
  until: item.availability.until,
});

/**
 * O cardápio novo (spec 013, seção 8): uma seção por categoria ativa, com os produtos ativos na ordem do
 * `StaffMenu` (destaques, depois o nome), e uma seção "Adicionais". Só itens ativos.
 * Cada linha mostra só o próprio esgotado: o produto esgotado esgota as variações na loja, mas não aqui.
 */
export function availabilityRows(menu: StaffMenu): AvailabilityRow[] {
  const productRows = menu.categories
    .filter((category) => category.active)
    .flatMap((category) =>
      menu.products
        .filter((product) => product.active && product.categoryId === category.id)
        .flatMap((product) => {
          const variants = product.variants.filter((variant) => variant.active);
          return [
            row('menu_product', category.name, product),
            // Com uma variação só, o produto já basta.
            ...(variants.length > 1
              ? variants.map((variant) => row('menu_variant', category.name, variant, product.name))
              : []),
          ];
        }),
    );
  // A opção de combo segue a variação e o produto: não se esgota sozinha.
  const optionRows = menu.optionGroups
    .filter((group) => group.active)
    .flatMap((group) =>
      group.items
        .filter((item) => item.active && item.variantId === null)
        .map((item) =>
          row('menu_option', 'Adicionais', { ...item, name: item.name ?? '' }, group.name),
        ),
    );
  return [...productRows, ...optionRows];
}

const TIME_ZONE = 'America/Sao_Paulo';

/** "Volta às 05:00" (hora de until em America/Sao_Paulo), "Até reativar", ou null se não está esgotado. */
export function availabilityLabel(row: Pick<AvailabilityRow, 'soldOut' | 'until'>): string | null {
  if (!row.soldOut) return null;
  if (row.until === null) return 'Até reativar';
  const time = new Date(row.until).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: TIME_ZONE,
  });
  return `Volta às ${time}`;
}

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Sem acento e sem caixa, no name e no parent. Busca vazia devolve tudo. */
export function filterRows(rows: readonly AvailabilityRow[], query: string): AvailabilityRow[] {
  const needle = normalize(query.trim());
  if (needle === '') return [...rows];
  return rows.filter((entry) => normalize(`${entry.name} ${entry.parent ?? ''}`).includes(needle));
}

/** As linhas agrupadas por seção, na ordem em que aparecem; seção sem linha não existe. */
export function groupBySection(rows: readonly AvailabilityRow[]) {
  const sections: { title: string; rows: AvailabilityRow[] }[] = [];
  for (const entry of rows) {
    const last = sections[sections.length - 1];
    if (last?.title === entry.section) last.rows.push(entry);
    else sections.push({ title: entry.section, rows: [entry] });
  }
  return sections;
}
