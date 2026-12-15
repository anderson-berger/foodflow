# FoodFlow — Roadmap até a v1

> Fonte oficial do planejamento e **o único lugar com status de tarefa** (decisões 80 e 84). O escopo técnico de cada tarefa está na spec e no arquivo da tarefa; aqui fica só a ordem, a dependência e o status.
> Atualizado em: 13/12/2026, com a 028 (áreas desenhadas), a 020 (PR #206), o estudo da 021 (PR #207), a 022 (turno de Pedidos num cartão; PR #208), a 018 (controles do Quasar direto no admin; PR #210), a 023 (endereço da loja; PR #209), a 024a (Horários no desktop; PR #211) e a 025 (endereço no checkout).

**Mudou o rumo, muda aqui.** Qualquer mudança de ordem ou de escopo vira uma decisão numerada no [`decisoes.md`](decisoes.md) e uma edição deste arquivo. Conversa não muda o roadmap.

## Onde estamos

**Marco 1 — O pedido funciona** · 003a, 004 e 005 concluídas · em andamento: spec **006** (pedido), aprovada (PR #68). A 006a está concluída: do carrinho à página do pedido (PRs #71 a #76 e #78, com a correção #79). Da 006b, estão concluídas a `pedidos/api-painel` (PR #77), a `admin/painel-pedidos` (PR #83), a `admin/acoes-pedido` (PR #85) e a `admin/alarme-pedidos` (PR #87): o painel está completo (o roteiro manual da `admin/alarme-pedidos` está pendente com o usuário). A `pedidos/cancelamento-automatico` está concluída (PR #88). A `pedidos/comanda` segue bloqueada pela H5 (impressão), que espera a mensagem ao dono do piloto; sem ela, a `pedidos/aceite` também não começa. O arquivo de cada tarefa vai no PR da anterior (decisão 98).

**Marco 2 — A loja vende** · uma linha por spec (decisão 206; PR #215):

- A **007** (aparência) está concluída (PR #100). A 003b + 003c (visual Balcão) tem a spec v2 aprovada (PR #102) e 15 tarefas; concluídas a `loja/linha-de-base` e a `loja/tema` (PR #103); concluídas também a `carrinho/quantidade` (PR #104) e a `loja/fontes-icones` (PR #105); concluídas também a `loja/componentes-base` (PR #106) e a `loja/componentes-camadas` (PR #107): **a 003b está concluída**. Da 003c, estão concluídas a `loja/topo-loja` (PR #109), a `loja/montador-sabores` (PR #112), a `loja/cardapio` (PR #113) a `loja/montador-adicionais` (PR #114), a `loja/carrinho` (PR #115), a `loja/checkout` (PR #116), a `loja/produto` (PR #117) e a `loja/acompanhamento` (PR #118). A `loja/aceite-balcao` está concluída (PR #120). A `loja/desempenho-capa` está concluída (PR #122): com a capa pré-carregada, a mediana do LCP caiu de 3,76 s para 2,11 s. **A 003c está concluída.** A **008** (cupons) tem o estudo feito (decisões 130 a 133) e a [spec](specs/008-cupons.md) aprovada (PR #123; decisões 134 a 142), com 9 tarefas ([`specs/008/README.md`](specs/008/README.md)). A `cupons/contratos` (PR #124) e a `cupons/migration` (PR #125) estão concluídas. A `cupons/api-admin` está concluída (PR #126; decisão 143). A `admin/cupons` (PR #127) e a `pedidos/cupom` (PR #128) estão concluídas. A `admin/desconto-pedido` e a `loja/cupom-checkout` estão concluídas (PR #130). A `loja/faixa-cupom` está concluída (PR #131). A `cupons/aceite` está concluída (PR #132): **a 008 está concluída**.
- A **009** (admin organizado; decisão 144) está concluída (PR #133), numa branch só ([spec](specs/009-admin-organizado.md)).
- A **009b** (admin com o visual da loja; decisão 145) está concluída: 7 tarefas, PRs #136, #141, #144 a #149 ([spec](specs/009b-admin-visual.md)).
- A **009c** (layout do admin e Cardápio em tabela; decisão 158) tem a [spec](specs/009c-admin-layout.md) aprovada e 2 tarefas; a `admin/layout-base` está concluída (PR #155) e a `admin/cardapio-tabela` também (PR #157): a correção do celular (sub-abas e "Novo sabor") também (PR #159). A decisão 160 pôs Pizzas, Produtos e Disponibilidade no menu lateral: a `admin/cardapio-submenu`, 3ª tarefa da 009c, está concluída (PR #162): **a 009c está concluída**. A correção do menu no celular está concluída (PR #164). O botão de criar no cabeçalho do cartão vira só o "+" no celular (`FfButton` `collapse`): concluído (PR #165). A decisão 161 tira o limite de 1280 px da coluna (PR #166).
- A **013** (cardápio unificado: tudo é produto) tem o [estudo](specs/013/estudo.md) concluído (PR #167; decisões 162 a 168) e a [spec](specs/013-cardapio-unificado.md) aprovada (PR #168; decisões 169 a 177), com 13 tarefas. Concluídas: `cardapio/contratos-calculo` (PR #169), `cardapio/migration` (PR #170), `cardapio/api-admin-base` (PR #171), `cardapio/api-publica` (PR #172) `cardapio/api-admin-produtos` (PR #173) e `cardapio/api-admin-opcoes` (PR #174). Concluídas também a `admin/cardapio-configuracao` (PR #175), a `loja/cardapio-store-core` (PR #176), a `admin/cardapio-adicionais` (PR #177) e a `loja/cardapio-telas` (PR #178): a loja já vende pelo cardápio novo. A `admin/cardapio-produtos` está concluída (PR #180): o dono monta o cardápio pelas telas novas. A `cardapio/disponibilidade` está concluída (PR #182): o esgotado vale no cardápio novo. A `remover-antigos` virou duas (PR #181): a `cardapio/remover-antigos-telas` (11a) está concluída (PR #183), e a `cardapio/remover-antigos-api` (11b) também (PR #185); ela também ordena as opções do item com tamanho no `quoteItem`. A `cardapio/aceite` está concluída (PR #197; [arquivo](specs/013/cardapio-aceite.md)). Categoria, produto e grade só se desativam (decisão 178). Ela vem antes do deploy de stage (decisão 177). A 003c segue sem as telas do Claude Design (decisão 124).
- A **014** (uma loja por tenant; decisão 179) tem a [spec](specs/014-uma-loja-por-tenant.md) aprovada (PR #184; decisões 179 a 181), com 2 tarefas: outro negócio do mesmo dono vira outro tenant. A `plataforma/unidade-no-cadastro` (PR #187) e a `admin/uma-loja` (PR #188) estão concluídas: **a 014 está concluída**. O ajuste `fix/loja-uma-unidade` (a loja com uma unidade não repete o nome) está concluído (PR #189). O ajuste `fix/produto-sem-cor` (decisão 182) está concluído (PR #192): o produto perdeu a cor, e a montagem troca o desenho em fatias pela foto de cada parte.
- A **015** (cadastro de produto: o essencial primeiro, o resto recolhido, a foto ao criar e a prévia da loja; decisões 184 a 186) está concluída (PR #194), com as 3 tarefas numa branch só (decisão 187: uma branch e um PR por funcionalidade). O menu fixo (PR #191) está concluído.
- A **009d** (moldura do admin: menu em seções e cabeçalho; decisão 188) tem a [spec](specs/009d-admin-moldura.md) aprovada; a `admin/menu-e-cabecalho` está concluída (PR #196). A `admin/regras-visuais` (decisão 189) está concluída (PR #199). A tarefa 3 virou a **022** (o "Iniciar turno" num cartão no topo de Pedidos, sem tela cheia; decisão 190; [spec](specs/022-turno-pedidos.md)), concluída (PR #208).
- A **016** (esgotado na lista; decisões 183 e 191) está concluída (PR #200), numa branch só (decisão 187; [spec](specs/016-esgotado-na-lista.md)).
- A **017** (produto novo em modal, com rascunho; decisão 192) está concluída (PR #202), numa branch só (decisão 187; [spec](specs/017-produto-em-modal.md)). O ajuste dela (um scroll só no modal; a pergunta "Continuar" ou "Começar outro" no lugar do botão "Continuar: …") está concluído (PR #203).
- A **019** (a barra de salvar sempre visível; decisão 194) está concluída (PR #204), numa branch só ([spec](specs/019-barra-salvar-visivel.md)).
- A **020** (o esgotado só volta quando alguém reativa; decisão 196) está concluída (PR #206; [spec](specs/020-esgotado-manual.md)). A partir de 13/12/2026 vale o processo v2 (decisão 195): plano no plan mode, execução pelo Sonnet, um commit e um PR por tarefa, sem e2e. A decisão 205 ajusta o executor para gastar menos token ([027](specs/027-economia-subagente.md); PR #214).
- A **021** (endereço, mapa e áreas de entrega) tem o [estudo](specs/021-estudo-endereco-entrega.md) aprovado (PR #207; decisões 197 a 200), com 4 tarefas. A **028** (`entrega/areas-desenhadas`, a 3a; decisão 207; [spec](specs/028-areas-desenhadas.md); PR #217) está concluída: o dono desenha o contorno de cada bairro no mapa da Entrega; a **030** (`entrega/area-pelo-ponto`, a 4; decisão 209; [spec](specs/030-area-pelo-ponto.md)) também: o servidor acha o bairro pelo ponto do endereço e a loja marca a área(PR #218); a **031** (`entrega/bairros-ibge`, a 3b; decisão 210; [spec](specs/031-bairros-ibge.md)) também: a plataforma carrega os bairros do IBGE de qualquer cidade com `npm run geo:load-city`, e o dono os toca no mapa da Entrega para adicionar ou para dar contorno a um bairro. (PRs #219 e #220). A **032** (entrega por seleção; decisão 211; [spec](specs/032-entrega-por-selecao.md)) troca o mapa por seleção: o dono escolhe as cidades e os bairros atendidos, com taxa por item. A 032a (admin) está concluída (PR #221); a 032b (checkout) e a 032c (mapa só leitura) vêm depois.
- A **018** (controles do Quasar direto no admin: saem `FfButton`, `FfField` e `FfSwitchRow`; decisão 193) tem a [spec](specs/018-controles-quasar.md) aprovada, com 3 tarefas numa branch só; as 3 tarefas (`admin/botoes-quasar`, `admin/campos-quasar` e `admin/chaves-quasar`) estão concluídas: **a 018 está concluída** (PR #210).
- A **024** (Horários redesenhados; decisão 202; [spec](specs/024-horarios.md)) tem duas tarefas: a **024a** (desktop, estado vazio com modelos, copiar e status no fuso da loja) está concluída (PR #211); a 024b (celular e bottom sheet) a planejar. A `endereco/loja` (023; decisão 201; [spec](specs/023-endereco-loja.md); PR #209) está concluída: a loja tem CEP, endereço estruturado e pino no mapa. A `endereco/checkout` (025; PR #213; decisão 203; [spec](specs/025-endereco-checkout.md)) está concluída: o cliente informa o endereço em campos, o CEP preenche e sugere a área, e o pedido grava os campos; a `entrega/mapa-areas` está liberada, e a `entrega/area-pelo-ponto` continua bloqueada por ela.
- A **029** (salvar no cabeçalho e no fim da tela; decisão 208) está concluída (PR #216; [plano](specs/029-salvar-cabecalho-e-fim.md)): "Salvar" à direita do título e no fim da tela, sem barra presa no rodapé.
- A **034** (colocar no ar; decisões 214 a 217; [spec](specs/034-colocar-no-ar.md)) tem o plano aprovado (PR #222): nome EatWise, endereços, alertas e backup. Tarefas: 034a (`marca/eatwise`), 034b (`loja/pausa-polling`), 034c (= 000-T15b, deploy de stage) e 034d (= 000-T16, deploy de prod e backup). A **034a** está concluída (PR #223; [plano](specs/034a-marca-eatwise.md); decisão 218): o nome visível é EatWise, há 7 slugs reservados novos, e o runbook passa a usar uma conta AWS só e ensina as zonas do Route 53 e a troca de DNS no Registro.br. A **034b** está concluída ([plano](specs/034b-pausa-polling.md)): a loja e o acompanhamento do pedido não consultam a API com a aba escondida e consultam na hora quando ela volta. Próxima: a 034c, depois que você executar o runbook da AWS e do DNS.

**Marco 3 — No ar** · a **010** (admin da plataforma) tem o [estudo](specs/010/estudo.md) feito (decisões 146 a 151) e a [spec](specs/010-admin-plataforma.md) aprovada (decisões 152 a 157), com 7 tarefas. A `plataforma/acesso` (PR #140) e a `plataforma/restaurantes-api` (PR #142) estão concluídas. A `auth/convite` está concluída (PR #143). A `plataforma/app` está concluída (PR #150). A `plataforma/suporte` e a `plataforma/situacao` estão concluídas (PR #156). A `plataforma/aceite` está concluída (PR #160); ela também faz a revogação do operador desligar o suporte (decisão 159). **A 010 está concluída.** A **026** (lista de restaurantes paginada no servidor; decisão 204; [spec](specs/026-lista-paginada.md)) recupera a correção que ficou fora da `main` e está concluída (PR #212).

Risco à vista: a **H1** está assumida, não respondida. Se vier "depende", a decisão entre integrar e trocar de piloto é tomada antes do Marco 2 (`produto-v1.md`, H1).

## Como ler

Status de uma tarefa:

| Status | Significa |
|---|---|
| Bloqueada | Alguma dependência ainda não está na `main` |
| Liberada | Dependências na `main`; espera a autorização para começar |
| Em execução | Autorizada, numa branch, sem PR |
| Em revisão | PR aberto, ou revisão Opus em andamento |
| Concluída (PR #n) | Merge confirmado na `main` |
| Adiada | Fora da ordem atual, com a decisão que adiou |

A partir da spec 006, cada tarefa aparece pelo nome (`<modulo>/<nome>`), com uma coluna de módulo (decisão 98). Só a spec em andamento tem as tarefas listadas. Spec concluída vira uma linha; spec futura também, até ser quebrada em tarefas.

```
Marco 0 (sem código, em paralelo)
   ↓
Marco 1 — O pedido funciona            (local, visual atual)
   ↓
Marco 2 — A loja vende                 (stage)  → reunião de venda
   ↓
Marco 3 — No ar                        (prod)   → o piloto opera
```

Sem datas: cada marco termina quando o resultado dele funciona. Os números das specs novas (004 em diante) são provisórios.

## Antes do roteiro (concluído)

| Spec | O que entregou | Status |
|---|---|---|
| [000](specs/000/README.md) — Base de ponta a ponta | Monorepo, banco com RLS, auth, permissões, Unidades, outbox, admin, loja, CI e e2e | Concluída, menos a execução do runbook, a T15b e a T16 (adiadas pela decisão 62; voltam no Marco 2, item 8, e no Marco 3, item 13) |
| [001](specs/001/README.md) — Catálogo de pizza e montador | Motor de preço, montador na loja e cadastro do cardápio de pizza no admin | Concluída |

## Marco 0 — Respostas e dependências (sem código)

Corre junto com o Marco 1. Nenhuma linha de código espera por ele, exceto onde está dito.

| Item | Destrava | Status |
|---|---|---|
| Mensagem ao dono do piloto (H1 Consumer, H5 impressão, H8 nota fiscal) | H1 assumida (decisão 113); a resposta confirma ou aciona o plano do "depende" antes do Marco 2 | Pendente: ainda sem contato com o piloto |
| Levantamento da loja pública do piloto | Seção 6.1 do `produto-v1.md` | Feito (02/12/2026) |
| Telas do Claude Design | Nada: a 003c compõe as telas a partir do PDF Balcão (decisão 124); telas que chegarem viram ajuste | Dispensado (decisão 124) |
| Domínio | Nome EatWise; `eatwise.com.br` e `admineatwise.com.br` (decisões 214 e 215; [spec 034](specs/034-colocar-no-ar.md)) | Decidido |
| Identidade do piloto | Standard com a identidade dele | Decidido (decisão 81) |

**Se H1 cair** (o piloto depende do pedido cair no Consumer), o Marco 1 segue, e o plano do `produto-v1.md` (H1) é decidido antes do Marco 2.

## Marco 1 — O pedido funciona

**Concluído quando:** num ambiente local, um cliente monta uma pizza, adiciona um refrigerante, escolhe o bairro e a forma de pagamento e finaliza. O pedido aparece no painel com o alarme, é aceito, a comanda sai na impressora e o cliente vê o status mudar no link. O visual é o de hoje.

| Ordem | Spec | Entrega | Status |
|---|---|---|---|
| 1 | **003a** — Núcleo da loja (`store-core`) | Regras do montador e do carrinho fora do app; carrinho persistente; nome do produto num lugar só | **Concluída** (tarefas abaixo) |
| 2 | **004** — Catálogo geral | Categorias, produtos simples, variações, adicionais, ordem e "esgotado hoje", no admin e na loja | **Concluída** ([spec](specs/004-catalogo-geral.md)) · tarefas abaixo |
| 3 | **005** — Funcionamento da loja | Horários, pausar a loja, taxa fixa ou por bairro, retirada, pedido mínimo, tempo estimado, formas de pagamento e chave Pix | **Concluída** ([spec](specs/005-funcionamento-loja.md)) · tarefas abaixo |
| 4 | **006** — Pedido | Checkout, pedido com snapshot, painel com alarme, aceitar e recusar, status, comanda de 80 mm, acompanhamento por link. Deve virar mais de uma fatia | **Aprovada** ([spec](specs/006-pedido.md)) · tarefas abaixo |

### 003a — Núcleo da loja · tarefas em [`specs/003/README.md`](specs/003/README.md)

A 003a só muda código de lugar: nenhum teste muda de asserção, e a loja fica idêntica. Da T02 à T05, uma de cada vez (mexem nos mesmos imports da loja).

| ID | Tarefa | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|
| 003-T01 | Criação do pacote `store-core` e das regras de fronteira no dependency-cruiser | — | Sonnet | ✔ feita | **Concluída (PR #39)** |
| 003-T02 | Mudança do cardápio de teste, do fetch falso, do `format` e do `menu` para o `store-core` | T01 | Haiku | | **Concluída (`82f219c`, sem PR)** |
| 003-T03 | Mudança do montador (`usePizzaBuilder`) e do carrinho para o `store-core` | T02 | Haiku ou Sonnet | | **Concluída (`34ca10a`, sem PR)** |
| 003-T04 | Mudança do carregamento da loja (`storefront`) e do `useAddToCart`; docs e aceite da 003a | T03 | Sonnet | | **Concluída (PR #42)** |
| 003-T05 | Carrinho persistente no aparelho por 24 horas | T04 | Sonnet | ✔ feita | **Concluída (PR #43)** |
| 003-T06 | Nome do produto numa constante só, com lint contra o nome escrito à mão | — | Haiku | | **Concluída (PR #40)** |

**A 003a termina quando:** a T04 e a T05 estão na `main`, o e2e do montador passa sem mudança e o carrinho sobrevive a um recarregamento da página.

### 004 — Catálogo geral · tarefas em [`specs/004/README.md`](specs/004/README.md)

Quatro fatias: 004a (modelo, preço e API de produtos), 004b (esgotado e destaque), 004c (loja) e 004d (admin). Cada tarefa é liberada quando as dependências estão na `main` **e** o `tarefa-NN.md` dela está escrito.

| ID | Tarefa | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|
| 004-T01 | Migration: tabelas de produto, `catalog_settings`, esgotado e destaque na pizza | — | Sonnet | ✔ | **Concluída (PR #45)** |
| 004-T02 | Contratos de produto e o pacote `product-pricing` | — | Sonnet | ✔ | **Concluída (PR #46)** |
| 004-T03 | Módulo `product-catalog`: rotas públicas, seed e doc do domínio | T01, T02 | Sonnet | | **Concluída (PR #48)** |
| 004-T04 | Admin na API: categorias, produtos, variações, ordem e limites | T03 | Sonnet | ✔ | **Concluída (PR #50)** |
| 004-T05 | Admin na API: grupos, opções, ligação produto–grupo e a trava | T04 | Sonnet | | **Concluída (PR #51)** |
| 004-T06a | Esgotado e destaque na pizza: contratos, catálogos e `quotePizza` | T05 | Sonnet | ✔ | **Concluída (PR #52)** |
| 004-T06b | Módulo `catalog-availability`: esgotar, modo e permissão nova | T06a | Sonnet | ✔ | **Concluída (PR #54)** |
| 004-T07 | `store-core`: carrinho misto, produtos, esgotado no montador e destaques | T06b | Sonnet | ✔ | **Concluída (PR #55)** |
| 004-T08 | Loja: destaques, categorias, diálogo do produto, selos e o e2e E5 | T07 | Sonnet | | **Concluída (PR #56)** |
| 004-T09 | Admin: página de produtos | T05 | Sonnet | | **Concluída (PR #53)** |
| 004-T10 | Admin: disponibilidade, modo do esgotado, destaque do sabor e o aceite da 004 | T06b, T09 | Sonnet | ✔ feita | **Concluída (PR #57)** |

**A 004 termina quando:** os critérios da seção 14 da spec passam, o e2e do montador passa sem mudança e o roteiro manual (14.4) foi seguido.

### 005 — Funcionamento da loja · tarefas em [`specs/005/README.md`](specs/005/README.md)

Três fatias: 005a (modelo, horário e Pix puros, API), 005b (admin) e 005c (loja). Cada tarefa é liberada quando as dependências estão na `main` **e** o `tarefa-NN.md` dela está escrito.

| ID | Tarefa | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|
| 005-T01 | Migration: fuso do restaurante, pausa, turnos, configurações e bairros | — | Sonnet | ✔ | **Concluída (PR #59)** |
| 005-T02 | Pacote `opening-hours` | — | Sonnet | ✔ | **Concluída (PR #61)** |
| 005-T03 | Pacote `pix` | — | Sonnet | ✔ | **Concluída (PR #61)** |
| 005-T04 | API do admin: turnos, configurações, bairros, prévia do Pix; seed | T01, T02, T03 | Sonnet | ✔ | **Concluída (PR #62)** |
| 005-T05 | Estado de "aberta" (pausar e retomar), loja pública, esgotado no fuso | T04 | Sonnet | ✔ | **Concluída (PR #63)** |
| 005-T06 | Admin: Horários, Entrega, Pagamento, Pausar | T05 | Sonnet | | **Concluída (PR #64)** |
| 005-T07 | Loja: estado, condições, aviso de fechada; e2e E6; aceite da 005 | T05 | Sonnet | ✔ | **Concluída (PR #65)** |

**A 005 termina quando:** os critérios da seção 13 da spec passam e o roteiro manual (13.5) foi seguido.

### 006 — Pedido · tarefas em [`specs/006/README.md`](specs/006/README.md)

Duas fatias: 006a (pedido gravado, do carrinho à página do pedido) e 006b (operação: painel, alarme, cancelamento automático e comanda). Uma tarefa é liberada quando as dependências estão na `main` **e** o arquivo dela está escrito.

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|---|
| 1 | [`pedidos/migration`](specs/006/pedidos-migration.md) | pedidos | — | Sonnet | ✔ | **Concluída (PR #71)** |
| 2 | [`pedidos/contratos`](specs/006/pedidos-contratos.md) | pedidos | — | Sonnet | | **Concluída (PR #72)** |
| 3 | [`carrinho/entrada-no-item`](specs/006/carrinho-entrada-no-item.md) | carrinho | — | Haiku | | **Concluída (PR #73)** |
| 4a | [`pedidos/base-do-checkout`](specs/006/pedidos-base-do-checkout.md) | pedidos | 1, 2 | Sonnet | ✔ | **Concluída (PR #74)** |
| 4b | [`pedidos/api-checkout`](specs/006/pedidos-api-checkout.md) | pedidos | 4a | Sonnet | ✔ | **Concluída (PR #75)** |
| 5 | [`loja/checkout`](specs/006/loja-checkout.md) | loja | 3, 4b | Sonnet | | **Concluída (PR #76)** |
| 6 | [`pedidos/acompanhamento`](specs/006/pedidos-acompanhamento.md) | pedidos | 5 | Sonnet | | **Concluída (PR #78)** |
| 7 | [`pedidos/api-painel`](specs/006/pedidos-api-painel.md) | pedidos | 4b | Sonnet | ✔ | **Concluída (PR #77)** |
| 8a | [`admin/painel-pedidos`](specs/006/admin-painel-pedidos.md) | admin | 7 | Sonnet | | **Concluída (PR #83)** |
| 8b | [`admin/acoes-pedido`](specs/006/admin-acoes-pedido.md) | admin | 8a | Sonnet | | **Concluída** (PR da própria tarefa) |
| 8c | [`admin/alarme-pedidos`](specs/006/admin-alarme-pedidos.md) | admin | 8b | Sonnet | | Concluída (PR #87) |
| 9 | [`pedidos/cancelamento-automatico`](specs/006/pedidos-cancelamento-automatico.md) | pedidos | 8a | Sonnet | ✔ | Concluída (PR #88) |
| 10 | `pedidos/comanda` | pedidos | 8b, H5 | Sonnet | | Bloqueada |
| 11 | `pedidos/aceite` | pedidos | 6, 8c, 9, 10 | Sonnet | ✔ | Bloqueada |

**A 006 termina quando:** os critérios da seção 14 da spec passam e o roteiro manual (14.5) foi seguido.

## Marco 2 — A loja vende

**Concluído quando:** o stage está publicado, com uma loja bonita, a identidade do piloto e cupom funcionando. Na reunião, o dono faz um pedido no próprio celular e vê o pedido chegar no admin.

| Ordem | Spec | Entrega | Status |
|---|---|---|---|
| 5 | **007** — Aparência | Upload de logo, capa e fotos dos produtos (com ADR de armazenamento) e o tema por tokens no admin | **Concluída** ([spec](specs/007-aparencia.md), [9 tarefas](specs/007/README.md)): PRs #91 a #95 e #97 a #100; aceite em `aparencia/aceite` (PR #100) |
| 6 | **003b + 003c** — Visual Balcão | Fundação visual e todas as telas da loja, incluindo checkout e acompanhamento | **Concluída** ([spec 003 v2](specs/003-loja-standard.md)): PRs #103 a #107, #109, #112 a #118, #120 e #122 |
| 7 | **008** — Cupons | Cadastro no admin, uso no checkout e faixa na loja (H3; decisões 130 a 133) | **Concluída** ([spec](specs/008-cupons.md), [estudo](specs/008/estudo.md)): PRs #124 a #128 e #130 a #132 |
| 7b | **013** — Cardápio unificado | Um cardápio só para pizza, lanche, bebida e combo, com grade de tamanhos, faixa opcional, ingredientes e combo (decisões 162 a 177) | [Estudo](specs/013/estudo.md) concluído (PR #167) · [spec](specs/013-cardapio-unificado.md) aprovada (PR #168) · tarefas abaixo |
| 7c | **014** — Uma loja por tenant | A unidade nasce com o tenant; o admin perde a lista de Unidades e ganha "Trocar de empresa" (decisões 179 a 181) | **Concluída** ([spec](specs/014-uma-loja-por-tenant.md), aprovada no PR #184): PRs #187 e #188 |
| 7d | **015** — Cadastro de produto | O essencial (foto, nome, categoria e preço) primeiro, o resto recolhido, a foto ao criar e a prévia da loja (decisões 184 a 186) | **Concluída** ([spec](specs/015-cadastro-produto.md)): PR #194 |
| 8 | **Deploy de stage** | Runbook da 000-T15a e a 000-T15b, com o domínio do Marco 0 | É a 034c ([spec 034](specs/034-colocar-no-ar.md)) |

### 003b + 003c — Visual Balcão · tarefas em [`specs/003/README.md`](specs/003/README.md)

Spec v2 aprovada (PR #102). Uma tarefa é liberada quando a spec está aprovada, as dependências estão na `main` **e** o arquivo dela está escrito.

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|---|
| 1 | [`loja/linha-de-base`](specs/003/loja-linha-de-base.md) | loja | — | Sonnet | | **Concluída (PR #103)** |
| 2 | [`loja/tema`](specs/003/loja-tema.md) | loja | — | Sonnet | ✔ | **Concluída (PR #103)** |
| 3 | [`carrinho/quantidade`](specs/003/carrinho-quantidade.md) | carrinho | — | Sonnet | ✔ | **Concluída (PR #104)** |
| 4 | [`loja/fontes-icones`](specs/003/loja-fontes-icones.md) | loja | 1, 2 | Sonnet | | **Concluída (PR #105)** |
| 5 | [`loja/componentes-base`](specs/003/loja-componentes-base.md) | loja | 4 | Sonnet | | **Concluída (PR #106)** |
| 6 | [`loja/componentes-camadas`](specs/003/loja-componentes-camadas.md) | loja | 5 | Sonnet | ✔ | **Concluída (PR #107)** |
| 7 | [`loja/topo-loja`](specs/003/loja-topo-loja.md) | loja | 6 | Sonnet | | **Concluída (PR #109)** |
| 8 | [`loja/cardapio`](specs/003/loja-cardapio.md) | loja | 7 | Sonnet | | **Concluída (PR #113)** |
| 9 | [`loja/produto`](specs/003/loja-produto.md) | loja | 3, 6 | Sonnet | | **Concluída (PR #117)** |
| 10 | [`loja/montador-sabores`](specs/003/loja-montador-sabores.md) | loja | 6 | Sonnet | | **Concluída (PR #112)** |
| 11 | [`loja/montador-adicionais`](specs/003/loja-montador-adicionais.md) | loja | 10 | Sonnet | | **Concluída (PR #114)** |
| 12 | [`loja/carrinho`](specs/003/loja-carrinho.md) | loja | 3, 8, 11 | Sonnet | ✔ | **Concluída (PR #115)** |
| 13 | [`loja/checkout`](specs/003/loja-checkout.md) | loja | 6 | Sonnet | | **Concluída (PR #116)** |
| 14 | [`loja/acompanhamento`](specs/003/loja-acompanhamento.md) | loja | 6 | Haiku ou Sonnet | | **Concluída (PR #118)** |
| 15 | [`loja/aceite-balcao`](specs/003/loja-aceite-balcao.md) | loja | 7 a 14 | Sonnet | ✔ | **Concluída (PR #120)** |
| 16 | [`loja/desempenho-capa`](specs/003/loja-desempenho-capa.md) | loja | 15 | Sonnet | ✔ | **Concluída (PR #122)** |

**A 003b + 003c termina quando:** os critérios das seções 6.7 e 7.3 da spec passam.

### 008 — Cupons · tarefas em [`specs/008/README.md`](specs/008/README.md)

Spec aprovada em 07/12/2026 (PR #123). Uma tarefa é liberada quando a spec está aprovada, as dependências estão na `main` **e** o arquivo dela está escrito.

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|---|
| 1 | [`cupons/contratos`](specs/008/cupons-contratos.md) | cupons | — | Sonnet | ✔ | **Concluída (PR #124)** |
| 2 | [`cupons/migration`](specs/008/cupons-migration.md) | cupons | 1 | Sonnet | ✔ | **Concluída (PR #125)** |
| 3 | [`cupons/api-admin`](specs/008/cupons-api-admin.md) | cupons | 1, 2 | Sonnet | | **Concluída (PR #126)** |
| 4 | [`pedidos/cupom`](specs/008/pedidos-cupom.md) | pedidos | 3 | Sonnet | ✔ | **Concluída (PR #128)** |
| 5 | [`admin/cupons`](specs/008/admin-cupons.md) | admin | 3 | Sonnet | | **Concluída (PR #127)** |
| 6 | [`loja/cupom-checkout`](specs/008/loja-cupom-checkout.md) | loja | 4 | Sonnet | | **Concluída (PR #130)** |
| 7 | [`admin/desconto-pedido`](specs/008/admin-desconto-pedido.md) | admin | 4 | Haiku ou Sonnet | | **Concluída (PR #130)** |
| 8 | [`loja/faixa-cupom`](specs/008/loja-faixa-cupom.md) | loja | 6 | Sonnet | | **Concluída (PR #131)** |
| 9 | [`cupons/aceite`](specs/008/cupons-aceite.md) | cupons | 5, 7, 8 | Sonnet | ✔ | **Concluída (PR #132)** |

**A 008 termina quando:** os critérios da seção 12 da spec passam.

### 009 — Admin organizado · [spec](specs/009-admin-organizado.md)

Uma branch só, em três fases (decisão 144): tema e navegação, telas de Loja, Início e padrão nas telas. **Concluída (PR #133).** Os e2e alterados só rodaram depois do merge; dois seletores foram corrigidos em seguida.

### 009b — Admin com o visual da loja · [spec](specs/009b-admin-visual.md) · [tarefas](specs/009b/README.md)

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|---|
| 1 | [`admin/kit-entrega`](specs/009b/admin-kit-entrega.md) | admin | — | Sonnet | ✔ | Concluída (PR #136) |
| 2 | [`admin/inicio-v3`](specs/009b/admin-inicio-v3.md) | admin | 1 | Sonnet | ✔ | Concluída (PR #147) |
| 3 | [`admin/loja-v3`](specs/009b/admin-loja-v3.md) | admin | 1 | Sonnet | ✔ | Concluída (PR #148) |
| 4 | [`admin/pizzas-v3`](specs/009b/admin-pizzas-v3.md) | admin | 1 | Sonnet | ✔ | Concluída (PR #141) |
| 5 | [`admin/produtos-v3`](specs/009b/admin-produtos-v3.md) | admin | 4 | Sonnet | ✔ | Concluída (PR #145) |
| 6 | [`admin/pedidos-v3`](specs/009b/admin-pedidos-v3.md) | admin | 1 | Sonnet | ✔ | Concluída (PR #144) |
| 7 | [`admin/promocoes-v3`](specs/009b/admin-promocoes-v3.md) | admin | 4 | Sonnet | ✔ | Concluída (PR #149) |

### 009c — Layout do admin e Cardápio em tabela · [spec](specs/009c-admin-layout.md) · [tarefas](specs/009c/README.md)

Uma análise da tela do Cardápio virou regras de layout para todo o admin (decisão 158). A tarefa 3 veio da decisão 160.

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|---|
| 1 | [`admin/layout-base`](specs/009c/admin-layout-base.md) | admin | — | Sonnet | ✔ | Concluída (PR #155) |
| 2 | [`admin/cardapio-tabela`](specs/009c/admin-cardapio-tabela.md) | admin | 1 | Sonnet | ✔ | Concluída (PR #157) |
| 3 | [`admin/cardapio-submenu`](specs/009c/admin-cardapio-submenu.md) | admin | 2 | Sonnet | ✔ | Concluída (PR #162) |

### 013 — Cardápio unificado · [spec](specs/013-cardapio-unificado.md) · [tarefas](specs/013/README.md)

Tudo vira produto (decisão 162). Até as tarefas 11a e 11b, o cardápio antigo e o novo convivem; a loja lê o antigo até a tarefa 9. A `api-admin` virou três tarefas (3 a 5), e as tarefas 3 a 5 da API do admin são sequenciais; a `api-publica` corre junto com elas.

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|---|
| 1 | [`cardapio/contratos-calculo`](specs/013/cardapio-contratos-calculo.md) | cardápio | — | Sonnet | ✔ | Concluída (PR #169) |
| 2 | [`cardapio/migration`](specs/013/cardapio-migration.md) | cardápio | 1 | Sonnet | ✔ | Concluída (PR #170) |
| 3 | [`cardapio/api-admin-base`](specs/013/cardapio-api-admin-base.md) | cardápio | 2 | Sonnet | ✔ | Concluída (PR #171) |
| 4 | [`cardapio/api-admin-produtos`](specs/013/cardapio-api-admin-produtos.md) | cardápio | 3 | Sonnet | ✔ | Concluída (PR #173) |
| 5 | [`cardapio/api-admin-opcoes`](specs/013/cardapio-api-admin-opcoes.md) | cardápio | 4 | Sonnet | ✔ | Concluída (PR #174) |
| 6 | [`cardapio/api-publica`](specs/013/cardapio-api-publica.md) | cardápio, pedidos | 2 | Sonnet | ✔ | Concluída (PR #172) |
| 7a | [`admin/cardapio-configuracao`](specs/013/admin-cardapio-configuracao.md) | admin | 5 | Sonnet | ✔ | Concluída (PR #175) |
| 7b | [`admin/cardapio-adicionais`](specs/013/admin-cardapio-adicionais.md) | admin | 7a | Sonnet | ✔ | Concluída (PR #177) |
| 8 | [`admin/cardapio-produtos`](specs/013/admin-cardapio-produtos.md) | admin | 7a, 7b | Sonnet | ✔ | Concluída (PR #180) |
| 9a | [`loja/cardapio-store-core`](specs/013/loja-cardapio-store-core.md) | loja | 6 | Sonnet | ✔ | Concluída (PR #176) |
| 9b | [`loja/cardapio-telas`](specs/013/loja-cardapio-telas.md) | loja | 9a | Sonnet | ✔ | Concluída (PR #178) |
| 10 | [`cardapio/disponibilidade`](specs/013/cardapio-disponibilidade.md) | cardápio, admin | 5, 9b | Sonnet | | Concluída (PR #182) |
| 11a | [`cardapio/remover-antigos-telas`](specs/013/cardapio-remover-antigos-telas.md) | admin, loja | 8, 9b, 10 | Sonnet | ✔ | Concluída (PR #183) |
| 11b | [`cardapio/remover-antigos-api`](specs/013/cardapio-remover-antigos-api.md) | todos | 11a | Sonnet | ✔ | Concluída (PR #185) |
| 12 | [`cardapio/aceite`](specs/013/cardapio-aceite.md) | — | todas | Sonnet | ✔ | Concluída (PR #197) |

**A 013 termina quando:** os critérios da seção 11 da spec passam.

### 009d — Moldura do admin · [spec](specs/009d-admin-moldura.md) · [tarefas](specs/009d/README.md)

Análise do menu lateral e proposta com maquete (11/12/2026; decisão 188).

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|---|
| 1 | [`admin/menu-e-cabecalho`](specs/009d/admin-menu-e-cabecalho.md) | admin, e2e | — | Sonnet | ✔ | Concluída (PR #196) |
| 2 | [`admin/regras-visuais`](specs/009d/admin-regras-visuais.md) | admin | 1 | Sonnet | ✔ | Concluída (PR #199) |
| 3 | [`022-turno-pedidos`](specs/022-turno-pedidos.md) | admin | 2 | Sonnet | ✔ | Concluída (PR #208) |

### 017 — Produto novo em modal · [spec](specs/017-produto-em-modal.md) · [tarefas](specs/017/README.md)

Criar produto vira um modal sobre Produtos, com rascunho no navegador (decisão 192).

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|---|
| 1 | [`admin/produto-em-modal`](specs/017/admin-produto-em-modal.md) | admin, e2e | — | Sonnet | ✔ | Concluída (PR #202) |

### 019 — A barra de salvar sempre visível · [spec](specs/019-barra-salvar-visivel.md) · [tarefas](specs/019/README.md)

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|---|
| 1 | [`admin/barra-salvar-visivel`](specs/019/admin-barra-salvar-visivel.md) | admin | — | Sonnet | ✔ | Concluída (PR #204) |

### 021 — Endereço, mapa e áreas de entrega · [estudo](specs/021-estudo-endereco-entrega.md)

Endereço estruturado com CEP, mapa de áreas de entrega e taxa por área (decisões 197 a 200). Cada tarefa tem o seu plano, a sua branch e o seu PR (decisão 195). A decisão 201 acompanha a primeira, e a 203, a segunda.

| Ordem | Tarefa | Entrega | Depende de | Status |
|---|---|---|---|---|
| 1 | `endereco/loja` | `Address`, CEP pelo servidor, Dados da loja com endereço e pino ([spec](specs/023-endereco-loja.md)) | — | Concluída (PR #209) |
| 2 | `endereco/checkout` | Endereço no checkout e no pedido; o CEP sugere a área ([spec](specs/025-endereco-checkout.md)) | 1 | Concluída (PR #213) |
| 3a | `entrega/areas-desenhadas` | Mapa na Entrega e contorno desenhado de cada bairro ([spec](specs/028-areas-desenhadas.md)) | 1 | Concluída (PR #217) |
| 3b | `entrega/bairros-ibge` | Malha de bairros do IBGE no mapa, para clicar; carga por cidade, sem depender da cidade do piloto ([spec](specs/031-bairros-ibge.md)) | 1 | Concluída (PR #219; ajuste PR #220) |
| 4 | `entrega/area-pelo-ponto` | O ponto do endereço escolhe a área ([spec](specs/030-area-pelo-ponto.md)) | 2, 3a | Concluída (PR #218) |

### 032 — Entrega por seleção de cidades e bairros · [spec](specs/032-entrega-por-selecao.md)

O dono seleciona as cidades e os bairros atendidos, com taxa por item, sem desenhar no mapa (decisão 211). Cada tarefa tem o seu plano, a sua branch e o seu PR (decisão 195).

| Ordem | Tarefa | Entrega | Depende de | Status |
|---|---|---|---|---|
| a | `entrega/selecao-admin` | Cidade inteira ou por bairros, bairros do IBGE na hora, bairro digitado; sai o mapa da Entrega | — | Em execução |
| b | `entrega/selecao-checkout` | Checkout com cidade e depois bairro, só o que está ativo | a | Bloqueada |
| c | `entrega/mapa-leitura` | Mapa só leitura com o que foi escolhido | a | Bloqueada |

### 024 — Horários de atendimento · [spec](specs/024-horarios.md)

Tela nova de Horários a partir do handoff do canvas (decisão 202). Cada tarefa tem o seu plano, a sua branch e o seu PR (decisão 195).

| Ordem | Tarefa | Entrega | Depende de | Status |
|---|---|---|---|---|
| a | `024a-horarios-desktop` | Semana em largura inteira, linha do tempo, toggle que guarda os turnos, erro inline, copiar, modelos, estado vazio, Pausar; status no fuso da loja | — | Concluída (PR #211) |
| b | `024b-horarios-celular` | Faixa da semana, lista, bottom sheet do dia, barra de salvar numa linha | a | Liberada |

### 020 — O esgotado só volta quando alguém reativa · [spec](specs/020-esgotado-manual.md)

Uma tarefa, um commit e um PR (decisão 195). Status: **Concluída (PR #206)**.

### 018 — Controles do Quasar direto no admin · [spec](specs/018-controles-quasar.md) · [tarefas](specs/018/README.md)

Botão, campo e chave passam a ser os do Quasar, sem capa (decisão 193).

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|---|
| 1 | [`admin/botoes-quasar`](specs/018/admin-botoes-quasar.md) | admin | — | Sonnet | ✔ | Concluída (PR #210) |
| 2 | [`admin/campos-quasar`](specs/018/admin-campos-quasar.md) | admin, e2e | 1 | Sonnet | ✔ | Concluída (PR #210) |
| 3 | [`admin/chaves-quasar`](specs/018/admin-chaves-quasar.md) | admin | 2 | Sonnet | | Concluída (PR #210) |

### 014 — Uma loja por tenant · [spec](specs/014-uma-loja-por-tenant.md) · [tarefas](specs/014/README.md)

Spec aprovada no PR #184.

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|---|
| 1 | [`plataforma/unidade-no-cadastro`](specs/014/plataforma-unidade-no-cadastro.md) | plataforma, unidades, db | — | Sonnet | ✔ | Concluída (PR #187) |
| 2 | [`admin/uma-loja`](specs/014/admin-uma-loja.md) | admin, contratos, e2e | 1, `cardapio/remover-antigos-telas` | Sonnet | | Concluída (PR #188) |

**A 014 está concluída** (PRs #187 e #188). O ajuste da loja com uma unidade ("Nossa loja", sem repetir o nome) está concluído (PR #189).

**Reunião de venda** no fim do Marco 2.

## Marco 3 — No ar

**Concluído quando:** o piloto opera de verdade, em prod, sem voltar ao MenuDino.

| Ordem | Spec | Entrega | Status |
|---|---|---|---|
| 9 | **010** — Admin da plataforma | Cadastrar restaurantes, primeiro usuário, plano, modelo da loja, ativar e suspender, situação de cada cliente | **Concluída** (PRs #140 a #160; decisões 146 a 157 e 159). [Spec](specs/010-admin-plataforma.md), [tarefas](specs/010/README.md), [roteiro de implantação](guides/implantacao.md) |
| 10 | **011** — Clientes e relatórios | Clientes com histórico; histórico de pedidos com filtro, vendas por dia, ticket médio, mais vendidos; repetir pedido na loja (H6) | Não especificada |
| 11 | **012** — Fidelidade (cashback) | Regra no admin, saldo por telefone, uso do saldo com código por SMS (H10) | Não especificada |
| 12 | **002** — Hardening de sessão e isolamento | 4 tarefas independentes ([README](specs/002/README.md)) | Especificada, com tarefas · não iniciada |
| 13 | **Prontidão para prod** | Deploy de prod (000-T16), preview do link com a marca, termos e privacidade (LGPD), backup, monitoramento e alerta de erro, equipe (dono e atendente) | Deploy de prod, backup e alerta na 034d ([spec 034](specs/034-colocar-no-ar.md)); o resto não especificado |
| 14 | **Implantação do piloto** | Cadastro do cardápio real, treino do atendente, uma noite acompanhada de perto | — |

### 010 — Admin da plataforma · [spec](specs/010-admin-plataforma.md) · [tarefas](specs/010/README.md)

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus | Status |
|---|---|---|---|---|---|---|
| 1 | [`plataforma/acesso`](specs/010/plataforma-acesso.md) | plataforma | — | Sonnet | ✔ | **Concluída (PR #140)** |
| 2 | [`plataforma/restaurantes-api`](specs/010/plataforma-restaurantes-api.md) | plataforma | 1 | Sonnet | ✔ | **Concluída (PR #142)** |
| 3 | [`auth/convite`](specs/010/auth-convite.md) | auth, admin | 2 | Sonnet | ✔ | **Concluída (PR #143)** |
| 4 | [`plataforma/app`](specs/010/plataforma-app.md) | plataforma | 2, 3 | Sonnet | | **Concluída (PR #150)** |
| 5 | [`plataforma/suporte`](specs/010/plataforma-suporte.md) | plataforma, admin | 4 | Sonnet | ✔ | **Concluída (PR #156)** |
| 6 | [`plataforma/situacao`](specs/010/plataforma-situacao.md) | plataforma, pedidos | 4 | Sonnet | | **Concluída (PR #156)** |
| 7 | [`plataforma/aceite`](specs/010/plataforma-aceite.md) | plataforma | todas | Sonnet | ✔ | **Concluída (PR #160)** |

**A 010 termina quando:** os critérios da seção 11 da spec passam.

## Regras

- **Uma spec por vez no caminho crítico.** O que não depende de nada (a 003b com as telas na mão, o deploy de stage) pode correr em paralelo.
- **Status só muda com fato:** "Concluída" depois de conferir o merge no remoto, nunca antes.
- **A próxima tarefa é a primeira Liberada na ordem acima**, e só começa com autorização ([`DEVELOPMENT_WORKFLOW.md`](DEVELOPMENT_WORKFLOW.md), etapa 1).
