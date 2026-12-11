// As abas da Configuração do cardápio; a escolhida fica em ?aba=.
// A aba Adicionais entra aqui na tarefa admin/cardapio-adicionais (7b), depois de Ingredientes.
export const TABS = [
  { name: 'categorias', label: 'Categorias' },
  { name: 'tamanhos', label: 'Tamanhos' },
  { name: 'faixas', label: 'Faixas' },
  { name: 'ingredientes', label: 'Ingredientes' },
] as const;

export type TabName = (typeof TABS)[number]['name'];

/** Valor ausente ou desconhecido cai na primeira aba. */
export const tabFrom = (query: unknown): TabName =>
  TABS.find((tab) => tab.name === query)?.name ?? 'categorias';
