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

type Part = { position: number; productName: string; label: string };

/** As linhas do item novo de grade: as partes como as fatias da pizza. */
function sizedLines(quote: Extract<Item, { kind: 'item' }>['quote']): string[] {
  const ordered = [...quote.parts].sort((a, b) => a.position - b.position);
  const where = (position: number): string => {
    const part: Part | undefined = ordered.find((p) => p.position === position);
    return part ? `${part.label} ${part.productName}` : '';
  };
  const lines =
    ordered.length === 1
      ? [`${ordered[0]!.productName} (inteira)`]
      : ordered.map((p) => `${p.label} ${p.productName}`);
  for (const option of quote.options) {
    if (option.parts === null) {
      lines.push(`+ ${option.name}`);
      continue;
    }
    const names = option.parts.map(where).filter((text) => text !== '');
    lines.push(`+ ${option.name} (${names.join(', ')})`);
  }
  return lines;
}

export function itemLines(item: Item): ItemLines {
  let title: string;
  let lines: string[];
  if (item.kind === 'pizza') {
    title = `${item.quantity}× Pizza ${item.sizeName}`;
    lines = pizzaLines(item);
  } else if (item.kind === 'item') {
    const { quote } = item;
    if (quote.kind === 'sized') {
      title = `${item.quantity}× ${item.sizeName ?? quote.label ?? ''}`;
      lines = sizedLines(quote);
    } else {
      const label = quote.label === null ? '' : ` · ${quote.label}`;
      title = `${item.quantity}× ${quote.productName ?? item.name}${label}`;
      lines = quote.options.map((option) => `+ ${option.name}`);
    }
  } else {
    const { productName, variantName, options } = item.quote;
    title = `${item.quantity}× ${productName}${variantName === null ? '' : ` · ${variantName}`}`;
    lines = options.map((option) => `+ ${option.name}`);
  }
  if (item.notes) lines.push(`Obs.: ${item.notes}`);
  return { title, lines, totalCents: item.totalCents };
}
