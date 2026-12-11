// Dinheiro nas telas do cardápio, sempre em centavos inteiros: sem ponto flutuante.
// Copiado de modules/pizza-catalog/money.ts (que sai na tarefa 11); só reais, sem exemplos.
/** R$ 10.000,00: o teto do contrato e do banco. */
const MAX_CENTS = 1_000_000;

/** 4990 → "49,90". Sem "R$": a célula já diz que é em reais. */
export const formatReais = (cents: number): string =>
  `${Math.trunc(cents / 100)},${String(cents % 100).padStart(2, '0')}`;

/** "49,90", "49.9" ou "49" → 4990 ou 4900. null se não for um preço aceito. */
export function parseReais(text: string): number | null {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents <= MAX_CENTS ? cents : null;
}
