const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** "R$ 49,90". O espaço depois do R$ não quebra linha (U+00A0). */
export const formatCents = (cents: number): string => money.format(cents / 100);
