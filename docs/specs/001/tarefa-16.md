# T16 — Admin: base do cardápio de pizzas e aba Tamanhos

> Spec 001: seção 10 (telas da 001b), 6.2, 6.3, 6.4 · Spec 000: 10.6, 17 (passo 7) · Depende de: T12 (contratos); T13 e T14 para o teste manual

## Objetivo

O admin ganha o item de menu **Cardápio**, a página `/cardapio/pizzas` com as cinco abas e o estado compartilhado entre elas. A aba **Tamanhos** fica pronta. As outras quatro abas ficam com um texto provisório e são preenchidas da T17 à T20, cada uma no seu arquivo.

## Arquivos

```
packages/api-client/src/pizza-staff.ts                         novo: pizzaStaffApi (abaixo)
packages/api-client/src/index.ts                               + ...pizzaStaffApi(request) e os tipos New*
apps/admin/src/__tests__/api-mock.ts                           + os nomes novos
apps/admin/src/__tests__/fixtures.ts                           + staffCatalog() (abaixo)
apps/admin/src/router/routes.ts                                + ...pizzaCatalogRoutes
apps/admin/src/layouts/MainLayout.vue                          + item "Cardápio" (catalog.read)
apps/admin/src/modules/pizza-catalog/routes.ts                 /cardapio/pizzas, meta.permission catalog.read
apps/admin/src/modules/pizza-catalog/usePizzaCatalog.ts        estado da página e gravação (abaixo)
apps/admin/src/modules/pizza-catalog/money.ts                  formatReais, parseReais
apps/admin/src/modules/pizza-catalog/pages/PizzaCatalogPage.vue   abas, aviso e erro
apps/admin/src/modules/pizza-catalog/tabs/SizesTab.vue         aba Tamanhos
apps/admin/src/modules/pizza-catalog/tabs/TiersTab.vue         provisório (T17)
apps/admin/src/modules/pizza-catalog/tabs/FlavorsTab.vue       provisório (T18)
apps/admin/src/modules/pizza-catalog/tabs/OptionsTab.vue       provisório (T19)
apps/admin/src/modules/pizza-catalog/tabs/RulesTab.vue         provisório (T20)
apps/admin/src/__tests__/pizza-catalog.test.ts                 usePizzaCatalog e mensagens
apps/admin/src/__tests__/money.test.ts                         formatReais e parseReais
```

Referência: `apps/admin/src/modules/units/` e `apps/admin/src/__tests__/units.test.ts`. Os testes do admin não montam componentes (o projeto `admin` do Vitest não tem DOM): toda regra fica em `usePizzaCatalog` e em funções puras, e os `.vue` só ligam campos e botões.

## api-client

```ts
// packages/api-client/src/pizza-staff.ts
// /api/staff/pizza (spec 001, 6.2).
import {
  OptionGroup, OptionItem, PizzaFlavor, PizzaSettings, PizzaSize, PriceTier, StaffPizzaCatalog,
  type CreateOptionGroupInput, type CreateOptionItemInput, type CreatePizzaFlavorInput,
  type CreatePizzaSizeInput, type CreatePriceTierInput, type PutPizzaSettingsInput,
  type UpdateOptionGroupInput, type UpdateOptionItemInput, type UpdatePizzaFlavorInput,
  type UpdatePizzaSizeInput, type UpdatePriceTierInput,
} from '@foodflow/contracts';
import type { z } from 'zod';
import type { Request } from './http.js';

/** Na criação, os campos com padrão no contrato podem ser omitidos. */
export type NewPizzaSize = z.input<typeof CreatePizzaSizeInput>;
export type NewPriceTier = z.input<typeof CreatePriceTierInput>;
export type NewPizzaFlavor = z.input<typeof CreatePizzaFlavorInput>;
export type NewOptionGroup = z.input<typeof CreateOptionGroupInput>;
export type NewOptionItem = z.input<typeof CreateOptionItemInput>;

const base = '/staff/pizza';
const at = (kind: string, id: string) => `${base}/${kind}/${encodeURIComponent(id)}`;

export function pizzaStaffApi(request: Request) {
  return {
    getStaffPizzaCatalog: () => request(`${base}/catalog`, StaffPizzaCatalog),

    createPizzaSize: (input: NewPizzaSize) =>
      request(`${base}/sizes`, PizzaSize, { method: 'POST', body: input }),
    updatePizzaSize: (sizeId: string, input: UpdatePizzaSizeInput) =>
      request(at('sizes', sizeId), PizzaSize, { method: 'PATCH', body: input }),

    createPriceTier: (input: NewPriceTier) =>
      request(`${base}/tiers`, PriceTier, { method: 'POST', body: input }),
    updatePriceTier: (tierId: string, input: UpdatePriceTierInput) =>
      request(at('tiers', tierId), PriceTier, { method: 'PATCH', body: input }),

    createPizzaFlavor: (input: NewPizzaFlavor) =>
      request(`${base}/flavors`, PizzaFlavor, { method: 'POST', body: input }),
    updatePizzaFlavor: (flavorId: string, input: UpdatePizzaFlavorInput) =>
      request(at('flavors', flavorId), PizzaFlavor, { method: 'PATCH', body: input }),

    createOptionGroup: (input: NewOptionGroup) =>
      request(`${base}/option-groups`, OptionGroup, { method: 'POST', body: input }),
    updateOptionGroup: (groupId: string, input: UpdateOptionGroupInput) =>
      request(at('option-groups', groupId), OptionGroup, { method: 'PATCH', body: input }),

    createOptionItem: (groupId: string, input: NewOptionItem) =>
      request(`${at('option-groups', groupId)}/items`, OptionItem, { method: 'POST', body: input }),
    updateOptionItem: (itemId: string, input: UpdateOptionItemInput) =>
      request(at('option-items', itemId), OptionItem, { method: 'PATCH', body: input }),

    getPizzaSettings: () => request(`${base}/settings`, PizzaSettings),
    putPizzaSettings: (input: PutPizzaSettingsInput) =>
      request(`${base}/settings`, PizzaSettings, { method: 'PUT', body: input }),
  };
}
```

O `Request` de `http.ts` já aceita `PUT`. O `packages/api-client/__tests__/endpoints.test.ts` ganha os casos das funções novas no mesmo formato dos de `unitsApi` (método, caminho e corpo de cada uma).

## Estado: `usePizzaCatalog`

Uma instância por página, criada no `PizzaCatalogPage` e passada a cada aba como a prop `state`.

```ts
export const CONFLICT_MESSAGE = 'Outra pessoa alterou o cardápio. Os dados foram recarregados.';

export function usePizzaCatalog() {
  // catalog: Ref<StaffPizzaCatalog | null>, loading, error: Ref<string | null>, notice: Ref<string | null>
  // saving: Ref<boolean>
  // load(): GET do catálogo; em erro, catalog = null e error = errorMessage(err)
  // save(call: () => Promise<unknown>): Promise<boolean>
  // canManage: ComputedRef<boolean>  ← useSessionStore().can('catalog.manage')
}
```

`save(call)` é o único caminho de gravação de todas as abas:

1. Ignora a chamada se `saving` já é `true` (devolve `false`). Limpa `error` e `notice`.
2. Chama `call()`. Sucesso → `load()` (o catálogo é pequeno, e recarregar evita juntar versões à mão) e devolve `true`.
3. `version_conflict` → `load()` e `notice = CONFLICT_MESSAGE` (se a recarga não falhou). Devolve `false`.
4. `prices_incomplete` → `error = missingPricesMessage(err.details, catalog)`. Devolve `false`.
5. Qualquer outro erro → `error = errorMessage(err)`. Devolve `false`.

```ts
/** Troca os ids de details por nomes do catálogo, na ordem recebida. Id desconhecido fica de fora. */
export function missingPricesMessage(details: readonly ErrorDetail[], catalog: StaffPizzaCatalog): string;
// tierId/itemId (ativar tamanho): "Antes de ativar, preencha o preço deste tamanho em: Tradicional, Catupiry."
// sizeId (faixa ou opção):        "Preencha o preço de todos os tamanhos ativos. Falta: Grande."
// sem nenhum nome reconhecido:    o message do erro, como errorMessage
```

## Dinheiro

```ts
/** 4990 → "49,90". Sem "R$": a célula já diz que é em reais. */
export function formatReais(cents: number): string;
/** "49,90", "49.90", "49", " 49,9 " → 4990. Vazio, negativo, mais de 2 casas, letras ou acima de 10.000,00 → null. */
export function parseReais(text: string): number | null;
```

Sem ponto flutuante: separe a parte inteira e a decimal como texto. Milhar com ponto (`"1.000,00"`) não precisa ser aceito.

## Página e aba Tamanhos

- **Rota** `/cardapio/pizzas`, filha do `MainLayout`, com `meta: { permission: 'catalog.read' }` (o guard manda para `/unidades` quem não tem). A aba vem de `?aba=` (`tamanhos`, `faixas`, `sabores`, `opcoes`, `regras`; padrão e valor desconhecido → `tamanhos`), e trocar de aba faz `router.replace` da query.
- **Menu:** item "Cardápio" com o ícone `local_pizza`, depois de Unidades, só com `session.can('catalog.read')`.
- **Página:** título "Cardápio de pizzas", `QTabs` com os rótulos de 10: Tamanhos, Faixas e preços, Sabores, Bordas e adicionais, Regras. Acima das abas, o `notice` num `QBanner` informativo e o `error` num `QBanner` de erro com `role="alert"`, como no formulário de Unidades. Carrega no `onMounted`; com `loading`, um `QSpinner`.
- **Aba Tamanhos:** uma lista na ordem do catálogo, com nome, "30 cm · 6 fatias · até 2 sabores" (sem o diâmetro quando for `null`; "1 sabor" no singular) e um `QToggle` **Ativo**.
  - O toggle chama `save(() => api.updatePizzaSize(id, { version, active }))`. Com `prices_incomplete`, a mensagem de `missingPricesMessage` aparece, e o toggle volta ao estado do catálogo recarregado.
  - Botão **Novo tamanho** e ícone de editar por linha abrem um `QDialog` com nome, diâmetro (opcional; vazio vai como `null`), fatias, sabores (1 a 4) e ordem. O diálogo só fecha quando o `save` devolve `true`. Na criação, um texto avisa: "O tamanho nasce inativo. Ative depois de preencher os preços."
  - Na edição, envie só os campos que mudaram, mais o `version` (como o `changesFrom` de Unidades). Sem mudança, fecha sem chamar a API.
  - Sem `catalog.manage`: sem botão, sem ícone de editar e com o toggle desabilitado.
- **Abas provisórias:** cada uma mostra "Em breve." e recebe a prop `state`, para que as tarefas seguintes só troquem o conteúdo do próprio arquivo.

## Critérios de aceite

`pizza-catalog.test.ts`, com o `api-mock` e um `staffCatalog()` nas fixtures (um `StaffPizzaCatalog` válido com 2 tamanhos, 2 faixas, 2 sabores e um grupo de borda com 2 itens, ids fixos legíveis como em `fixtures.ts`):

- `load` preenche o `catalog`; em erro, `catalog` fica `null` e `error` recebe a mensagem.
- `save` com sucesso recarrega (o `getStaffPizzaCatalog` é chamado de novo) e devolve `true`.
- `save` com `409` recarrega, mostra `CONFLICT_MESSAGE` e devolve `false`.
- `save` com `prices_incomplete` e `details` de `tierId` e `itemId` → "Antes de ativar, preencha o preço deste tamanho em: Tradicional, Catupiry."; com `sizeId` → "… Falta: Grande."
- Um segundo `save` enquanto o primeiro está em andamento não chama a API.
- `canManage` segue o `session.can('catalog.manage')`.
- Mudança de tamanho: só o que mudou vai no `PATCH`, com o `version`; diâmetro apagado vai como `null`; nada mudou → nenhuma chamada. (Ponha essa função, `sizeChanges(original, form)`, em `usePizzaCatalog.ts` ou num arquivo da aba, mas fora do `.vue`, para poder testar.)

`money.test.ts`: os exemplos de `parseReais` e `formatReais` acima, `formatReais(0) = '0,00'`, `formatReais(100000) = '1000,00'` e ida e volta para 0, 1, 99, 4990 e 1000000.

Teste manual, com a API da T14 e o `dev:seed`: entrar como dono no `forno-alto`, abrir Cardápio, criar a "Família" (inativa), tentar ativar e ver a lista de faixas e opções sem preço. Como atendente, a aba aparece só para leitura.

## Fora do escopo

Conteúdo das abas Faixas e preços, Sabores, Bordas e adicionais e Regras (T17–T20). Reordenar arrastando: a ordem é o campo numérico.
