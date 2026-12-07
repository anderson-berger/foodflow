# `loja/topo-loja` — O topo da loja e os estados da página no Balcão

> Spec [003](../003-loja-standard.md) v2: seções 7.1, 7.2 e 8 · Decisões 124, 125 e 127 · Depende de: `loja/componentes-camadas` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-topo-loja` · Commit: `feat(loja): topo da loja no Balcão (loja/topo-loja)`
> Escrita contra a `main` em `a1ec6f0` (PR #107): os componentes de `apps/loja/src/ui/` e a `/_componentes` são os que a `loja/componentes-base` e a `loja/componentes-camadas` deixaram.

## Objetivo

Trocar o topo da página da loja pelo Balcão: capa (ou o gradiente), logo (ou a sigla), nome em Letreiro, status, condições, "Horários e pagamento" em camada e o aviso de loja fechada. Trocar também os estados da página: loja não encontrada e erro ao carregar, em `UiEmpty`. É a primeira tela da 003c e a primeira a usar a fonte do tema (`--ff-font-display`).

O corpo da página (cardápio, "Nossas unidades") não muda: é da `loja/cardapio`.

## Arquivos

```
apps/loja/src/modules/store/components/StoreHeader.vue    movido de modules/pizza-builder/components/ (git mv) e refeito
apps/loja/src/modules/store/components/ConditionsBar.vue  refeito
apps/loja/src/modules/store/components/HoursDialog.vue    refeito sobre o UiLayer
apps/loja/src/modules/store/components/ClosedBanner.vue   refeito sobre o UiAlert
apps/loja/src/pages/StorePage.vue                         o bloco do topo, o erro e as larguras
apps/loja/src/pages/StoreNotFoundPage.vue                 sobre o UiEmpty
apps/loja/src/ui/UiEmpty.vue                              prop nova: level
apps/loja/src/__tests__/ui/UiFeedback.test.ts             o teste do level
apps/loja/src/__tests__/StorePage.operation.test.ts       ver "Testes que mudam"
apps/loja/src/__tests__/StorePage.images.test.ts          ver "Testes que mudam"
e2e/tests/funcionamento.spec.ts                           ver "Testes que mudam"
e2e/tests/aparencia.spec.ts                               ver "Testes que mudam"
```

As regras da `loja/componentes-base` ("Regras para todos os componentes") valem aqui. Nas telas, nenhum `q-btn`, `q-card` ou `q-dialog` novo: os do topo saem.

## A estrutura

```
<div class="store-top">                        bloco do topo, na largura da página
  <header>                                     StoreHeader: só capa, logo/sigla, nome e status
    capa (img) ou gradiente (CSS)
    logo (img) ou sigla (span aria-hidden)
    <h1> nome </h1>
    <UiStatus> statusText </UiStatus>
  </header>
  <section aria-label="Condições da loja">     ConditionsBar: as condições e o botão
    <ul> tempo · taxa · pedido mínimo · retirada </ul>
    <UiButton variant="tertiary"> Horários e pagamento </UiButton>
  </section>
  <UiAlert kind="info"> aviso de fechada </UiAlert>  (só fechada)
  <a> Acompanhar pedido #N </a>                (só com pedido aberto)
</div>
```

**O `<header>` só tem a capa, o logo ou a sigla, o nome e o status.** Os testes de imagem contam os `[aria-hidden="true"]` dentro do `header`: a **sigla tem de ser o primeiro** deles. Por isso as condições, o botão, o aviso e o link ficam fora do `header`. A capa vem antes do logo no DOM.

## O topo

**Larguras (spec, 7.1):** o contêiner da página passa a ter até 1200 px, centrado, com margem lateral de 16 px no celular e de 32 px no desktop (a partir de 1024 px). O corpo abaixo do topo continua com 640 px no máximo até a `loja/cardapio`: ponha o limite num invólucro do corpo, não no `.store`.

| Peça | Celular (< 1024 px) | Desktop (≥ 1024 px) |
|---|---|---|
| Capa | Encosta nas bordas da tela (sem a margem de 16 px), altura 144 px, sem raio | Dentro das margens, altura 240 px, raio `xl` |
| Capa: imagem | `<img alt="">` com `width` e `height`, `object-fit: cover`, **sem** `loading="lazy"` (é o maior elemento da primeira tela) | Igual |
| Sem capa | O mesmo bloco, com `linear-gradient(180deg, var(--ff-primary-soft), var(--ff-background))`. Nenhum `img` | Igual |
| Logo | 72 × 72 px, raio `lg`, borda de 4 px em `surface`, sombra `sm`, sobe 36 px sobre a capa, alinhado à margem esquerda. `<img alt="" data-logo>`, sem `loading="lazy"` | 96 × 96 px, sobe 48 px |
| Sigla (sem logo) | O mesmo quadrado, fundo `primary`, texto `on-primary`, `--ff-font-display` 700, 28 px. A regra das iniciais do `StoreHeader` atual não muda | 36 px |
| Nome | `<h1>` em Letreiro: `--ff-font-display`, 800, 28/32, `ink`. `overflow-wrap: anywhere` (um nome sem espaços não alarga a página) | 40/44 |
| Status | `UiStatus` com `:open="isOpen"` e o `statusText` (o mesmo de hoje), abaixo do nome | Na mesma linha do nome, à direita dele, alinhado pela base |
| Condições | As partes do `deliverySummary` em Pequeno (14/20, `ink-2`), separadas por " · ", quebrando linha quando faltar espaço. Abaixo, o `UiButton` `tertiary` "Horários e pagamento", alinhado à esquerda | Condições e botão na mesma linha, o botão à direita |
| Loja fechada | `UiAlert kind="info"` com o texto de hoje ("Estamos fechados. Você pode montar seu pedido e finalizar quando abrirmos."), 16 px abaixo das condições | Igual |
| Acompanhar pedido | Um link em bloco: fundo `primary-soft`, texto `ink` 700, raio `md`, altura mínima 48 px, `symRoundedReceiptLong` à esquerda e `symRoundedChevronRight` à direita (os dois `aria-hidden`). O texto continua "Acompanhar pedido #N" | Igual |

O espaço entre as peças segue a escala de 4 (16 px entre o nome e as condições; 24 px entre o topo e o corpo).

## "Horários e pagamento" em camada

O `HoursDialog` passa a usar o `UiLayer` com `title="Horários e pagamento"`: no celular, sheet; no desktop, `modal`. O conteúdo não muda: a semana em `<dl>` (Hoje, Amanhã, ...) e a linha "Aceitamos: ...". O `<dl>` em duas colunas (dia em `ink-2`, horário em `ink`), Corpo 16/24; a linha de pagamento separada por uma borda `line` em cima, com 16 px de respiro.

O voltar do navegador fecha a camada (já vem do `UiLayer`). A camada não navega: a regra dos riscos da 003 (fechar antes de navegar) não se aplica aqui.

## Os estados da página

| Estado | Hoje | Com o Balcão |
|---|---|---|
| Loja não encontrada (404) | `<h1>` "Loja não encontrada" e um parágrafo | `UiEmpty` com `:level="1"`, `icon` `symRoundedStorefront`, título "Loja não encontrada", texto "Confira o endereço digitado.", sem ação |
| Erro ao carregar | `<p role="alert">` e um `q-btn` | Um `<div role="alert">` com o `UiEmpty`: `:level="1"`, `icon` `symRoundedCloudOff`, título "Algo deu errado", texto "Não foi possível carregar a loja.", e no slot `action` o `UiButton` "Tentar de novo", que chama `storefront.load` |
| Carregando | `q-spinner` | Não muda (o skeleton é da `loja/cardapio`) |

Os dois `UiEmpty` ficam centrados na página, com até 480 px de largura e 48 px de margem em cima.

**`UiEmpty` ganha a prop `level`** (`1 | 2 | 3`, padrão `3`): o nível do título (`h1`, `h2` ou `h3`). O visual do título não muda com o nível. Uma página sem `h1` perde o título para o leitor de tela: os dois estados acima são a página inteira.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| T1 | Loja com capa e logo | No `header`: o `img` da capa antes do `img[data-logo]`, os dois com `alt=""` e sem `loading`; o `h1` com o nome; o status com o `statusText` |
| T2 | Loja sem capa e sem logo | Nenhum `img` no `header`; a sigla é o primeiro `[aria-hidden="true"]` do `header` |
| T3 | Condições | `section` com `aria-label="Condições da loja"`, com as partes do `deliverySummary` e o botão "Horários e pagamento" |
| T4 | Clicar em "Horários e pagamento" | Abre um `role="dialog"` ligado ao título "Horários e pagamento", com os 7 dias e as formas de pagamento; o botão Fechar e o voltar do navegador fecham |
| T5 | Loja fechada · aberta | Um `role="status"` com o texto do aviso · nenhum |
| T6 | 404 · erro de rede | `h1` "Loja não encontrada", sem botão · `role="alert"` com "Não foi possível carregar a loja." e o botão "Tentar de novo", que recarrega |
| T7 | `UiEmpty` com `level` 1 · sem `level` | O título é `h1` · `h3` |
| T8 | `grep -n "\-\-ff-color-\|q-btn\|q-card\|q-dialog" apps/loja/src/modules/store/components/*.vue apps/loja/src/pages/StoreNotFoundPage.vue` | Nada. No `StorePage.vue`, os `--ff-color-*` que sobrarem são só os de "Nossas unidades" |
| T9 | `npm run build && npm run perf:size` | Passa; diga o JS da primeira carga antes (125 601 bytes na `main` em `a1ec6f0`) e depois, e a fonte que a loja padrão passa a carregar (o Bricolage entra aqui) |
| T10 | Prints: a loja `forno-alto` do `dev:seed` em 360 px e em 1280 px, com e sem capa; e a camada de horários aberta nas duas larguras | Conferidos pelo usuário na etapa 5 |
| T11 | `npm test` e `npm run e2e` | Passam, só com as mudanças de "Testes que mudam" |

Testes por papel, nome acessível e atributo `aria-*`; o `data-logo` é a exceção, para o e2e de imagens. Nenhum teste sem asserção nem `console.*`.

### Testes que mudam

Só estes, e só a busca: o que cada um confere continua igual.

| Arquivo | Caso | Mudança | Por quê |
|---|---|---|---|
| `StorePage.operation.test.ts` | L2 | `get('.conditions')` → `get('[aria-label="Condições da loja"]')` | A classe sai; a seção tem nome |
| `StorePage.operation.test.ts` | L4 | `get('.conditions button')` → o botão de nome "Horários e pagamento"; `get('.hours')` → `get('[role="dialog"]')` | O diálogo vira o `UiLayer` |
| `StorePage.images.test.ts` | L2 | `expect(all('header [aria-hidden="true"]')).toHaveLength(0)` → nenhum `[aria-hidden="true"]` do `header` tem o texto da sigla | O ponto do `UiStatus` é `aria-hidden`: o `header` passa a ter um, que não é a sigla |
| `StorePage.images.test.ts` e `StorePage.test.ts` | images L1 e L3; "mostra a sigla..." e os dois "a sigla de ..." | `get('header [aria-hidden="true"]')` → `all('header [aria-hidden="true"]')[0]` | O `get` exige um elemento só, e o ponto do `UiStatus` é o segundo. Acrescentado na revisão: faltou no arquivo original |
| `e2e/tests/funcionamento.spec.ts` | os dois | `store.locator('.conditions')` → `store.getByRole('region', { name: 'Condições da loja' })` | A classe sai |
| `e2e/tests/aparencia.spec.ts` | a loja mostra o logo | `header img.header__logo` → `header img[data-logo]` | A classe sai |

Se qualquer outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- O corpo da página: abas de categoria, "Mais pedidos", seções, cards, skeleton e "Nossas unidades" (`loja/cardapio`).
- A barra do carrinho e a coluna do carrinho no desktop (`loja/carrinho`).
- Apagar os apelidos `--ff-color-*` do `tokens.css` (`loja/aceite-balcao`).

## Ao terminar

Relatório da etapa 5: T1 a T11, um a um, com os números do T9. Os prints do T10, tirados com o Playwright do e2e contra o `npm run dev -w @foodflow/loja` (um script de uso único fora do repositório): diga onde estão os arquivos. Commit local, sem push.
