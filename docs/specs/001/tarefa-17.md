# T17 — Admin: aba Faixas e preços (matriz)

> Spec 001: seção 10 (linha "aba Faixas e preços"), 6.2 (tiers), 6.3 · Depende de: T16; T14 para o teste manual

## Objetivo

A aba mostra uma matriz: linhas = faixas, colunas = tamanhos **ativos**, células editáveis em reais. Cada linha salva sozinha. Uma linha extra cria uma faixa nova.

## Arquivos

```
apps/admin/src/modules/pizza-catalog/tabs/TiersTab.vue        substitui o provisório
apps/admin/src/modules/pizza-catalog/price-matrix.ts          regras da matriz, sem Vue (abaixo); a T19 reusa nas opções
apps/admin/src/__tests__/price-matrix.test.ts                 testes
```

## Regras (`price-matrix.ts`)

Funções puras sobre "uma linha com `id`, `name`, `version`, `sort` e `prices`", que serve igual para `PriceTier` e `OptionItem`:

```ts
export interface PriceRow { name: string; cells: Record<string, string> } // sizeId → texto da célula
export function matrixColumns(catalog: StaffPizzaCatalog): PizzaSize[];   // só os ativos
export function toPriceRow(entity: { name: string; prices: SizePrice[] } | null, columns: PizzaSize[]): PriceRow;
export function cellError(text: string): string | null;                  // "Valor inválido" ou null
/** { name?, prices? } só com o que mudou; null se nada mudou ou se há célula inválida. */
export function priceRowChanges(entity: { name: string; prices: SizePrice[] }, row: PriceRow, columns: PizzaSize[]): { name?: string; prices?: SizePrice[] } | null;
/** Para criar: { name, prices } ou null se falta nome ou há célula inválida. */
export function newPriceRowInput(row: PriceRow, columns: PizzaSize[]): { name: string; prices: SizePrice[] } | null;
```

O componente guarda as `PriceRow` num `reactive` por id e chama essas funções; o `version` e o `sort` entram na chamada da API, não nelas.

- **Colunas:** os tamanhos com `active: true`, na ordem do catálogo. Sem tamanho ativo, a aba mostra "Ative um tamanho para preencher os preços." e nada mais.
- **Linhas:** uma por faixa, na ordem do catálogo, com o nome editável e uma célula por coluna. A célula começa com `formatReais` do preço gravado, ou vazia se a faixa não tem preço nesse tamanho.
- **Célula inválida:** `parseReais` devolve `null` → a célula fica com o erro "Valor inválido" e o **Salvar** da linha desabilita. Vazia também é inválida (6.3: todo tamanho ativo precisa de preço).
- **Linha alterada:** o **Salvar** só habilita quando algo mudou na linha (nome ou alguma célula, comparando em centavos, não o texto: `"49,9"` e `"49,90"` são iguais).
- **O que vai no `PATCH`:** `{ version, name? , prices? }`, só com o que mudou. `prices` vai **inteiro** quando qualquer célula mudou, porque substitui todos os preços da faixa (6.2): as células das colunas ativas **mais os preços gravados dos tamanhos inativos**, que não aparecem na tela e não podem se perder.
- **Nova faixa:** uma linha no fim, com o nome vazio e células vazias, e um botão **Criar**, habilitado com nome e todas as células válidas. Envia `createPriceTier({ name, prices })`, com `sort` = maior `sort` das faixas + 10. Depois de criar, a linha volta a ficar vazia.
- Toda gravação passa pelo `state.save` da T16 (`409`, `prices_incomplete` e o recarregamento já estão lá). Depois do recarregamento, as linhas refletem o catálogo novo, e as edições não salvas **de outras linhas** se mantêm.
- Sem `catalog.manage`: células e nomes só leitura, sem botões e sem a linha de nova faixa.

## Tela

`QMarkupTable` com cabeçalho "Faixa" e os nomes dos tamanhos ("Média", com "30 cm" embaixo quando houver). Cada célula é um `QInput` estreito com o prefixo "R$" e `inputmode="decimal"`. A tabela rola na horizontal dentro do próprio contêiner, sem rolar a página. Um texto acima: "Os valores valem para todos os sabores da faixa. Tamanhos inativos não aparecem."

## Critérios de aceite

`price-matrix.test.ts`, com o `staffCatalog()` da T16 (acrescente um tamanho inativo com preço numa faixa, se a fixture ainda não tiver):

- `matrixColumns`: só os tamanhos ativos, na ordem.
- `priceRowChanges`: "49,90" → "49,9" dá `null` (nada mudou); "49,90" → "52,00" dá `{ prices }`; só o nome alterado → `{ name }`, sem `prices`.
- `cellError`: vazio e "abc" dão "Valor inválido"; com uma célula assim, `priceRowChanges` e `newPriceRowInput` devolvem `null`.
- `prices` de `priceRowChanges` traz as células ativas **e** o preço gravado do tamanho inativo.
- `newPriceRowInput`: sem nome → `null`; completa → `{ name, prices }` só com os tamanhos ativos.

Teste manual (o projeto `admin` não monta componentes): com dois navegadores, salvar a mesma faixa nos dois e ver o aviso de conflito no segundo, com a edição de outra linha mantida; como atendente, nada editável.

Teste manual, com a API e o `dev:seed`, também: mudar o preço da Tradicional na Média para 52,00, salvar e ver o novo "Pizza R$ 52,00" no montador da loja (até 10 s de cache).

## Fora do escopo

Desativar faixa (não existe, seção 8). Preço por sabor (seção 12).
