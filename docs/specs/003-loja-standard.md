# Spec 003 — Loja Standard (direção Balcão)

> Épico: Loja · Versão: **v1** (02/12/2026) · Status: em discussão. No [`ROADMAP.md`](../ROADMAP.md) (decisão 80): a 003a é o item 1 do Marco 1, e a 003b e a 003c, o item 6 do Marco 2.
> Gabarito: Spec 000 v3.6. Tudo que esta spec não diz segue a 000; **se as duas divergirem, a 000 vale**, a não ser que esta spec proponha uma decisão nova (seção 2).
> Referência visual: [`003/direcao-balcao.pdf`](003/direcao-balcao.pdf) (tokens, componentes e estados). As telas montadas ainda estão com o Claude Design (seção 9).
> Tarefas: [`003/README.md`](003/README.md) (003a, com os ajustes desta spec, e as tarefas T05 e T06, que vêm do roteiro).
> Dividida em três fatias: **003a** (núcleo sem visual), **003b** (fundação visual) e **003c** (telas). A 003a não depende do design e pode começar já.
>
> **v1 (02/12/2026):** substitui o rascunho v0 (templates com slots e as propostas 67–70 daquela versão). A loja passa a ter dois modelos, Standard e Custom (decisão 67), e esta spec trata só do Standard.

## 1. Objetivo

A loja que existe hoje (página da loja, montador e carrinho) é refeita no visual Balcão, em celular e desktop, e fica pronta para receber a marca de cada restaurante por tokens. Ela tem que dar fome, ser óbvia de usar e fazer o restaurante ter orgulho do link que manda aos clientes.

Junto com isso, as regras do montador e do carrinho saem do app para um pacote sem visual, o **`packages/store-core`**. O Standard é o primeiro consumidor dele; um front Custom, quando houver contrato (decisão 67), será o segundo. Esse pacote é o que impede um front Custom de virar uma cópia das regras.

O que esta spec **não** faz: produtos além de pizza (spec do catálogo geral, decisão 71), checkout e pedido (Fase 2), a tela de aparência no admin e o upload de imagens (spec de aparência). A loja continua parando no carrinho; o que muda é como ela parece e onde as regras moram.

## 2. Decisões

Já registradas no `decisoes.md` e aplicadas aqui:

| # | Decisão | Status |
|---|---|---|
| 66 | Tema por loja só com tokens validados; o tenant nunca envia CSS, JS ou HTML | Aceita |
| 67 | Loja em dois modelos: Standard (nosso, tema por tokens) e Custom (app sob medida, mesma API, só com contrato) | Travada |
| 68 | O visual do Standard segue a direção Balcão | Travada |
| 69 | Orçamento de desempenho por front, verificado no CI | Proposta |
| 70 | Sem editor de site para o restaurante | Proposta |

Novas, que esta spec propõe:

| # | Proposta | Por quê, em uma linha |
|---|---|---|
| 76 | **`packages/store-core`** guarda o comportamento da loja sem nenhum visual: o estado do montador, a reconciliação do "Adicionar" com o servidor, o carrinho e o carregamento da loja. São regras em TypeScript puro, com composables Vue finos por cima; nenhum `.vue`, nenhum CSS. Um front da loja não reimplementa o que está nele | Um front Custom muda a tela, nunca a regra. Segue o precedente do `pizza-pricing` (decisão 58) |
| 77 | O tema do restaurante são **4 tokens** escolhidos em listas fechadas: cor primária, fundo, fonte e raio. O resto da paleta é derivado por uma função pura, testada para contraste WCAG AA em toda combinação possível | Uma combinação ruim não chega ao cliente final: se não passa no teste, não está na lista |
| 78 | Fontes **auto-hospedadas** em `woff2` variável, só o subconjunto latino. Sem Google Fonts, sem fonte de ícones: os ícones são SVG, importados um a um | Privacidade (sem terceiros), orçamento de desempenho e decisão 66 (fonte de lista fechada) |

## 3. Glossário

| Termo | Significado |
|---|---|
| Standard | O front da loja mantido por nós, usado pela maioria dos restaurantes (`apps/loja`) |
| Custom | Um front da loja feito sob medida para um cliente (decisão 67). Fora desta spec |
| Núcleo | O `packages/store-core`: comportamento da loja sem visual |
| Token de tema | Um dos 4 valores que o restaurante escolhe (seção 5.2) |
| Token de sistema | Um valor do Balcão que o restaurante não troca (espaçamento, sombras, cores de estado) |

## 4. O núcleo: `packages/store-core` (fatia 003a)

### 4.1 O que entra

| Hoje em `apps/loja` | Vai para o núcleo |
|---|---|
| `modules/pizza-builder/usePizzaBuilder.ts` | Regras puras do montador + composable |
| `modules/pizza-builder/useAddToCart.ts` | Reconciliação com o `quote` + composable |
| `modules/pizza-builder/menu.ts` e `format.ts` | Montagem do cardápio e formatação de preço |
| `stores/cart.ts` | Carrinho |
| `stores/storefront.ts` | Carregamento da loja e do cardápio pelo host |

Fica no app, porque é visual: `geometry.ts` (o desenho da pizza), `colors.ts` (a paleta de reserva dos sabores) e todos os componentes.

Os testes que cobrem o que mudou de lugar mudam junto (`usePizzaBuilder`, `useAddToCart`, `cart`, `menu`). É mudança de lugar, não de regra: nenhum teste muda de asserção. Os testes de tela continuam na loja.

### 4.2 Estrutura

```
packages/store-core/
  src/
    pizza-builder/   regras puras (state.ts) + composable (use-pizza-builder.ts)
    cart/            carrinho + store Pinia
    storefront/      carregamento por host + store Pinia
    format.ts
    index.ts         a única entrada pública
  test/
```

A separação entre regra pura e composable existe para que as regras sejam testadas sem Vue e sem DOM. O composable só liga a regra a `ref` e `computed`.

### 4.3 Fronteiras (dependency-cruiser, com teste em `tools/depcruise`)

- `store-core-no-visual`: o `store-core` importa só `contracts`, `api-client`, `pizza-pricing`, `vue` e `pinia`. Nada de `quasar`, `.vue` ou `.css`.
- `frontends-no-backend` passa a valer para todo `apps/loja*`, não só para `apps/loja`.
- Um front da loja importa o núcleo só pelo `index.ts`.

### 4.4 Aceite da 003a

- Todos os testes atuais passam, com os movidos rodando dentro do pacote.
- O e2e do montador passa sem mudança.
- A loja fica visualmente idêntica (a 003a não toca em CSS).
- As regras novas do depcruise têm teste negativo, como as outras.

## 5. Fundação visual (fatia 003b)

### 5.1 Tokens de sistema

Valores do PDF Balcão, num único `tokens.css`, que continua sendo o único arquivo com cor literal (o lint de cores da 000 continua valendo):

- **Paleta:** Manjericão (`#1E6B47`, primária padrão), Páprica (promoção e urgência), Açafrão (destaque), Farinha (fundo padrão), Superfície, Afundado, Tinta 1–3, Linha, Borda de campo, Erro, Info e os fundos de foto.
- **Espaçamento:** base 4 (4, 8, 12, 16, 24, 32, 48, 64).
- **Raios:** xs 6, md 12, lg 16, xl 24 e pill. O token de tema "raio" (5.2) escala esses valores.
- **Sombras:** sm, md e lg, só onde há camada.
- **Movimento:** 150 ms para estados, 240 ms para sheets e drawers, 320 ms para o preço que muda. Com `prefers-reduced-motion`, só opacidade.

Duas correções sobre o PDF, já pedidas ao Claude Design:
- O texto do cupom (Páprica sobre Páprica clara) dá 4,0:1 e não passa no AA. O token será ajustado.
- A referência a "decisão 29" é a decisão 66.

### 5.2 Tokens de tema (decisão 77)

| Token | Lista fechada (proposta inicial) | Padrão |
|---|---|---|
| Cor primária | 8 a 12 cores nomeadas, testadas (ex.: Manjericão, Anil, Vinho, Páprica escura, Grafite) | Manjericão |
| Fundo | Farinha, Neutro, Creme | Farinha |
| Fonte | 6 a 8 fontes (ex.: Bricolage Grotesque, DM Sans, Fraunces) | Bricolage Grotesque |
| Raio | Reto, Suave, Arredondado | Arredondado |

- **`deriveTheme(tokens)`** é uma função pura (no `store-core`, para o Custom poder usar) que devolve as variáveis CSS: a primária, a versão escura (hover e pressed), a clara (selecionado), o texto sobre a primária e a escala de raios.
- **Teste de contraste:** para **cada** combinação de cor e fundo das listas, o teste confere AA (4,5:1 para texto, 3:1 para borda e ícone) em todos os pares que a loja usa. Uma cor nova só entra na lista se passar.
- O **chip ativo** usa Tinta, e não a primária (do PDF): ele funciona com qualquer tema.
- Nesta spec, o tema vem de um valor padrão na loja. O campo no `PublicStore` e a tela no admin vêm com a spec de aparência, sem mudar a `deriveTheme`.

### 5.3 Fontes e ícones (decisão 78)

- Bricolage Grotesque (títulos) e DM Sans (corpo) em `woff2` variável, subconjunto latino, servidas pela própria loja, com `font-display: swap`.
- Se o par não couber no orçamento (seção 8), a alternativa é Bricolage estática só no peso 800, para os títulos.
- Saem do `quasar.config`: `roboto-font` e `material-icons`. Os ícones vêm de `@quasar/extras` em SVG, importados um a um, que o build remove quando não usados.

### 5.4 Componentes

Os do PDF, cada um com os estados que o PDF mostra (padrão, hover, foco com anel de 3 px, pressed, loading que mantém a largura, disabled com motivo):

| Componente | Observação |
|---|---|
| Botão (primário, secundário, terciário, destrutivo, ícone de 44 px) | |
| Quantidade (− n +) | |
| Barra de ação do produto | Mostra "Adicionar · n" e o preço vivo |
| Campo, área de texto com contador | Erro com ícone e texto, nunca só por cor |
| Opção (rádio e checkbox em cartão) | Com preço, esgotado e "limite atingido" |
| Chip de categoria, segmentado (Entrega / Retirada) | |
| Selos (Mais pedido, −15%, Vegetariano, Novo, Esgotado hoje) e status (Aberto até / Fechado, abre às) | |
| Etiqueta de preço | Números tabulares, "a partir de", preço antigo riscado |
| Card de produto | Padrão, hover, indisponível, skeleton no formato final |
| Toast com Desfazer, alerta de erro, faixa de cupom | |
| Barra do carrinho (celular) | Aparece com o 1º item e sobe 8 px ao adicionar |
| Vazios | Sacola vazia, busca sem resultado |
| Bottom sheet (celular) / modal e drawer (desktop) | Arrasta para fechar, botão Fechar, foco preso, Esc |

### 5.5 Aceite da 003b

- Uma página interna de componentes (só no build de desenvolvimento) mostra cada componente em cada estado, com os 3 temas de exemplo do PDF.
- O teste de contraste da 5.2 passa para todas as combinações.
- Foco visível em todo controle; alvo de toque ≥ 44 px; zoom liberado (`<meta viewport>` sem `maximum-scale` nem `user-scalable=no`).
- O lint de cores continua passando.

## 6. Telas (fatia 003c)

Depende das telas do Claude Design (seção 9). Cada tela em **celular (360 px)** e **desktop (1280 px)**:

| Tela | Hoje | Com o Balcão |
|---|---|---|
| Página da loja | Nome, unidades, cardápio de pizzas | Capa com logo (a sigla, enquanto não houver upload), status, tempo e taxa quando existirem; abas de categoria fixas no topo que marcam a seção visível; cards de produto; "mais pedidos" |
| Montador | `/montar` | Tamanho → sabores com a pizza dividida ao vivo → borda e adicionais por fração → barra de ação com o preço vivo. Inclui o diálogo "escolha qual sabor tirar" |
| Carrinho | Barra + lista | Barra no celular, coluna fixa à direita no desktop (≥ 1024 px). Remover e alterar quantidade, com Desfazer |
| Loja fechada | Selo | Selo + aviso no topo; o montador funciona, o "Adicionar" mostra o motivo |
| Loja não encontrada, erro de rede, carregando | Existem | No visual novo; carregando é skeleton no formato final |

**Sem foto ainda** (o upload vem na spec de aparência): o card de pizza usa o desenho da pizza no fundo de foto, e a capa usa um gradiente derivado dos tokens.

### 6.1 Aceite da 003c

- O e2e atual do montador passa. Ele procura por papéis e nomes acessíveis, e não por classes: o texto dos botões pode mudar, os papéis não.
- Um e2e novo em viewport de desktop cobre o mesmo caminho com o carrinho na coluna lateral.
- O roteiro de [`guides/demo-montador.md`](../guides/demo-montador.md) continua valendo, com os mesmos valores.
- Orçamento de desempenho (seção 8) medido e passando.

## 7. Rotas e navegação

- `/`: página da loja.
- `/montar`: montador. No desktop, fica com o carrinho na coluna lateral.
- O produto simples (sem montador) abre em bottom sheet no celular e em modal no desktop. Ele chega com a spec do catálogo geral, mas o componente de camada (5.4) já nasce aqui.
- Voltar do navegador fecha a sheet aberta antes de sair da página.

## 8. Orçamento de desempenho (decisão 69)

Medido no CI em perfil de celular (CPU 4× mais lenta, 4G lenta do Lighthouse):

| Medida | Limite inicial |
|---|---|
| JS da página da loja (gzip, primeira carga) | o de hoje + 15% |
| Fontes | até 2 arquivos, ≤ 100 KB no total |
| Lighthouse Performance | ≥ 85 |
| LCP / CLS | ≤ 2,5 s / ≤ 0,1 |

A primeira tarefa da 003b mede a loja de hoje e fixa a linha de base. Animação só em `transform` e `opacity`.

## 9. Dependência: telas do Claude Design

Pedido feito em 02/12/2026, sobre a direção Balcão: as telas da seção 6 em 360 e 1280 px, o montador completo, a tela "Aparência da loja" do admin, cards com **foto real** (não só ilustração recortada), nomes de loja longos e a confirmação das fontes no orçamento. A 003c só é quebrada em tarefas quando elas chegarem; a 003a e a 003b não esperam.

## 10. O que esta spec deixa pronto para o Custom

Sem construir nada para ele (decisão 67), a 003 deixa:

- o núcleo (`store-core`) com as regras, que um app Custom importa;
- a `deriveTheme`, se o Custom quiser partir dos tokens;
- as regras do depcruise já escritas para `apps/loja*`.

O resto do desenho do Custom (roteamento host → app na borda, nome dos apps, CSP e scripts de terceiros, testes mínimos, contrato de manutenção) fica para a spec do primeiro Custom.

## 11. Fora do escopo

- Produtos além de pizza (spec do catálogo geral).
- Checkout, pedido e acompanhamento (Fase 2).
- Tela de aparência no admin, tema gravado por loja e upload de imagens (spec de aparência).
- Horários, taxa de entrega e pedido mínimo (spec de funcionamento da loja). A capa mostra esses dados só quando existirem.
- Front Custom, preview do link (Fase 3), SSR.

## 12. Perguntas abertas

1. **Cor primária em lista fechada ou hex livre?** O PDF propõe lista fechada, e esta spec também (decisão 77): o contraste fica garantido e o visual controlado. O custo é que a cor exata da marca do restaurante pode não estar na lista. Alternativa: hex livre, com a `deriveTheme` escurecendo a cor até passar no AA.
2. **Fundo escuro na lista de fundos?** Fica fora da v1: dobra o teste de contraste e as fotos de comida rendem menos.
3. **O montador vira bottom sheet como o produto simples, ou continua página?** Depende das telas; esta spec assume página.
