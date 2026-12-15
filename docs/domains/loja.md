# Domínio: a loja (`apps/loja`)

O que a loja faz **hoje**, depois da 003c. O comportamento pedido está na [spec 003](../specs/003-loja-standard.md), e as decisões, no [decisões](../decisoes.md) (126, 127 e 129 em especial).

## Rotas

Definidas em `apps/loja/src/router/routes.ts`. Cada loja é um subdomínio (`<slug>.loja.localhost`); quem decide a loja é a página, pelo endereço.

| Rota | Página | O que mostra |
|---|---|---|
| `/` | `apps/loja/src/pages/StorePage.vue` | Topo, abas, destaques, categorias do cardápio e unidades |
| `/montar` | `apps/loja/src/modules/menu-builder/pages/MenuBuilderPage.vue` | O montador de produtos de grade com divisão (`?produto=<id>`) |
| `/checkout` | `apps/loja/src/modules/checkout/pages/CheckoutPage.vue` | Dados do cliente, entrega, pagamento e envio |
| `/pedido` | `apps/loja/src/modules/orders/pages/OrderPage.vue` | O acompanhamento do pedido (consulta a cada 15 s, só com a aba visível) |
| `/_componentes` | `apps/loja/src/dev/ComponentsPage.vue` | Galeria dos componentes, só em desenvolvimento |
| outra | | Volta para `/` |

Sem loja para o endereço, a `StorePage` mostra `apps/loja/src/pages/StoreNotFoundPage.vue`. A raiz de cada página é um `<main>`: não há mais `q-layout` nem `q-page`.

## Módulos

Em `apps/loja/src/modules/`. Cada um tem `components/` e, quando há tela, `pages/`.

| Módulo | O que tem |
|---|---|
| `store` | Cabeçalho, barra de condições, horários, aviso de fechada, abas de categoria, unidades (com uma só, a seção vira "Nossa loja" e o cartão não repete o nome; spec 014) e o esqueleto de carregamento. `apps/loja/src/modules/store/sectionSpy.ts` marca a aba da seção à vista (no fim da página, a última). `apps/loja/src/modules/store/applyTheme.ts` grava as variáveis do tema no `:root` |
| `menu` | Destaques, seção por categoria, cartão e o diálogo do produto (a "página do produto" é esse diálogo). `apps/loja/src/modules/menu/tone.ts` escolhe o tom da foto de reserva pela categoria |
| `menu-builder` | O montador: passos, tamanho, partes e frações, adicionais, resumo com a foto de cada parte, rodapé e a lista de produtos da grade (sem desenho em fatias; decisão 182) |
| `cart` | `CartDock` (barra e sheet no celular, coluna no desktop), `CartPanel` e `CartLine` |
| `checkout` | A página de checkout e o resumo do pedido |
| `orders` | A página do pedido |

## O núcleo: `packages/store-core`

O comportamento sem visual (decisão 76): nenhum arquivo Vue e nenhum CSS. A loja importa de `@foodflow/store-core` e só dele (`packages/store-core/src/index.ts`). A regra de negócio mora aqui, e os componentes só a mostram.

| Parte | Caminho | O que faz |
|---|---|---|
| Carrinho | `packages/store-core/src/cart/cart.ts` | Um só tipo de item (`kind: 'item'`), que guarda a entrada que gerou a cotação. Chave `ff.cart.v3` |
| Persistência | `packages/store-core/src/cart/storage.ts` | Salva o carrinho no `localStorage` por 24 h desde a última mudança. Sem `localStorage`, nada lança |
| Quantidade | `packages/store-core/src/cart/useCartQuantity.ts` | Mudar a quantidade de um item e o teto `MAX_ITEM_QUANTITY` |
| Loja e cardápio | `packages/store-core/src/storefront/storefront.ts` | Carrega a loja e o cardápio (`getMenu`); `reloadStore` relê a loja, e a `StorePage` o chama a cada 60 s com a aba visível (`useVisibleInterval`); `reloadMenu` relê o cardápio |
| Montador | `packages/store-core/src/menu-builder/useSizedBuilder.ts` | O estado do montador de tamanho e a cotação (`quoteItem`, de `@foodflow/menu-pricing`) |
| Adicionar | `packages/store-core/src/menu-builder/useAddMenuItem.ts` | Pedem a cotação ao servidor e só então põem no carrinho |
| Produto | `packages/store-core/src/menu-builder/useVariantBuilder.ts` | O estado do diálogo do produto (variação ou combo) e a cotação (`quoteItem`) |
| Checkout | `packages/store-core/src/checkout/useCheckout.ts` | O formulário, o envio e a tentativa de pedido |
| Endereço | `packages/store-core/src/checkout/address-lookup.ts` | Regras puras: o que o CEP preenche (`applyCep`) e a área que ele sugere (`suggestNeighborhood`, com `normalizePlaceName`); `applyAreaResult` decide a marca pelo ponto do endereço (spec 030) |
| Consulta visível | `packages/store-core/src/polling/useVisibleInterval.ts` | O intervalo das consultas da loja: para com a aba escondida e, quando ela volta, consulta na hora e recomeça (034b) |
| Pedido | `packages/store-core/src/order/useOrderTracking.ts` | Consulta o pedido a cada 15 s com a aba visível (`useVisibleInterval`) |
| Tema | `packages/store-core/src/theme/deriveTheme.ts` | Das escolhas do restaurante às variáveis CSS |

**Endereço no checkout (spec 025, decisão 203).** Na entrega, o cliente digita o CEP (máscara `#####-###`); com 8 dígitos o `useCheckout` busca em `GET /public/cep/:cep` e preenche rua, bairro, cidade e UF, e a tela leva o foco ao número. "Não sei o CEP" libera os campos sem o CEP; cidade e UF já vêm com as da loja (`PublicStore.units[].city` e `state`). Na entrega por bairro, o bairro do CEP é comparado com a lista da loja, sem acento e sem diferença de maiúscula: se casar, a área vem marcada com "Sugerido pelo seu CEP"; se não, aparece o aviso e nada é marcado. A sugestão nunca troca a área que o cliente já escolheu, e a taxa é a da área escolhida (decisão 200). CEP inexistente ou fora do ar só mostra um aviso: o pedido nunca fica preso no CEP. O aparelho lembra o endereço em `ff.customer.v2`; do `ff.customer.v1` aproveita nome e telefone, descarta o endereço em texto e apaga a chave.

**Área pelo ponto do endereço (spec 030, decisão 209).** Na entrega por bairro, ao sair de Número (ou de Rua e Cidade, com o Número preenchido), o `useCheckout.locateArea()` chama `GET /public/stores/by-host/:host/delivery-area`, no máximo uma vez por endereço. `match` marca a área com "Pelo seu endereço", e vale mais que a sugestão do CEP; `outside` mostra "Seu endereço parece fora da área de entrega. Confira o bairro."; `unknown` ou erro não mudam nada e a sugestão do CEP continua. A escolha do cliente nunca é trocada, e a taxa segue sendo a da área escolhida, calculada pelo servidor no pedido.

O servidor é quem confere o preço: se ele mudou, a loja avisa e mostra o novo total antes de o item entrar.

## Componentes `ui/` e o que resta do Quasar

Os componentes visuais da loja são próprios, em `apps/loja/src/ui/` (decisão 127): `UiButton`, `UiIconButton`, `UiField`, `UiTextArea`, `UiChoice`, `UiSegmented`, `UiQuantity`, `UiChip`, `UiBadge`, `UiStatus`, `UiAlert`, `UiEmpty`, `UiPrice`, `UiProductCard`, `UiProductCardSkeleton`, `UiCartBar`, `UiActionBar`, `UiLayer` e `UiToastHost` (com `apps/loja/src/ui/toast.ts`).

Do Quasar restam só:

- **`QDialog`**, por baixo do `apps/loja/src/ui/UiLayer.vue`. A camada é bottom sheet no celular, modal ou drawer no desktop. `apps/loja/src/ui/layerHistory.ts` faz o voltar do navegador fechá-la;
- **`QIcon`**, com o SVG passado direto (`@quasar/extras/material-symbols-rounded`). O `iconSet` do Quasar saiu do `apps/loja/quasar.config.ts` na `loja/aceite-balcao`;
- **`useQuasar`** e `Screen`, para saber a largura da tela;
- o **CSS base** do Quasar, que a build inclui. O `CartDock` usa a classe `fixed-bottom` dele.

Nenhum `<q-...>` sobrou nos arquivos Vue da loja. O `npm run lint` reprova o nome antigo dos tokens (`--ff-color-`).

## Tema, fontes e larguras

- **Tokens:** `apps/loja/src/css/tokens.css` tem todas as cores, em dois blocos: o tema padrão (a loja tem cor antes de carregar) e o sistema do Balcão. Nenhum outro arquivo tem cor literal (`tools/lint/colors.ts`).
- **O tema do restaurante:** o `apps/loja/src/App.vue` aplica `deriveTheme` (ou o `DEFAULT_THEME`, sem tema gravado) sobre o bloco do tema padrão. A cor escolhida no admin chega à loja como `--ff-primary`.
- **Fontes:** `apps/loja/src/css/fonts.css`, servidas pela própria loja (decisão 78). O navegador só baixa a fonte do tema (`--ff-font-display`) e a DM Sans (`--ff-font-body`).
- **Larguras:** celular até 1023 px, desktop a partir de 1024 px. Na loja, a coluna do carrinho entra a partir de 1024 px. No montador, só a partir de 1280 px (decisão 129): de 1024 a 1279 px ele fica com duas colunas, sem sacola.

## Orçamento

- **`npm run perf:size`** (`tools/perf/size.ts`, limites em `tools/perf/budget.json`): o JS gzip da primeira carga de `/` e as fontes de cada loja. Roda no CI.
- O Lighthouse local (`perf:lighthouse`) saiu junto com o e2e (decisão 195). O LCP do forno-alto com capa é a imagem da capa. Um `<script>` inline no `apps/loja/index.html` (726 bytes, fora do JS da primeira carga) pede a loja antes do JS e, se houver `appearance.coverUrl`, acrescenta um `<link rel="preload" as="image" fetchpriority="high">` ao `<head>`. Ele não lança erro: rede, 404 ou sem capa terminam em silêncio, e o app pede a loja de novo como sempre. A `img` da capa (`apps/loja/src/modules/store/components/StoreHeader.vue`) leva `fetchpriority="high"` e `loading="eager"`. Medido em 07/12/2026 (cinco execuções): LCP de 3,76 s (mediana) para 2,11 s, nota de 85 para 90, CLS 0.
