// Itens do pedido por extenso (spec 006, 11.2). Sem Vue e sem api; devolve texto, não HTML.
import type { StaffOrder } from '@foodflow/contracts';

export interface ItemLines {
  title: string;
  lines: string[];
  totalCents: number;
}

type Item = StaffOrder['items'][number];

function pizzaLines(item: Extract<Item, { kind: 'pizza' }>): string[] {
  const { fractions, options } = item.quote;
  const ordered = [...fractions].sort((a, b) => a.position - b.position);
  const lines =
    ordered.length === 1
      ? [`${ordered[0]!.flavorName} (inteira)`]
      : ordered.map((f) => `${f.label} ${f.flavorName}`);
  for (const option of options) {
    if (option.fractions === null) {
      lines.push(`+ ${option.name}`);
      continue;
    }
    const where = option.fractions
      .map((position) => fractions.find((f) => f.position === position))
      .filter((f) => f !== undefined)
      .map((f) => `${f.label} ${f.flavorName}`);
    lines.push(`+ ${option.name} (${where.join(', ')})`);
  }
  return lines;
}

export function itemLines(item: Item): ItemLines {
  let title: string;
  let lines: string[];
  if (item.kind === 'pizza') {
    title = `${item.quantity}× Pizza ${item.sizeName}`;
    lines = pizzaLines(item);
  } else {
    const { productName, variantName, options } = item.quote;
    title = `${item.quantity}× ${productName}${variantName === null ? '' : ` · ${variantName}`}`;
    lines = options.map((option) => `+ ${option.name}`);
  }
  if (item.notes) lines.push(`Obs.: ${item.notes}`);
  return { title, lines, totalCents: item.totalCents };
}
