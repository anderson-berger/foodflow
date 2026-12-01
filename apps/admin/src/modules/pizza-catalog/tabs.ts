// As abas da página do cardápio; a escolhida fica em ?aba=.
export const TABS = [
  { name: 'tamanhos', label: 'Tamanhos' },
  { name: 'faixas', label: 'Faixas e preços' },
  { name: 'sabores', label: 'Sabores' },
  { name: 'opcoes', label: 'Bordas e adicionais' },
  { name: 'regras', label: 'Regras' },
] as const;

export type TabName = (typeof TABS)[number]['name'];

/** Valor ausente ou desconhecido cai na primeira aba. */
export const tabFrom = (query: unknown): TabName =>
  TABS.find((tab) => tab.name === query)?.name ?? 'tamanhos';
