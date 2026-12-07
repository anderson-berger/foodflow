# Spec 003 — tarefas

Fonte da verdade: [`../003-loja-standard.md`](../003-loja-standard.md) (v2). O gabarito é a [Spec 000](../000-base-ponta-a-ponta.md). **Se uma tarefa e a spec divergirem, vale a spec**, exceto nos ajustes listados abaixo.

Regra para quem executa (Sonnet ou Haiku): uma tarefa por sessão, um PR. Leia a tarefa inteira e depois só as seções que ela cita. Se precisar inventar estrutura que não está na tarefa nem nas specs, pare e pergunte.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

O CI reprova o PR com arquivo fora do Prettier; para corrigir, use `npx prettier --write <arquivo>`. Nas tarefas que pedem o e2e, rode também `npm run e2e` (precisa do Postgres do devcontainer).

A 003a (T01–T06) usa os IDs antigos. A 003b e a 003c usam o nome por módulo (decisão 98): veja a seção "Fatias 003b e 003c". O status de cada tarefa fica no [`ROADMAP.md`](../../ROADMAP.md).

## Fatia 003a — Núcleo da loja (`packages/store-core`)

**É mudança de lugar, não de comportamento.** Nenhum teste muda de asserção; só mudam caminhos de import. A loja fica idêntica, e o e2e do montador passa sem mudança.

| # | Tarefa | Depende de | Modelo | Revisão Opus |
|---|---|---|---|---|
| [T01](tarefa-01.md) | Pacote `packages/store-core` vazio e as regras do dependency-cruiser, com testes | — | Sonnet | ✔ |
| [T02](tarefa-02.md) | Apoio de testes compartilhado (`/testing`), `format.ts` e `menu.ts` | T01 | Haiku | |
| [T03](tarefa-03.md) | `usePizzaBuilder` e o carrinho | T02 | Haiku ou Sonnet | |
| [T04](tarefa-04.md) | `storefront`, `useAddToCart`, docs e o aceite da 003a | T03 | Sonnet | |

Sequenciais: cada uma mexe nos mesmos imports da loja.

## Depois da 003a

| # | Tarefa | Depende de | Modelo | Revisão Opus |
|---|---|---|---|---|
| [T05](tarefa-05.md) | Carrinho persistente no aparelho | T04 | Sonnet | ✔ |
| [T06](tarefa-06.md) | Nome do produto num lugar só, com lint (decisão 82) | — | Haiku | |

A T06 não depende de nada e pode andar em paralelo com qualquer outra.

## Ajustes em relação à spec 003

1. **Sem separar regra pura e composable (4.2).** A spec sugere `state.ts` + `use-pizza-builder.ts`. A 003a só muda de lugar: o `usePizzaBuilder` vai inteiro, como está. Os testes dele já rodam sem montar componente. Separar fica para quando um front Custom precisar.
2. **Os nomes dos arquivos não mudam.** `usePizzaBuilder.ts` continua `usePizzaBuilder.ts`, para o git mostrar o PR como renomeação e a revisão ficar no diff dos imports.
3. **Estrutura final:**

   ```
   packages/store-core/
     package.json
     tsconfig.json
     src/
       index.ts                       a única entrada pública
       format.ts
       pizza-builder/menu.ts
       pizza-builder/usePizzaBuilder.ts
       pizza-builder/useAddToCart.ts
       cart/cart.ts
       storefront/storefront.ts
     test/                            os testes que vieram da loja
     testing/                         apoio de testes, exportado como @foodflow/store-core/testing
       index.ts
       catalog-fixture.ts
       fake-api.ts
   ```

4. **Imports relativos com `.js`.** O pacote compila com o `tsconfig.base.json` (NodeNext), como o `pizza-pricing`: `import { formatCents } from './format.js'`. A loja usa imports sem extensão; ao mover, acrescente o `.js`.
5. **`@foodflow/store-core/testing`.** O cardápio de teste (`DEMO_CATALOG`) e o fetch falso (`fakeApi`, `json`, `apiError`) são usados pelos testes do pacote e pelos da loja. Eles moram no pacote, numa entrada só para testes. O `mountPage` e os seletores ficam na loja, porque montam tela.
6. **`zod` entra na lista do 4.3** a partir da T05, que valida o carrinho salvo no aparelho.
7. **Carrinho persistente e nome do produto (T05, T06)** não estão na spec 003. Vieram do roteiro (decisão 80) e da decisão 82.

## Fatias 003b e 003c — Visual Balcão

**Os arquivos das tarefas (`<modulo>-<nome>.md`)** vão na branch da tarefa anterior (decisão 98). Os das duas primeiras vão no PR de docs da v2, porque trazem valores para você aprovar: o orçamento (`loja/linha-de-base`) e as regras da `deriveTheme` (`loja/tema`).

Se um teste fora da lista "Testes que mudam" da tarefa precisar mudar de asserção, pare e relate. Os testes de tela da loja procuram por papel e nome acessível: trocar a aparência não deveria mudar asserção.

### Plano

| Ordem | Tarefa (ID) | Módulo | Entrega | Depende de | Modelo | Revisão Opus | Spec |
|---|---|---|---|---|---|---|---|
| 1 | [`loja/linha-de-base`](loja-linha-de-base.md) | loja | Script que mede o JS da primeira carga e as fontes no build; limites em `tools/perf/budget.json`; passo no CI | — | Sonnet | | 9 |
| 2 | [`loja/tema`](loja-tema.md) | loja | `deriveTheme` e `contrastRatio` no `store-core`, com o teste AA; `tokens.css` no Balcão com apelidos; a loja aplica o tema do `PublicStore` | — | Sonnet | ✔ | 6.1, 6.2, 6.5 |
| 3 | [`carrinho/quantidade`](carrinho-quantidade.md) | carrinho | Quantidade no produto simples; `changeQuantity` com recotação, `remove` e `restore` no carrinho | — | Sonnet | ✔ | 6.6 |
| 4 | [`loja/fontes-icones`](loja-fontes-icones.md) | loja | As 7 fontes por `@fontsource-variable`, `--ff-font-display`; ícones SVG um a um; sai Roboto e Material Icons | 1, 2 | Sonnet | | 6.3 |
| 5 | [`loja/componentes-base`](loja-componentes-base.md) | loja | `UiButton`, `UiIconButton`, `UiQuantity`, `UiField`, `UiTextArea`, `UiChoice`, `UiChip`, `UiSegmented`, `UiBadge`, `UiStatus`, `UiPrice`; página `/_componentes` com os 3 temas | 4 | Sonnet | | 6.4, 6.7 |
| 6 | [`loja/componentes-camadas`](loja-componentes-camadas.md) | loja | `UiProductCard`, `UiActionBar`, `UiToast`, `UiAlert`, `UiCartBar`, `UiEmpty`, `UiLayer` (sheet, modal, drawer, voltar fecha) | 5 | Sonnet | ✔ | 6.4, 6.7, 8 |
| 7 | [`loja/topo-loja`](loja-topo-loja.md) | loja | Capa, logo, status, condições, horários em camada, aviso de fechada; loja não encontrada e erro de rede | 6 | Sonnet | | 7.2 |
| 8 | [`loja/cardapio`](loja-cardapio.md) | loja | Abas de categoria fixas que marcam a seção visível, "Destaques" em faixa, seções com o card novo, skeleton | 7 | Sonnet | | 7.2 |
| 9 | [`loja/produto`](loja-produto.md) | loja | Produto simples em camada, com quantidade e barra de ação | 3, 6 | Sonnet | | 7.2 |
| 10 | [`loja/montador-sabores`](loja-montador-sabores.md) | loja | Página do montador: tamanho, sabores, pizza dividida ao vivo, "escolha qual sabor tirar" | 6 | Sonnet | | 7.2 |
| 11 | [`loja/montador-adicionais`](loja-montador-adicionais.md) | loja | Borda e adicionais por fração, resumo, barra de ação com o preço vivo | 10 | Sonnet | | 7.2 |
| 12 | [`loja/carrinho`](loja-carrinho.md) | loja | Barra e sheet no celular, coluna fixa no desktop (loja e montador), quantidade e remover com Desfazer, vazio | 3, 8, 11 | Sonnet | ✔ | 7.1, 7.2 |
| 13 | [`loja/checkout`](loja-checkout.md) | loja | Checkout no Balcão; resumo na coluna da direita no desktop | 6 | Sonnet | | 7.2 |
| 14 | [`loja/acompanhamento`](loja-acompanhamento.md) | loja | Página do pedido no Balcão: status, linha do tempo, itens, Pix | 6 | Haiku ou Sonnet | | 7.2 |
| 15 | [`loja/aceite-balcao`](loja-aceite-balcao.md) | loja | E2E de desktop e do tema; Lighthouse local; apelidos apagados e lint do nome antigo; `iconSet` SVG do Quasar retirado (cerca de 7 KB gzip da primeira carga, medido na `loja/fontes-icones`), se nenhum componente do Quasar além do `QDialog` e do `QIcon` sobrar; cores do `PizzaDrawing` sem `--ff-color-*` (A8 da `loja/montador-adicionais`); `docs/domains/`; guia de demonstração | 7 a 14 | Sonnet | ✔ | 7.3, 9 |
| 16 | [`loja/desempenho-capa`](loja-desempenho-capa.md) | loja | LCP ≤ 2,5 s no forno-alto com capa (hoje 3,4 a 3,8 s): a capa descoberta cedo e com prioridade alta, o CSS do Quasar sem uso fora do caminho crítico; os botões de tamanho do montador sem quebrar o texto em 1280 px | 15 | Sonnet | ✔ | 9 |

### Ajustes em relação à spec 003 (003c)

1. **"Destaques", e não "Mais pedidos" (7.2).** A faixa mostra o que o dono marcou como destaque, não o que mais vende: a loja ainda não conta vendas. Decidido pelo usuário: decisão 128.
2. **Observação do item fica fora da 003c (7.2).** O contrato aceita `notes` no item e a API grava, mas o núcleo não a guarda, e o painel e a comanda não a mostram: o texto do cliente se perderia. Vira uma tarefa própria depois da `pedidos/comanda` (núcleo, loja, painel e comanda juntos).
3. **Props novas nos componentes, dentro das telas que pedem:** `UiProductCard` ganha `to`, e o `UiPrice` ganha o espaço depois do "a partir de" (`loja/cardapio`); `UiField` e `UiTextArea` ganham `name`, e o `UiChoice` ganha `value` (`loja/checkout`).
4. **Carrinho no montador, no celular:** sem a barra do carrinho; o rodapé do montador é a ação principal (7.1). No desktop, a coluna aparece (`loja/carrinho`).
5. **Arquivos escritos juntos.** O arquivo da `loja/cardapio` foi no PR da `loja/topo-loja` (#109); os das tarefas 9 a 14 vão num PR de docs só (`docs/003c-planos`), e não um a um na branch da tarefa anterior (decisão 98): assim as trilhas paralelas começam juntas. O arquivo da `loja/aceite-balcao` foi num PR de docs próprio (`docs/003-aceite-balcao`), depois do merge da última tarefa.

### Ordem e paralelismo

```
linha-de-base ─┐
tema ──────────┴─ fontes-icones ─ componentes-base ─ componentes-camadas ─┬─ topo-loja ─ cardapio ──────────┐
                                                                          ├─ montador-sabores ─ adicionais ─┼─ carrinho ─┐
carrinho/quantidade ──────────────────────────────────────────────────────┼─ produto                        │            │
                                                                          ├─ checkout                       │            ├─ aceite-balcao
                                                                          └─ acompanhamento ────────────────┴────────────┘
```

- As três primeiras não mexem nos mesmos arquivos: podem correr juntas.
- Depois de `componentes-camadas`, quatro trilhas podem correr juntas: o topo e o cardápio (`StorePage.vue`), o montador (`modules/pizza-builder`), o produto (`modules/products`) e o checkout com o acompanhamento.
- A `loja/carrinho` mexe no layout da `StorePage.vue` e da `BuilderPage.vue`: espera as duas trilhas.
- Só uma tarefa por vez roda o e2e: as portas são as mesmas.

### Riscos

| Risco | Onde | Como fica coberto |
|---|---|---|
| Uma tela sem o desenho do Claude Design fica sem acabamento | 003c | Regras de composição (spec, 7.1); a revisão de cada tela no celular e no desktop pelo usuário, com print na etapa 5 |
| A fonte do tema mais a DM Sans passarem de 100 KB | `loja/fontes-icones` | O script do orçamento reprova; a spec (6.3) diz o que fazer |
| Teste de tela quebrar por classe ou texto | Todas da 003c | Testes por papel e nome; "Testes que mudam" em cada tarefa |
| Recotar a quantidade falhar no meio | `carrinho/quantidade` | A quantidade volta e o erro aparece (spec, 6.6); teste com o `fakeApi` |
| A camada não prender o foco ou o voltar sair da página | `loja/componentes-camadas` | Testes de foco, Esc e `popstate`; conferido no Chromium; revisão Opus |
| Navegar com a camada aberta deixa uma entrada a mais no histórico; fechar e reabrir no mesmo instante pode fechar a nova | Telas da 003c que usam `UiLayer` | Regra para as telas: fechar a camada (`v-model` `false`) e só então navegar. O e2e da `loja/produto` confere o voltar com o vue-router |
| Um `router.replace` com a camada aberta copia o `ffLayer` para a URL nova; fechar depois volta à URL anterior | Telas da 003c que usam `UiLayer` e a query (filtro, busca) | A mesma regra vale para o `replace`: fechar a camada antes de mudar a URL |
