# Spec 003 — Loja Standard (direção Balcão)

> Épico: Loja · Versão: **v2** (05/12/2026) · Status: **aprovada** (PR #102, 05/12/2026). No [`ROADMAP.md`](../ROADMAP.md): a 003a é o item 1 do Marco 1 (concluída) e a 003b e a 003c são o item 6 do Marco 2.
> Gabarito: Spec 000 v3.6. Tudo que esta spec não diz segue a 000; **se as duas divergirem, a 000 vale**, a não ser que esta spec proponha uma decisão nova (seção 3).
> Referência visual: [`003/direcao-balcao.pdf`](003/direcao-balcao.pdf), com os tokens, os componentes e os estados. As telas são compostas a partir dele (decisão 124, seção 7.1).
> Tarefas em [`003/README.md`](003/README.md).
> Três fatias: **003a** (núcleo sem visual, concluída), **003b** (fundação visual) e **003c** (telas).
>
> **v2 (05/12/2026):** reescreve a 003b e a 003c sobre a loja que existe depois das specs 004 a 007. As telas agora incluem o produto simples, o funcionamento, o checkout e o acompanhamento. O tema vem gravado pelo admin, e as fotos já existem. A 003c não espera mais as telas do Claude Design (decisão 124). As perguntas abertas da v1 foram fechadas (seção 12).
> **v1 (02/12/2026):** substituiu o rascunho v0 (templates com slots). A loja passou a ter dois modelos, Standard e Custom (decisão 67).

## 1. Objetivo

A loja inteira (página da loja, produto, montador, carrinho, checkout e acompanhamento) é refeita no visual Balcão, no celular e no desktop, e passa a usar a marca de cada restaurante: o tema gravado na Aparência (spec 007), com o logo, a capa e as fotos. Ela tem que dar fome, ser óbvia de usar e deixar o restaurante orgulhoso do link que manda aos clientes. É o que vai ser mostrado na reunião de venda (Marco 2).

O que **não** muda: as regras. O que a loja calcula, envia e mostra de dados continua igual; muda a forma. A única regra nova é a quantidade no carrinho e no produto simples (seção 6.6).

## 2. Como funciona

1. Ao abrir, a loja lê o tema do restaurante (cor, fundo, fonte e raio) junto com o cardápio.
2. Uma função pura, a `deriveTheme`, transforma esses 4 valores em todas as cores e medidas que a tela usa: o tom do botão ao passar o mouse, o fundo do item escolhido, os cantos.
3. Um teste confere que **toda** combinação possível das listas continua legível. Por isso o restaurante não consegue escolher uma combinação ruim.
4. As telas usam um conjunto pequeno de componentes (botão, campo, card, barra do carrinho, camada), desenhados uma vez com os estados do PDF Balcão.
5. Cada tela é composta com esses componentes, em duas larguras: celular (360 px) e desktop (1280 px). No desktop, o carrinho fica numa coluna fixa à direita.
6. Fontes e ícones saem da própria loja, sem Google Fonts. O navegador só baixa a fonte que o restaurante escolheu.
7. Um teste no CI mede o tamanho do JavaScript e das fontes a cada PR. Se a loja engordar além do limite, o PR não passa.

## 3. Decisões

### 3.1 Já registradas

| # | Decisão | Status |
|---|---|---|
| 66 | Tema por loja só com tokens validados; o tenant nunca envia CSS, JS ou HTML | Aceita |
| 67 | Loja em dois modelos: Standard (nosso, tema por tokens) e Custom (app sob medida, mesma API, só com contrato) | Travada |
| 68 | O visual do Standard segue a direção Balcão | Travada |
| 69 | Orçamento de desempenho por front, verificado no CI | Proposta (detalhada pela 126) |
| 76 | `packages/store-core` guarda o comportamento da loja sem visual | Proposta |
| 77 | Tema = 4 tokens de listas fechadas; o resto é derivado por função pura testada para AA | Proposta |
| 78 | Fontes auto-hospedadas em `woff2` variável, subconjunto latino; ícones em SVG | Proposta |
| 123 | As listas de tokens moram em `packages/contracts`; a `deriveTheme` parte delas | Aceita |

### 3.2 Novas, que esta spec propõe

| # | Proposta | Por quê | Alternativa descartada |
|---|---|---|---|
| 124 | **A 003c segue sem as telas do Claude Design.** Cada tela é composta a partir do PDF Balcão (tokens, componentes e estados) pelas regras da seção 7.1, e a tarefa descreve o celular e o desktop. Se as telas chegarem depois, viram tarefas de ajuste | Esperar trava o Marco 2 sem data (Marco 0: "Adiado"), e a demo precisa de um produto vendável | Esperar as telas: acabamento melhor, mas sem prazo |
| 125 | **O token "fonte" vale para os títulos** (Display, Letreiro e H2). O corpo, os preços e os rótulos são sempre DM Sans | Fica em até 2 arquivos de fonte (seção 9), e o preço tabular não depende da fonte escolhida. É o que o PDF mostra nos três temas | A fonte do tema em tudo: até 2 pesos por fonte e números não tabulares em algumas |
| 126 | **Orçamento em duas partes.** O tamanho (JS da primeira carga e fontes) é medido por script sobre o build e reprova o PR no CI a partir da `loja/linha-de-base`. Lighthouse, LCP e CLS rodam por script local contra o build, na aceite da 003c, e entram no CI junto com o deploy de stage | O tamanho é determinístico e barato. O Lighthouse no CI pede Chrome, servidor e tolerância a ruído, o que cabe melhor junto com o stage | Lighthouse no CI já agora: mais uma peça frágil antes de existir ambiente publicado |
| 127 | **Componentes próprios em `apps/loja/src/ui/`**, com CSS escopado que só lê variáveis (`--ff-*`). Do Quasar, a loja passa a usar só o `QDialog` (por baixo da camada: foco preso, Esc, voltar) e o `QIcon` com SVG | O Balcão pede estados e medidas que brigam com os do Quasar (altura, anel de foco, raio); sobrescrever o Quasar custa mais que escrever 15 componentes pequenos. O `QDialog` resolve a parte difícil de acessibilidade | Estilizar os componentes do Quasar por CSS: menos código, mas cada estado vira uma briga de especificidade |

## 4. Glossário

| Termo | Significado |
|---|---|
| Standard | O front da loja mantido por nós (`apps/loja`) |
| Custom | Um front da loja feito sob medida para um cliente (decisão 67). Fora desta spec |
| Núcleo | O `packages/store-core`: comportamento da loja sem visual |
| Token de tema | Um dos 4 valores que o restaurante escolhe (seção 6.2) |
| Token de sistema | Um valor do Balcão que o restaurante não troca (espaçamento, sombras, cores de estado) |
| Camada | Bottom sheet no celular, modal ou drawer no desktop (seção 6.4) |

## 5. O núcleo: `packages/store-core` (fatia 003a, concluída)

Entregue nas tarefas T01 a T06 ([`003/README.md`](003/README.md)). As specs 004 a 006 acrescentaram ao núcleo o produto simples, o funcionamento, o checkout e o acompanhamento. As regras de fronteira estão no `.dependency-cruiser.cjs` (`store-core-only-allowed`, `store-core-no-visual-files`, `store-core-public-entry`). Esta versão da spec só acrescenta ao núcleo o tema (6.2) e a quantidade (6.6).

## 6. Fundação visual (fatia 003b)

### 6.1 Tokens de sistema

Valores do PDF Balcão, em `apps/loja/src/css/tokens.css`, que continua sendo o único arquivo da loja com cor literal (`tools/lint/colors.ts`):

- **Paleta:** Páprica `#C8441D` e Páprica clara `#FBE4D9` (promoção e urgência), Açafrão `#F2B33D` (destaque), Superfície `#FFFFFF`, Afundado `#EDE8E0`, Tinta `#1C1A17`, Tinta 2 `#5C564E`, Tinta 3 `#6E675E`, Linha `#E2DCD2`, Borda de campo `#8C857B`, Erro `#B3261E` (fundo `#FBE3E1`), Info `#2B5BA8`, Fundo pizza `#F3DFCB`, Fundo bebida `#DCEAE1`, Fundo doce `#F2DEDB`. A primária e o fundo da loja vêm do tema (6.2).
- **Tipografia:** Display 800 64/60, Letreiro 800 40/44, H2 700 24/28 (fonte do tema); H3 DM Sans 700 18/24, Corpo 400 16/24, Pequeno 500 14/20, Preço 700 tabular, Rótulo 700 12 em caixa-alta (sempre DM Sans). No celular, o Display cai para 40/44 e o Letreiro para 28/32.
- **Espaçamento:** base 4 (4, 8, 12, 16, 24, 32, 48, 64).
- **Sombras:** sm (card), md (hover), lg (sheet), só onde há camada.
- **Movimento:** 150 ms para estados, 240 ms ease-out para sheets e drawers, 320 ms para o preço que muda. Com `prefers-reduced-motion`, só a opacidade muda.
- **Foco:** anel de 3 px em Tinta, com 2 px de afastamento, em todo controle.

O texto do cupom (Páprica sobre Páprica clara, 4,0:1) não passa no AA. A faixa de cupom fica para a 008 (seção 11), que ajusta o token.

### 6.2 Tema (decisões 77, 123 e 125)

As listas e o `DEFAULT_THEME` estão em `packages/contracts/src/appearance.ts`. O tema chega na loja em `PublicStore.appearance.theme`.

**`deriveTheme(tokens: ThemeTokens): Record<string, string>`**, função pura em `packages/store-core/src/theme/`, devolve as variáveis CSS do tema:

| Variável | Regra | Manjericão (confere com o PDF) |
|---|---|---|
| `--ff-primary` | O hex da lista | `#1E6B47` |
| `--ff-primary-hover` | 20% de preto misturado na primária | `#185639` (PDF: `#175638`) |
| `--ff-primary-pressed` | 40% de preto | `#12402B` (PDF: `#0F4129`) |
| `--ff-primary-soft` | 88% de branco | `#E4EDE9` (PDF: `#E3EFE7`) |
| `--ff-on-primary` | Branco | `#FFFFFF` |
| `--ff-background` | O hex do fundo | `#F6F3EE` |
| `--ff-font-display` | A família da fonte, com reserva `system-ui, sans-serif` | `'Bricolage Grotesque Variable', …` |
| `--ff-radius-xs/md/lg/xl/pill` | Tabela abaixo | 6 / 12 / 16 / 24 / 999 px |

| Raio | xs (selo) | md (botão, campo) | lg (card) | xl (sheet) | pill (chip) |
|---|---|---|---|---|---|
| Reto | 2 | 4 | 4 | 8 | 4 |
| Suave | 4 | 8 | 12 | 16 | 999 |
| Arredondado | 6 | 12 | 16 | 24 | 999 |

A mistura é canal a canal em sRGB, com arredondamento: `c + (alvo − c) × t`.

**Teste de contraste** (a função `contrastRatio` fica no mesmo módulo e é exportada), para **toda** combinação de cor e fundo das listas:

| Par | Mínimo | Menor valor hoje |
|---|---|---|
| Branco sobre primária, hover e pressed | 4,5:1 | 6,37:1 |
| Primária sobre o fundo e sobre a Superfície (link, preço do item escolhido) | 4,5:1 | 5,75:1 |
| Primária sobre a primária suave (texto do item escolhido) | 4,5:1 | 5,35:1 |
| Tinta sobre a primária suave | 4,5:1 | 14,0:1 |

Os valores foram calculados na escrita desta spec. Uma cor nova só entra na lista se passar.

**Aplicação:** a loja aplica as variáveis no `document.documentElement` quando o `storefront` carrega a loja, e reaplica se o tema mudar. Antes de carregar (e na loja não encontrada), vale o `DEFAULT_THEME`, escrito no `tokens.css`.

O **chip ativo** usa Tinta, não a primária (PDF): funciona com qualquer tema.

### 6.3 Fontes e ícones (decisão 78)

- As 7 fontes da lista em `woff2` variável, subconjunto latino, pelos pacotes `@fontsource-variable/*`. O build da loja copia os arquivos; nada vem de terceiros em tempo de execução.
- Um `@font-face` por fonte, com `font-display: swap` e o `unicode-range` latino. O navegador só baixa a fonte em uso: a do tema e a DM Sans.
- Se a fonte do tema e a DM Sans passarem de 100 KB juntas, a fonte do tema entra só no eixo de peso (o pacote padrão do `@fontsource-variable` já é esse). Se ainda passar, a fonte sai da lista por decisão nova.
- Saem do `quasar.config.ts`: `roboto-font` e `material-icons`. Os ícones vêm de `@quasar/extras/material-symbols-rounded` em SVG, importados um a um (`import { symRoundedAdd } from …`), que o build remove quando não usados.

### 6.4 Componentes (decisão 127)

Em `apps/loja/src/ui/`, um arquivo por componente, com o prefixo `Ui`. Cada um com os estados que o PDF mostra: padrão, hover, foco, pressed (escala 0,98), loading que mantém a largura, disabled com o motivo escrito. Alvo de toque ≥ 44 px. Nenhum estado só por cor.

| Componente | Observação |
|---|---|
| `UiButton` (primário, secundário, terciário, destrutivo) e `UiIconButton` (44 px) | `loading` mantém a largura; `disabled` mostra o motivo no próprio rótulo |
| `UiQuantity` (− n +) | Limites mínimo e máximo; anuncia o valor (`aria-live`) |
| `UiField`, `UiTextArea` | Rótulo sempre visível; erro com ícone e texto; contador na área de texto |
| `UiChoice` (rádio e checkbox em cartão) | Com preço, "Esgotado" e "Limite atingido" |
| `UiChip`, `UiSegmented` | Chip ativo em Tinta, com contador opcional; segmentado para Entrega / Retirada |
| `UiBadge` | Mais pedido, Esgotado hoje e os outros variantes do PDF (só aparece o que tem dado) |
| `UiStatus` | "Aberto até 23h30" / "Fechado · abre às 18h", com ponto e texto |
| `UiPrice` | Números tabulares, "a partir de", preço antigo riscado |
| `UiProductCard` | Padrão, hover (eleva, foto 1,03), indisponível, skeleton no formato final |
| `UiActionBar` | Barra de ação: "Adicionar · n" à esquerda, o preço vivo à direita (animação de 320 ms) |
| `UiToast` | Com "Desfazer" opcional; some em 5 s; anunciado (`role="status"`) |
| `UiAlert` | Erro e informação, com ícone |
| `UiCartBar` | Celular: aparece com o 1º item e sobe 8 px em 240 ms ao adicionar |
| `UiEmpty` | Ícone, título, texto e uma ação |
| `UiLayer` | Bottom sheet no celular (< 1024 px), modal centrado ou drawer à direita no desktop. Sobre o `QDialog`: foco preso, Esc, botão Fechar; arrastar a alça para baixo fecha a sheet; voltar do navegador fecha a camada antes de sair da página |

Uma **página de componentes** (`/_componentes`, só no build de desenvolvimento) mostra cada componente em cada estado, com um seletor dos 3 temas do PDF (Esquina 42, Brasa Burger, Cantina Lume) e da largura.

### 6.5 Transição

A loja de hoje usa variáveis próprias (`--ff-color-primary`, `--ff-color-dark`, …). A `loja/tema` reescreve o `tokens.css` no Balcão e mantém os nomes antigos como **apelidos** dos novos. Assim, as telas de hoje já recebem a paleta e o tema enquanto a 003c as refaz uma a uma. A `loja/aceite-balcao` apaga os apelidos; o lint (`tools/lint/colors.ts`) passa a reprovar o nome antigo.

### 6.6 Quantidade (regra nova no núcleo)

- **Produto simples:** o `useProductBuilder` ganha a quantidade (1 a 50, o limite do contrato). O preço vivo e o "Adicionar · n" mostram a conta.
- **Carrinho:** `changeQuantity(id, n)` troca a quantidade na entrada do item e recota pelo servidor (`quotePizza` ou `quoteProduct`, como o checkout já faz). Enquanto recota, o item mostra loading; se a cotação falhar, a quantidade volta e o erro aparece.
- **Remover com desfazer:** `remove(id)` devolve o item removido e a posição; `restore(item, index)` o põe de volta no mesmo lugar.
- A pizza continua entrando com quantidade 1 pelo montador; a quantidade dela muda no carrinho.

### 6.7 Aceite da 003b

- A página de componentes mostra cada componente em cada estado, nos 3 temas.
- O teste de contraste da 6.2 passa para todas as combinações.
- Foco visível em todo controle; alvo de toque ≥ 44 px; zoom liberado (`<meta viewport>` sem `maximum-scale` nem `user-scalable=no`).
- O orçamento de tamanho (seção 9) passa no CI.
- O lint de cores continua passando.

## 7. Telas (fatia 003c)

### 7.1 Composição sem as telas do Claude Design (decisão 124)

As tarefas descrevem cada tela em texto, com estas regras:

- **Larguras:** celular de 360 a 1023 px; desktop a partir de 1024 px. Conteúdo com até 1200 px de largura, centrado. Margem lateral de 16 px no celular e de 32 px no desktop.
- **Coluna do carrinho:** no desktop, uma coluna fixa de 360 px à direita, na página da loja (a partir de 1024 px) e no montador (a partir de 1280 px, decisão 129).
- **Uma ação principal por tela**, no alcance do polegar no celular (barra fixa no rodapé). No desktop, ela fica no fim do conteúdo ou na coluna do carrinho.
- **Card de produto:** no celular, em linha (foto de 96 px à esquerda, como o skeleton do PDF); no desktop, em grade de cards verticais (foto em cima), com 2 colunas ao lado da coluna do carrinho.
- **Sem foto:** a pizza usa o desenho dela (`PizzaDrawing`) sobre o Fundo pizza; o produto usa o fundo de foto da categoria, com a inicial do nome.
- **Sem capa:** um gradiente da primária suave para o fundo.
- **Hierarquia:** um Letreiro por seção, um H2 por bloco, preço sempre na Etiqueta.

### 7.2 As telas

Cada tela em **celular (360 px)** e **desktop (1280 px)**:

| Tela | Hoje (arquivos) | Com o Balcão |
|---|---|---|
| Topo da loja | `StorePage.vue`, `StoreHeader.vue`, `ConditionsBar.vue`, `HoursDialog.vue`, `ClosedBanner.vue` | Capa (ou o gradiente), logo (ou a sigla), nome em Letreiro, status, tempo, taxa, pedido mínimo e "ver horários" em camada. Loja fechada: o status e um aviso no topo |
| Cardápio | `StorePage.vue`, `FeaturedList.vue`, `ProductSection.vue`, `ProductCard.vue`, `SoldOutBadge.vue` | Abas de categoria fixas no topo, que marcam a seção visível e levam a ela; "Destaques" em faixa rolável (decisão 128); seções com o card do Balcão; skeleton enquanto carrega |
| Produto simples | `ProductDialog.vue` | Camada (sheet ou modal) com foto, descrição, variações e adicionais em `UiChoice`, observação, quantidade e a barra de ação |
| Montador | `BuilderPage.vue` e os componentes de `modules/pizza-builder/components/` | Tamanho → sabores com a pizza dividida ao vivo → borda e adicionais por fração → barra de ação com o preço vivo. Inclui o diálogo "escolha qual sabor tirar". Continua página (`/montar`) |
| Carrinho | `CartBar.vue` | Barra no celular, que abre o carrinho em sheet; coluna fixa no desktop. Alterar quantidade e remover, com Desfazer; vazio com "Sua sacola está vazia" |
| Checkout | `CheckoutPage.vue`, `OrderSummary.vue` | Campos do Balcão, Entrega / Retirada em segmentado, bairro e pagamento em `UiChoice`, resumo; no desktop, o resumo vai para a coluna da direita |
| Acompanhamento | `OrderPage.vue` | Status atual em destaque (Info), linha do tempo, itens e totais, Pix quando houver |
| Estados | `StoreNotFoundPage.vue` e os estados de erro e carregamento | Loja não encontrada e erro de rede em `UiEmpty`; carregando em skeleton no formato final |

### 7.3 Aceite da 003c

- Os e2e atuais passam (`montador`, `produtos`, `funcionamento`, `aparencia`, `smoke`). Eles procuram por papéis e nomes acessíveis: o texto dos botões pode mudar, os papéis não. Um teste de tela que precise mudar de asserção está listado na tarefa, com o motivo.
- Um e2e novo em viewport de desktop cobre loja → montador → carrinho na coluna lateral → checkout.
- O tema gravado no admin aparece na loja (e2e: trocar a cor no admin e conferir a variável `--ff-primary` na loja).
- O roteiro de [`guides/demo-montador.md`](../guides/demo-montador.md) continua valendo, com os mesmos valores.
- O orçamento da seção 9 medido e passando, inclusive o Lighthouse (decisão 126).
- Nenhum apelido de variável antiga sobrou (6.5).

## 8. Rotas e navegação

- `/`: página da loja. `/montar`: montador. `/checkout` e `/pedido`: como hoje.
- `/_componentes`: só no build de desenvolvimento (6.4).
- O produto simples abre em camada, sem rota própria.
- Voltar do navegador fecha a camada aberta antes de sair da página.

## 9. Orçamento de desempenho (decisões 69 e 126)

| Medida | Limite | Onde |
|---|---|---|
| JS da primeira carga de `/` (gzip) | O de hoje + 15% | CI, a partir da `loja/linha-de-base` |
| Fontes de uma loja (a do tema + DM Sans) | Até 2 arquivos, ≤ 100 KB no total | CI |
| Lighthouse Performance, em perfil de celular (CPU 4×, 4G lenta) | ≥ 85 | Script local, na `loja/aceite-balcao` |
| LCP / CLS | ≤ 2,5 s / ≤ 0,1 | Idem |

Animação só em `transform` e `opacity`.

## 10. O que esta spec deixa pronto para o Custom

Sem construir nada para ele (decisão 67): o núcleo (`store-core`) com as regras, a `deriveTheme` e a `contrastRatio` no núcleo, e as regras do depcruise para `apps/loja*`. O resto do desenho do Custom fica para a spec do primeiro Custom.

## 11. Fora do escopo

- Busca no cardápio (o PDF mostra o vazio de busca; a busca não existe na loja).
- Faixa de cupom e o ajuste do token dela: com a 008 (cupons).
- Selos sem dado no cadastro (−15%, Vegetariano, Novo) e preço antigo riscado: o componente aceita, mas nenhuma tela usa.
- Fundo escuro.
- Front Custom, preview do link (Marco 3), SSR.
- Mudanças no admin.

## 12. Perguntas da v1, fechadas na v2

1. **Cor primária em lista fechada ou hex livre?** Lista fechada: a 007 já gravou os ids (decisão 123).
2. **Fundo escuro?** Fica fora da v1 (seção 11).
3. **O montador vira bottom sheet?** Continua página (`/montar`): tem passos demais para uma sheet, e o e2e já navega por ela.
