// As abas da página de produtos; a escolhida fica em ?aba=.
export const TABS = [
  { name: 'categorias', label: 'Categorias' },
  { name: 'produtos', label: 'Produtos' },
  { name: 'adicionais', label: 'Adicionais' },
] as const;

export type TabName = (typeof TABS)[number]['name'];

/** Valor ausente ou desconhecido cai em "produtos". */
export const tabFrom = (query: unknown): TabName =>
  TABS.find((tab) => tab.name === query)?.name ?? 'produtos';
