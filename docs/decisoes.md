# FoodFlow — Registro de decisões

Uma linha por decisão. Ao virar ADR no repositório, troque "—" pelo link da ADR.
Status: **Travada** = decidida · **Proposta** = recomendada, falta confirmar.

## Produto e escopo

| # | Decisão | Status | ADR |
|---|---|---|---|
| 1 | SaaS multi-tenant, multiunidade (tenant = empresa, unidade = operação física; todo pedido pertence a uma unidade) | Travada | — |
| 2 | MVP = loja + gestão de pedidos + KDS (caminho em fases na decisão 75). Revista pela 79: a v1 não tem KDS | Travada | — |
| 3 | PDV no futuro; o pedido já nasce com `channel` | Travada | — |
| 4 | Fiscal depois do PDV, via provedor de API; o snapshot do pedido já guarda os dados | Travada | — |
| 5 | Diferencial: motor de catálogo e montador de pizza, loja com a marca do restaurante, 100% web | Travada | — |

## Arquitetura

| # | Decisão | Status | ADR |
|---|---|---|---|
| 6 | Multi-tenancy compartilhado: tabelas compartilhadas com `tenant_id` | Travada | — |
| 7 | Frontends separados (admin, loja, KDS) consumindo uma única API | Travada | — |
| 8 | PostgreSQL como banco principal | Travada | — |
| 9 | Backend: modular monolith em Node.js + TypeScript, API REST | Travada | — |
| 10 | Monorepo; apps dependem só de `packages/`, nunca uns dos outros | Travada | — |
| 11 | Isolamento em 4 camadas: contexto de tenant, autorização, repositórios com escopo obrigatório, RLS no Postgres (`SET LOCAL` por transação) | Travada | — |
| 12 | FKs compostas `(tenant_id, id)` para impedir associação entre tenants | Travada | — |
| 13 | Dinheiro em centavos (inteiro); datas em `timestamptz` UTC; IDs UUID | Travada | — |
| 14 | Pedido com snapshot de produtos e preços; status comercial, de pagamento e de produção separados | Travada | — |
| 15 | Outbox transacional para eventos (sem SQS no início) | Proposta | — |
| 16 | Loja em domínio registrável separado do admin (ex.: `foodflow.menu`); cookies do admin host-only com prefixo `__Host-` | Mudada pela 215 | — |
| 17 | Identidade: `accounts` global; `tenant_memberships` (papel + status); `membership_units`; `customers` por tenant (login por telefone + OTP, sem conta global); acesso de suporte por impersonação auditada. Revista pela 149: o suporte entra por vínculo de suporte, sem impersonação | Proposta | — |
| 18 | Papéis fixos no código (owner, gerente, atendente, cozinha, entregador); papéis customizáveis depois | Proposta | — |
| 19 | Infra: Lambda + Postgres gerenciado com pooler, em vez de ECS Fargate + ALB | Proposta | — |
| 20 | KDS por polling (~2s) com cursor `updated_since`; WebSocket fica como otimização futura | Proposta | — |
| 21 | npm workspaces (sem pnpm/Turborepo) | Proposta | — |
| 22 | Loja em Quasar (modo SSR se necessário para preview de link), sem Nuxt | Proposta | — |
| 23 | Ambientes local, stage e prod com a mesma infraestrutura como código; o mesmo artefato é promovido de stage para prod | Travada | — |

> 29–41: números não registrados neste arquivo. Se existirem no Project do Claude web, trazer para cá; senão, ficam vagos.

## Spec 000 — base de ponta a ponta (v3.6)

Detalhe e justificativa em [`specs/000-base-ponta-a-ponta.md`](specs/000-base-ponta-a-ponta.md), seção "Leia só isto".

| # | Decisão | Status | ADR |
|---|---|---|---|
| 42 | Módulo de referência = Unidades | Travada | — |
| 43 | API em Hono: um Lambda para a API, outro para o worker; o mesmo `app` roda local em Node | Proposta | — |
| 44 | Kysely + kysely-codegen; migrations em SQL puro com dbmate; lint com squawk | Travada | — |
| 45 | Auth da equipe: e-mail + senha (scrypt), sessão opaca no Postgres, cookie `__Host-`; tenant ativo na sessão | Travada | — |
| 46 | Mesma origem: cada front publica a API em `/api/*` pelo próprio CloudFront; a loja acha o tenant pelo host | Proposta | — |
| 47 | Fronts em Quasar + Vue 3 Composition API (`<script setup>`) + TS + Pinia | Travada | — |
| 48 | IaC com Serverless Framework 4 + Compose; artefato gerado uma vez e promovido | Proposta | — |
| 49 | CI e deploy em GitHub Actions | Proposta | — |
| 50 | Vitest contra Postgres real; guardrails genéricos pelo catálogo do Postgres; um smoke E2E com Playwright | Travada | — |
| 51 | Tenant e dono criados por CLI (`tenant:create`); sem cadastro self-service no MVP. Revista pela 151: o tenant nasce pela plataforma | Travada | — |
| 52 | Postgres no Neon, um projeto por ambiente; API pelo pooler, migrations pela conexão direta, do CI | Proposta | — |
| 53 | Região `sa-east-1` (certificados do CloudFront em `us-east-1`) | Proposta | — |
| 54 | Domínios só depois de fechar o nome (INPI + Registro.br); DNS no Route 53 | Fechada pela 214 | — |
| 55 | AWS Organizations com 3 contas; IAM Identity Center; GitHub Actions por OIDC; alarme de orçamento | Mudada pela 218 | — |
| 56 | Worker do outbox disparado pela API após commit com eventos, mais varredura agendada | Proposta | — |
| 57 | Artefatos de build num bucket S3 da conta de prod, indexados pelo SHA | Proposta | — |

## Spec 001 — catálogo e montador (v3)

Detalhe em [`specs/001-catalogo-montador.md`](specs/001-catalogo-montador.md), seção 2.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 58 | Cálculo do preço da pizza como função pura em `packages/pizza-pricing`, usada pela API e pela loja | Travada | — |
| 59 | `422` para regra de negócio violada, com códigos `snake_case` em `errors.ts`; referência inválida no body é `422 <coisa>_not_found` | Travada | — |
| 60 | `POST .../pizza/quote` público sem `originGuard` (sem sessão, sem gravação); a regra para `POST` público que grava fica para pedidos | Travada | — |
| 61 | Catálogo do tenant, não da unidade; itens só são desativados, nunca apagados | Travada | — |
| 63 | Cor opcional por sabor (`pizza_flavors.color`, `#rrggbb`), usada na lista e no desenho da loja; sem cor, paleta de reserva do `tokens.css` (spec 001 v3, 30/11/2026). Substituída pela 182 | Travada | — |

## Spec 002 — hardening de sessão e isolamento (v1)

Detalhe em [`specs/002-hardening-sessao-isolamento.md`](specs/002-hardening-sessao-isolamento.md), seção 2. Nada desta spec entra antes da demonstração do montador.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 65 | `POST /api/auth/tenant` troca o token: sessão nova com o tenant escolhido, a antiga revogada, a mesma validade absoluta (01/12/2026) | Aceita | — |
| 66 | Tema por loja só com tokens validados (cores `#rrggbb`, fonte de lista fechada, textos escapados); o tenant nunca envia CSS, JS ou HTML (01/12/2026) | Aceita | ADR-001 (T04 da 002) |

## Produto vendável (02/12/2026)

O roteiro destas decisões foi substituído pelo das decisões 79 e 80 ([`ROADMAP.md`](ROADMAP.md)). Substitui as propostas 67–70 do rascunho v0 da spec 003 (templates e slots), que não chegaram à `main`.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 67 | A loja tem dois modelos: **Standard**, o front nosso, com o tema do restaurante só por tokens (decisão 66); e **Custom**, um app sob medida para um cliente, no monorepo, consumindo a mesma API. O Custom é serviço cobrado à parte e só começa com contrato assinado; até lá, aparece só como protótipo. Substitui a ideia de templates com slots (02/12/2026) | Travada | — |
| 68 | O visual do Standard segue a direção **Balcão** do Claude Design (tokens, componentes e estados); as telas ainda serão desenhadas (02/12/2026) | Travada | — |
| 69 | Cada front da loja tem um orçamento de desempenho verificado no CI, em perfil de celular (02/12/2026) | Proposta | — |
| 70 | Sem editor de site para o restaurante: o que passa dos tokens é Custom (02/12/2026) | Proposta | — |
| 71 | O catálogo do MVP vai além de pizza: bebidas, lanches e outros produtos, com variações e adicionais (02/12/2026) | Travada | — |
| 72 | O checkout do MVP pede nome e telefone, sem verificação; o login do cliente por OTP (decisão 17) vem depois (02/12/2026) | Travada | — |
| 73 | Pagamento no MVP sem gateway: na entrega (dinheiro com troco, cartão na maquininha) e Pix pela chave do restaurante, com confirmação manual; Pix automático depois (02/12/2026) | Proposta | — |
| 74 | Entrega com taxa fixa ou por bairro, à escolha do restaurante, e retirada no balcão; entrega por raio em km depois (02/12/2026) | Travada | — |

## Spec 003 — Loja Standard, direção Balcão (v1)

Detalhe em [`specs/003-loja-standard.md`](specs/003-loja-standard.md), seção 2.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 76 | `packages/store-core` guarda o comportamento da loja sem visual (montador, reconciliação do "Adicionar", carrinho, carregamento pelo host); um front da loja não reimplementa o que está nele (02/12/2026) | Proposta | — |
| 77 | O tema do restaurante são 4 tokens de listas fechadas (cor primária, fundo, fonte, raio); o resto é derivado por função pura, testada para AA em toda combinação (02/12/2026) | Proposta | — |
| 78 | Fontes auto-hospedadas em woff2 variável, subconjunto latino; sem Google Fonts e sem fonte de ícones (ícones em SVG) (02/12/2026) | Proposta | — |

Da v2 da spec (seção 3.2), em 05/12/2026. A 124 foi escolhida pelo usuário; as outras seguem com o PR de docs da v2.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 124 | A 003c segue sem as telas do Claude Design: cada tela é composta a partir do PDF Balcão pelas regras da seção 7.1 da spec, e telas que chegarem depois viram tarefas de ajuste (05/12/2026) | Aceita | — |
| 125 | O token "fonte" do tema vale para os títulos (Display, Letreiro, H2); corpo, preços e rótulos são sempre DM Sans (05/12/2026) | Proposta | — |
| 126 | Orçamento de desempenho em duas partes: tamanho (JS e fontes) por script no CI a cada PR; Lighthouse, LCP e CLS por script local na aceite da 003c, e no CI junto com o deploy de stage. Detalha a 69 (05/12/2026) | Proposta | — |
| 127 | A loja usa componentes próprios em `apps/loja/src/ui/`; do Quasar, só o `QDialog` (por baixo da camada) e o `QIcon` com SVG (05/12/2026) | Proposta | — |
| 128 | A faixa rolável do cardápio se chama "Destaques", não "Mais pedidos" (spec 003, 7.2): os itens são os que o dono marca, e o sistema não mede os mais pedidos (07/12/2026) | Aceita | — |
| 129 | No montador, a coluna da sacola só entra a partir de 1280 px; de 1024 a 1279 px o montador fica com duas colunas (resumo e passos), sem sacola. A loja mantém a coluna a partir de 1024 px. Com três colunas em 1024 px, o meio do montador ficava com cerca de 208 px (`loja/carrinho`). Ajusta a spec 003, 7.1 (07/12/2026) | Aceita | — |

## Spec 004 — Catálogo geral (v1)

Detalhe em [`specs/004-catalogo-geral.md`](specs/004-catalogo-geral.md), seção 2. Aprovadas com a spec, em 02/12/2026.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 85 | Produtos simples em tabelas próprias, separadas do catálogo de pizza; na loja, as seções de pizza vêm primeiro e as categorias depois, na ordem do admin (02/12/2026) | Travada | — |
| 86 | Produto com 1 a 10 variações, cada uma com preço; adicionais em grupos compartilhados entre produtos, com um preço só por opção (02/12/2026) | Travada | — |
| 87 | Preço do produto como função pura em `packages/product-pricing`, usada pela API e pela loja (molde da 58) (02/12/2026) | Travada | — |
| 88 | Esgotado separado do `active`, em produto, variação, opção, sabor e opção de pizza; modo do restaurante `next_day` (volta às 05:00 de `America/Sao_Paulo`) ou `manual`; a 005 troca o fuso fixo pelo da loja (02/12/2026) | Travada | — |
| 89 | Permissão `catalog.toggle_availability` para owner, manager, attendant e kitchen; marcar esgotado não sobe o `version` (02/12/2026) | Travada | — |
| 90 | Destaque manual em produto e sabor; "mais pedidos" automático depois da spec 006 (02/12/2026) | Travada | — |
| 91 | Carrinho com itens `pizza` e `product` na mesma chave `ff.cart.v1`; item salvo sem `kind` é pizza (02/12/2026) | Travada | — |

## Spec 005 — Funcionamento da loja (v1)

Detalhe em [`specs/005-funcionamento-loja.md`](specs/005-funcionamento-loja.md), seção 2. Aprovadas com a spec, em 03/12/2026.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 92 | Funcionamento por unidade: horário, pausa, entrega, bairros, retirada, pedido mínimo, tempo estimado e pagamento; a escolha de unidade pelo cliente é da 006 (03/12/2026) | Travada | — |
| 93 | Aberta = dentro do horário e sem pausa; abrir/fechar do admin vira pausar/retomar, e a pausa vale até retomar ou até o fim do turno; `units.is_open` deixa de ser lida (03/12/2026) | Travada | — |
| 94 | Fuso do restaurante (`tenants.time_zone`, lista fechada de fusos brasileiros, padrão São Paulo), usado no horário e no esgotado; ajusta a 88 (03/12/2026) | Travada | — |
| 95 | Bairros em lista fechada por unidade, com taxa; fora da lista não entrega; CEP e raio depois (03/12/2026) | Travada | — |
| 96 | Pedido mínimo único por unidade, sobre o subtotal sem a taxa, para entrega e retirada (03/12/2026) | Travada | — |
| 97 | "Copia e cola" do Pix (BR Code estático com valor) como função pura em `packages/pix`; a chave não sai no catálogo público (03/12/2026) | Travada | — |

## Spec 006 — Pedido (estudo)

Detalhe em [`specs/006/estudo.md`](specs/006/estudo.md), seção 6. Decididas pelo usuário no estudo, em 03/12/2026.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 99 | Pedido com um `status` do fluxo (`pending`, `accepted`, `preparing`, `ready`, `out_for_delivery`, `completed`, `rejected`, `cancelled`) e um `payment_status` separado (`pending`, `paid`); o status de produção volta com o KDS. Ajusta a 14 (03/12/2026) | Travada | — |
| 100 | Cancelamento automático do pedido não atendido é configuração da unidade: desligado ou um prazo em minutos (03/12/2026) | Travada | — |
| 101 | O restaurante pode cancelar um pedido já aceito, com motivo obrigatório (03/12/2026) | Travada | — |

Propostas pela spec 006 ([`specs/006-pedido.md`](specs/006-pedido.md), seção 3.2), em 03/12/2026, e aprovadas com ela (merge do PR #68).

| # | Decisão | Status | ADR |
|---|---|---|---|
| 102 | O item do carrinho guarda a entrada junto com a cotação, na chave `ff.cart.v2`; o `ff.cart.v1` é apagado sem migrar. Ajusta a 91 (03/12/2026) | Travada | — |
| 103 | A loja envia o total que mostrou; total diferente no servidor é `422 order_total_changed`, sem gravar (03/12/2026) | Travada | — |
| 104 | `POST` público que grava: `Origin` igual ao endereço da loja, limite por IP e por telefone, chave de idempotência. Fecha a pendência da 60 (03/12/2026) | Travada | [ADR-002](decisions/ADR-002-post-publico-que-grava.md) |
| 105 | Loja aberta conferida na transação do pedido, depois do advisory lock da unidade e do `for update` nela; cumpre a 002 (5.1) (03/12/2026) | Travada | — |
| 106 | Número do pedido sequencial por unidade, por contador travado na transação (03/12/2026) | Travada | — |
| 107 | Acompanhamento por token aleatório, só o hash no banco; a página não mostra telefone, endereço nem sobrenome (03/12/2026) | Travada | — |
| 108 | Painel por consulta a cada 4 s, com cursor e sobreposição de 30 s. Ajusta a 20 (03/12/2026) | Travada | — |
| 109 | Sem tabela de clientes na 006: nome e telefone normalizado no pedido; a 010 cria os clientes (03/12/2026) | Travada | — |
| 110 | O pedido vai para a unidade que a loja mostra; com mais de uma aberta, o checkout mostra um seletor (03/12/2026) | Travada | — |
| 111 | Comanda pelo navegador, CSS de 80 mm e `window.print()`; impressão sem diálogo pela configuração do Chrome (03/12/2026) | Travada | — |
| 112 | Cancelamento automático por evento do outbox agendado para `auto_cancel_at`, com handler idempotente (03/12/2026) | Travada | — |

## Spec 007 — Aparência

Da [spec 007](specs/007-aparencia.md), seção 3.2. Aprovadas pelo usuário em 04/12/2026; na 117, ele escolheu a URL assinada no lugar do envio pela API.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 117 | Imagem enviada por URL assinada para uma chave temporária; a API confirma, confere os bytes e as medidas, copia para a chave final e apaga a temporária (04/12/2026) | Aceita | ADR-003 |
| 118 | O navegador do admin corta, redimensiona e recodifica a imagem (WebP, ou JPEG onde não houver WebP) nas medidas fixas; o servidor não processa imagem (04/12/2026) | Aceita | — |
| 119 | Armazenamento atrás da interface `ImageStorage`: disco local em dev e e2e (com a URL assinada emulada por rota só de dev), S3 em stage e prod; chave `t/<tenantId>/<tipo>/<uuid>.<ext>` gerada pelo servidor (04/12/2026) | Aceita | ADR-003 |
| 120 | Imagens em `/img/<chave>` na mesma origem: em dev pela API, na AWS pelo CloudFront direto do S3; chave nova a cada envio e cache `immutable` (04/12/2026) | Aceita | — |
| 121 | Trocar ou remover imagem apaga o objeto antigo pelo outbox (`image.discarded`, handler idempotente) (04/12/2026) | Aceita | — |
| 122 | Aparência e fotos pedem `catalog.manage` (dono e gerente); sem permissão nova (04/12/2026) | Aceita | — |
| 123 | As listas de tokens do tema (id, nome e cor) nascem na 007, em `packages/contracts`, com o teste de contraste AA; a `deriveTheme` da 003b parte delas (04/12/2026) | Aceita | — |

## Spec 008 — Cupons

As 130 a 133 saíram do estudo ([`specs/008/estudo.md`](specs/008/estudo.md), seção 6). As 134 a 142 vêm da [spec 008](specs/008-cupons.md), seção 3.2, aprovadas pelo usuário em 07/12/2026.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 130 | Cupom de entrega grátis fica fora da 008: os tipos são percentual e valor fixo. Entra depois, se o piloto pedir (07/12/2026) | Aceita | — |
| 131 | A 008 é só cupom. Promoção de produto (preço riscado, selo "−15%") vira item futuro (07/12/2026) | Aceita | — |
| 132 | "Só no primeiro pedido" e "limite por telefone" usam o telefone sem confirmação na v1. O risco de quem troca de número fica aceito, com o throttle; o OTP da 011 pode ser ligado ao cupom depois (07/12/2026) | Aceita | — |
| 133 | A faixa de divulgação do cupom na loja entra na 008, com o ajuste do token de cor para o AA (pendência da 003, seção 11) (07/12/2026) | Aceita | — |
| 134 | Cupom do tenant, válido em todas as unidades (07/12/2026) | Aceita | — |
| 135 | Desconto só no subtotal dos itens. Percentual de 1 a 99%, arredondado para baixo em centavos; valor fixo exige pedido mínimo maior que o desconto. Os mínimos do cupom e da loja comparam com o subtotal antes do desconto. O total nunca chega a zero (07/12/2026) | Aceita | — |
| 136 | Uso do cupom = pedido com ele que não foi recusado nem cancelado. A contagem sai do `orders`, na hora, com a linha do cupom travada (`for update`); sem contador (07/12/2026) | Aceita | — |
| 137 | O pedido guarda `coupon_id`, `coupon_code` e `discount_cents` (retrato, decisão 14) (07/12/2026) | Aceita | — |
| 138 | O cupom é aplicado no checkout, não no carrinho, com uma prévia pública e a conferência final no envio: as regras de telefone precisam do telefone. Corrige o `produto-v1.md` (07/12/2026) | Aceita | — |
| 139 | A regra pura do desconto (`couponDiscount`) fica em `packages/contracts`, usada pela API e pela loja (07/12/2026) | Aceita | — |
| 140 | Permissão nova `coupons.manage` (dono e gerente), que também dá a leitura. Diferente da 122: cupom mexe com dinheiro (07/12/2026) | Aceita | — |
| 141 | Cupom não é apagado, só arquivado; o código é único entre os não arquivados (07/12/2026) | Aceita | — |
| 142 | Um cupom divulgado por vez: divulgar outro tira o anterior na mesma transação. A faixa só aparece se o cupom valer agora (07/12/2026) | Aceita | — |
| 143 | A coluna `date` do Postgres volta como string `YYYY-MM-DD`: o `kysely-codegen` roda com `--date-parser string`, e a API registra o parser do `pg` para o tipo `date`. Sem isso, a data vira `Date` à meia-noite e pode escorregar um dia (07/12/2026, `cupons/api-admin`) | Aceita | — |

## Spec 009 — Admin organizado

| # | Decisão | Status | ADR |
|---|---|---|---|
| 144 | O admin do restaurante é reorganizado por tarefa: menu Início · Pedidos · Cardápio · Promoções · Loja, Início com roteiro de implantação e depois a operação, horários, entrega, pagamento e dados movidos de Unidades para Loja, e visual próprio (DM Sans, azul `#2742C9`). Vira a spec 009, no fim do Marco 2; o admin da plataforma, os clientes e relatórios e a fidelidade andam um número (010, 011 e 012). Sem mudança na API: o roteiro sai das chamadas que já existem. Por escolha do usuário, vai numa branch só, sem as tarefas separadas da decisão 98 (09/12/2026) | Aceita | — |
| 145 | O admin segue a Aparência da loja: a cor principal e a fonte dos títulos vêm do tema; fundo, texto, bordas e estados ficam neutros. Os tons derivam da cor principal por mistura (fundo 96% de branco, suave 92%, suave forte 86%, mouse 20% de preto, pressionada 40%). Estilo v3: cartões brancos de raio 22 px, botões em pílula, um Salvar por tela numa barra fixa. Sem aparência, vale o `DEFAULT_THEME`. Muda o visual da 144 (azul `#2742C9` e tema neutro). Vira a spec 009b, uma tarefa por tela, começando pelo kit e a Entrega (09/12/2026) | Aceita | — |

## Spec 010 — Admin da plataforma

Tomadas no [estudo](specs/010/estudo.md) (09/12/2026).

| # | Decisão | Status | ADR |
|---|---|---|---|
| 146 | A plataforma é um app separado (`apps/platform`), com sessão própria (`platform`) e rotas `/api/platform/*`; não é área dentro do admin do restaurante (09/12/2026) | Aceita | — |
| 147 | O endereço da plataforma fica fora do domínio das lojas (`STORE_BASE_DOMAIN`): um subdomínio ali disputaria espaço com os slugs dos tenants. O endereço exato sai com o nome e o domínio do produto (09/12/2026) | Aceita | — |
| 148 | O dono recebe o acesso por link de uso único (72 h) e define a própria senha; o mesmo link serve para o suporte redefinir a senha. Ninguém além do dono conhece a senha (09/12/2026) | Aceita | — |
| 149 | Na implantação, o operador entra no admin do restaurante por um vínculo de suporte (membership visível e removível), sem impersonação na v1. Revê a parte de suporte da decisão 17 (09/12/2026) | Aceita | — |
| 150 | A situação de cada cliente usa só sinais que já existem: último pedido, pedidos no mês, cancelados por falta de aceite e falhas do outbox. Rastreamento de erros fica na prontidão para prod (09/12/2026) | Aceita | — |
| 151 | O restaurante nasce pela plataforma. O `tenant:create` continua para o ambiente local e para emergência, chamando o mesmo serviço. Revê a decisão 51 (09/12/2026) | Aceita | — |

Aprovadas com a [spec 010](specs/010-admin-plataforma.md) (09/12/2026).

| # | Decisão | Status | ADR |
|---|---|---|---|
| 152 | Papel novo `support`, com as permissões do dono e escopo de todas as unidades; só a plataforma cria e desliga esse vínculo (09/12/2026) | Aceita | — |
| 153 | `accounts.password_hash` aceita nulo: a conta do dono nasce sem senha e não entra até usar o link; o login responde `invalid_credentials` (09/12/2026) | Aceita | — |
| 154 | Os cancelados por falta de aceite são contados pela coluna `orders.auto_cancelled`, gravada pelo cancelamento automático; o texto do motivo vira só exibição (09/12/2026) | Aceita | — |
| 155 | Variável de ambiente `ADMIN_URL`: a origem do admin usada no link de convite (09/12/2026) | Aceita | — |
| 156 | `apps/platform` em Quasar puro, sem o kit do admin e sem o tema da loja (09/12/2026) | Aceita | — |
| 157 | O operador entra no admin com a própria senha, numa sessão `admin` comum; a plataforma só cria o vínculo de suporte. A sessão `platform` nunca vira sessão de tenant (09/12/2026) | Aceita | — |
| 158 | Regras de layout do admin, depois de uma análise da tela do Cardápio: conteúdo alinhado à esquerda, com padding de 32 px (16 px no celular) e largura máxima de 1280 px; título, abas e cartões começam na mesma coluna. A ação principal fica no cabeçalho da tela ou do cartão, nunca sozinha numa linha. Cada nível de navegação tem um estilo: menu lateral com fundo no item ativo, abas da tela com sublinhado, sub-abas em controle segmentado, filtros em pílula. Os filhos de um grupo do menu começam alinhados com o texto do pai. Registros com os mesmos atributos (tamanhos, sabores) ficam numa tabela de linhas de ~48 px, com os números alinhados à direita, o status num toggle sem rótulo e a coluna com o nome; no celular, a tabela vira cartões. Contador em toda aba que é lista. Arrastar para ordenar, menu ⋯ com Duplicar e Excluir e as abas do Cardápio no menu lateral ficam fora: são função nova ou mexem na 144. Completa a 145 (o visual v3 continua). Vira a spec 009c, com duas tarefas (10/12/2026) | Aceita | — |
| 159 | Revogar o operador da plataforma desliga também os vínculos de suporte ativos dele, em todos os restaurantes, com `support.leave` na auditoria. Completa a 152 e a regra A3 da spec 010 (10/12/2026) | Aceita | — |
| 160 | Pizzas, Produtos e Disponibilidade hoje viram filhos de Cardápio no menu lateral, como os de Loja. A moldura com o título "Cardápio" e as abas sublinhadas sai; cada tela tem o próprio cabeçalho com `eyebrow="Cardápio"`. Motivos: tira um nível de navegação do conteúdo (Sabores tinha quatro), deixa a Disponibilidade hoje, que o balcão usa todo dia, a um clique, e libera ~110 px no alto da tela no celular. As rotas não mudam; `/cardapio` continua levando a Pizzas. Muda o menu da 144 e a parte das abas da tela na 158 (o sublinhado fica para as abas do painel de pedidos). Vira a tarefa 3 da spec 009c (10/12/2026) | Aceita | — |
| 161 | A coluna do admin ocupa toda a largura que sobra do menu, alinhada à esquerda, sem o limite de 1280 px. Numa tela larga o limite deixava um vazio grande à direita. Os formulários (`narrow`) continuam em 800 px. O `PageShell` perde o `full`, que ficou igual ao padrão. Muda a largura máxima da 158 (10/12/2026) | Aceita | — |
| 162 | Tudo é produto: pizza, hambúrguer, bebida e combo usam um catálogo só, e "sabor" deixa de ser uma entidade. Substitui a 85 e muda as specs 001 e 004 onde conflitam. Estudo em [`specs/013/estudo.md`](specs/013/estudo.md) (10/12/2026) | Aceita | — |
| 163 | O combo é um produto cujas escolhas oferecem outros produtos (10/12/2026) | Aceita | — |
| 164 | Ingredientes são um cadastro do tenant, só selecionados no produto. Esgotar por ingrediente e "sem cebola" ficam fora da 013 (10/12/2026) | Aceita | — |
| 165 | Categorias cadastradas pelo dono; a pizzaria começa com "Salgadas" e "Doces" pré-cadastradas, que ela pode apagar (10/12/2026). Revista pela 178: desativar, não apagar | Aceita | — |
| 166 | Todo produto tem preço próprio ou entra numa faixa; a faixa é opcional (10/12/2026) | Aceita | — |
| 167 | Produtos aparecem com os destaques primeiro e depois em ordem alfabética, sem ordem manual (10/12/2026) | Aceita | — |
| 168 | Sem venda por peso: a porção de peso fixo ("batata 300 g") é uma variação com rótulo e preço (10/12/2026) | Aceita | — |
| 169 | Grade de tamanhos acima da categoria: a categoria aponta para uma grade ou nenhuma, e produtos de categorias com a mesma grade dividem a mesma pizza. A grade guarda o nome da parte ("sabor") e as regras da divisão (10/12/2026) | Aceita | — |
| 170 | O cardápio novo se chama `menu` no código (módulo, tabelas `menu_*`, pacote `menu-pricing`, `contracts/src/menu.ts`), para conviver com o antigo sem colisão (10/12/2026) | Aceita | — |
| 171 | Ordem manual em categorias, tamanhos, faixas, grupos, opções e variações; produtos pela 167 (10/12/2026) | Aceita | — |
| 172 | Grupo de opções ligado a categorias e a produtos; o grupo de uma grade tem preço por tamanho e escolha por parte, o sem grade tem preço único. Muda a 86 (10/12/2026) | Aceita | — |
| 173 | Combo: a opção aponta para uma variação de produto sem grade, com acréscimo; sem pizza no combo e sem combo dentro de combo (10/12/2026) | Aceita | — |
| 174 | Modelo de pizzaria: botão no cardápio vazio que cria a grade, Salgadas e Doces, Borda e os ingredientes comuns, tudo editável. Realiza a 165 (10/12/2026) | Aceita | — |
| 175 | O cardápio público entrega o preço efetivo por tamanho; a faixa existe só no admin (10/12/2026) | Aceita | — |
| 176 | Item do pedido com `kind = 'item'`; `pizza` e `product` antigos seguem legíveis pelo retrato; carrinho `ff.cart.v3`, o v1 e o v2 são descartados. Muda a 91. Corrigida em 11/12/2026: dizia `v2`, que já era a chave da 102 (10/12/2026) | Aceita | — |
| 177 | A 013 vem antes do deploy de stage, sem dado real para migrar (10/12/2026) | Aceita | — |
| 178 | No cardápio novo, categoria, grade, tamanho, faixa, grupo, opção, produto e variação só se desativam; apagar fica só para o ingrediente. As categorias Salgadas e Doces do modelo de pizzaria se desativam quando não servem. Muda a 165 ("pode apagar") (11/12/2026) | Aceita | — |

## Spec 014 — Uma loja por tenant

Com a [spec 014](specs/014-uma-loja-por-tenant.md) (11/12/2026). A 179 foi decidida pelo usuário; a 180 e a 181 foram aprovadas com a spec (PR #184).

| # | Decisão | Status | ADR |
|---|---|---|---|
| 179 | Na v1, um tenant é uma loja: uma marca, um cardápio, uma aparência, uma URL e uma unidade. Outro negócio do mesmo dono (outra marca, outro CNPJ ou filial) é outro tenant, com outra URL; a mesma conta entra nos dois e troca pela tela de empresa. O banco continua multiunidade (decisão 1): `units`, o `unit_id` do pedido e o `membership_units` ficam, para a filial voltar sem refazer o banco. O seletor de unidade do checkout (110) fica no código e não aparece com uma unidade. Motivo: pizzaria, hamburgueria e sorveteria do mesmo dono têm cardápios e CNPJs diferentes, e várias unidades num tenant misturavam empresa e loja no admin (11/12/2026) | Aceita | — |
| 180 | A unidade nasce com o tenant, na mesma transação do `createTenant`, com o nome do restaurante e sem `unit_settings`. Vale para a plataforma, o `tenant:create` e o `dev:seed`. Tenant sem unidade ganha uma por migration. Muda a 151 no que nasce com o tenant (11/12/2026) | Aceita | — |
| 181 | O admin perde a lista de Unidades e o criar unidade: `units.create` sai do dono e do `support` e fica sem papel; as rotas de Unidades levam a Loja › Dados. "Trocar de empresa" entra no rodapé do menu para quem tem mais de um vínculo. Muda o menu da 144 (11/12/2026) | Aceita | — |

## Produto sem cor

Pedido do usuário (11/12/2026): o produto terá foto, e a montagem deixa de mostrar a pizza dividida.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 182 | O produto não tem cor, e a loja não desenha a pizza em fatias. A montagem lista as partes ("1/2 Calabresa") com a foto de cada uma; sem foto, a inicial no fundo de reserva. Sai a coluna `menu_products.color`, o campo Cor do admin e a paleta `--ff-flavor-fallback-*`. Substitui a 63 (11/12/2026) | Aceita | — |

## Esgotado sem menu próprio

Pedido do usuário (11/12/2026): o menu "Disponibilidade hoje" não faz sentido ao lado do ativo/inativo da tela de produto. A análise mostrou que os dois fazem coisas diferentes, e o usuário escolheu manter o esgotado e tirar só a tela.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 183 | A tela e o item de menu "Disponibilidade hoje" saem do admin. O esgotado fica onde o item é listado: produto e variação na lista de Produtos, opção na tela de Configuração, ao lado do ativo. O esgotado continua diferente do inativo: o inativo some da loja e só volta pela mão do dono; o esgotado aparece bloqueado na loja, volta sozinho no dia seguinte (`sold_out_mode`) e pode ser marcado pelo atendente e pela cozinha (`catalog.toggle_availability`), sem `catalog.manage`. Esses papéis veem a lista de Produtos e mudam nela só o esgotado. Banco, API e loja não mudam. Muda a 160 e o menu lateral da spec 013 (Cardápio › Produtos e Configuração). Vira uma tarefa do admin depois da `cardapio/aceite` (11/12/2026) O "volta sozinho" saiu pela 196 | Aceita | — |

## Spec 015 — Cadastro de produto

Com a [spec 015](specs/015-cadastro-produto.md) (11/12/2026), depois da análise da tela por capturas a 1440 e 390 px. A direção foi pedida pelo usuário: o essencial primeiro, o resto recolhido e a prévia da loja à direita.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 184 | O formulário de produto mostra primeiro o essencial (foto, nome, categoria e preço). Descrição e ingredientes, adicionais e destaque ficam em seções recolhidas, cada uma com um resumo; a seção com erro abre ao salvar. "Nova categoria" vira o último item do select. Sai o "Voltar aos produtos", que repete o menu lateral. Criar volta para a lista; "Criar e cadastrar outro" limpa o formulário e mantém a categoria (11/12/2026) | Aceita | — |
| 185 | O formulário de produto sai do `narrow`: a partir de 1024 px, duas colunas, o formulário com até 760 px e a prévia do cartão da loja com 320 px, fixa ao rolar. Abaixo disso, uma coluna sem prévia. É exceção à 161 só para esta tela (11/12/2026) | Aceita | — |
| 186 | A foto do produto pode ser escolhida ao criar. A tela guarda o arquivo preparado e só envia depois de o produto existir; assim nenhuma imagem sobe sem produto. Se a foto falhar, o produto continua criado e a tela abre a edição dele com o aviso (11/12/2026) | Aceita | — |

## Spec 009d — Moldura do admin

Com a [spec 009d](specs/009d-admin-moldura.md) (11/12/2026), aprovada pelo usuário sobre a maquete.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 188 | O menu lateral do admin vira seções planas, sem sanfona: Operação (Início, Pedidos, Promoções), Cardápio e Loja, preso à borda, sem sombra, com ícones de traço. Entra um cabeçalho com onde estou, o estado da loja numa pílula (com Pausar) e o perfil, que abre "Trocar de empresa" e "Sair". As telas perdem o `eyebrow`, e Cupons passa a se chamar Promoções. Muda a 160 (grupos e `eyebrow`) e a 181 ("Trocar de empresa" sai do rodapé do menu) (11/12/2026) | Aceita | — |
| 189 | Regras visuais do conteúdo do admin, aprovadas sobre a maquete: (1) o verde fica só na ação principal, no item ativo, na opção escolhida, na chave ligada e no passo concluído; ícones de ação e botões de texto ficam em cinza, e a estrela de destaque é âmbar; (2) cartão com borda de 1 px e raio de 16 px, sem sombra; (3) toda tela ocupa a coluna inteira e sai o `narrow` de 800 px; (4) tela de configuração (Dados, Horários, Entrega, Pagamento, Aparência) tem o título de cada seção numa coluna de 280 px à esquerda do cartão, e tela de lista tem cartões na largura toda; (5) título da tela com 28 px; (6) Produtos no celular vira lista com foto, nome, preço, chave e "⋯". Muda o raio de 22 px e a sombra da 145 e o `narrow` da 161; a exceção da 185 (formulário de produto) continua (12/12/2026) | Aceita | — |
| 190 | O "Iniciar turno" de Pedidos deixa de ser tela cheia: vira um cartão no topo da tela ("O som está desligado", uma frase e o botão), com o painel, o menu e o cabeçalho à vista. Saem o "Continuar sem som" e o aviso "Sem som": o cartão é o aviso. Com o turno iniciado, o cartão some e o cabeçalho da tela mostra "Turno iniciado · som ligado". O turno continua valendo só enquanto a tela está aberta (o navegador exige um clique para liberar o som). Sai o nome da unidade solto ao lado do cancelamento automático; o seletor, com mais de uma unidade, fica. Muda o item "Iniciar turno" da 006 (seção 11.1). Spec [022](specs/022-turno-pedidos.md) (13/12/2026) | Aceita | — |
| 191 | O modo do esgotado (`next_day` ou `manual`) vira a aba "Esgotado" da Configuração, a última e sem contador. Ele é escolhido uma vez, fora do dia a dia, como tamanhos e faixas: o dono troca, os outros papéis só leem. Realiza a 183. Alternativa descartada: um seletor no topo de Produtos, que empurraria a lista para baixo para uma escolha que quase nunca muda (12/12/2026) | Aceita | — |
| 192 | Criar produto é um modal sobre Produtos (`/cardapio/produtos?novo=1`), com um rascunho no `localStorage` por conta e por tenant, sem a foto; `/cardapio/produtos/novo` leva para lá. A edição continua página, com o "Sair sem salvar?". Motivo: quem é interrompido no meio do cadastro perdia o que digitou e a lista. Alternativas descartadas: rascunho no servidor (pede tabela e API para continuar em outro aparelho, caso que não temos); a foto no IndexedDB (mais código e teste para um arquivo que se escolhe de novo em segundos); a edição também em modal (é longa, tem a prévia e o link direto). Spec 017 (12/12/2026) | Aceita | — |
| 193 | No admin, botão, campo de texto e chave são os do Quasar, usados direto: `q-btn`, `q-input` e `q-toggle` dentro de `q-item`. Saem as capas `FfButton`, `FfField` e `FfSwitchRow`. O visual v3 (pílula, raio, cor do tema) fica no CSS global, pelas classes do próprio Quasar. O rótulo e a ajuda do campo passam a ser os do Quasar (`label` com `stack-label`, `hint`, `error-message`). O resto do kit (`FfCard`, `FfTable`, `FfTabs`, `FfSaveBar`, `FfNotice`, `FfTag`, `FfOptionCards`, `FfListRow`) fica, porque não esconde componente do Quasar. Muda em parte o kit da 145. Motivo: o `q-select` já era usado direto, e cada controle tinha dois jeitos de ser escrito. Alternativas descartadas: criar um `FfSelect` (mais capa, o contrário do pedido); trocar o kit inteiro por `q-card`, `q-table` e `q-tabs` (mudança grande, arrisca o visual aprovado na 009b). Spec 018 (12/12/2026) | Aceita | — |
| 194 | A barra de salvar (`FfSaveBar`) fica sempre visível no pé das telas que a usam. Sem mudança, "Descartar" e "Salvar" ficam desabilitados e o texto diz "Tudo salvo"; com mudança, habilitam e o texto diz "Alterações não salvas". Muda o "some sem mudança" da 009b. Motivo: a barra que surgia do nada assustava, e antes de mexer não se via onde salvar. O 193 é da spec 018, em outra branch. Spec 019 (12/12/2026) | Substituída pela 208 | — |

## Spec 021 — Endereço, mapa e áreas de entrega

Com o [estudo 021](specs/021-estudo-endereco-entrega.md) (13/12/2026), aprovado pelo usuário sobre a maquete. O usuário escolheu Leaflet e OpenStreetMap.

| # | Decisão | Status | ADR |
|---|---|---|---|
| 197 | Mapas com Leaflet e tiles do OpenStreetMap, só no admin: o uso é leve, como a política de tiles do OSM pede. O endereço dos tiles e a atribuição ficam em configuração, para trocar de provedor sem código. Desenho de área com `@geoman-io/leaflet-geoman-free`. Mapa na loja, para o cliente, exige decisão nova: os planos gratuitos dos provedores não aceitam uso comercial (13/12/2026) | Aceita | — |
| 198 | Endereço estruturado num tipo só (`Address`: CEP, logradouro, número, complemento, bairro, cidade, UF, código IBGE da cidade e ponto opcional), usado na loja, no checkout e no pedido. O CEP é buscado pelo servidor, com cache, pela BrasilAPI e com o ViaCEP de reserva; se o CEP falhar, o endereço é digitado à mão. O pedido grava o endereço estruturado e mantém o `address_line` montado, para o painel e a comanda (13/12/2026) | Aceita | — |
| 199 | A área de entrega é o bairro de hoje (`unit_neighborhoods`) com cidade, geometria em GeoJSON, origem (`ibge`, `drawn` ou `radius`) e código IBGE; área sem geometria continua valendo, só na lista. A malha de bairros do IBGE (Censo 2022) fica numa tabela global, sem tenant, carregada por cidade; ao ser ligada, a área copia o contorno. No mapa, o dono liga bairros, desenha o que a malha não tem e dá a taxa de cada área. A conta "ponto dentro da área" é feita em TypeScript, sem PostGIS (13/12/2026) | Aceita | — |
| 200 | No checkout, a lista fechada de áreas continua, e o CEP só sugere a área pelo nome: o nome dos Correios nem sempre bate com o do IBGE ou o da loja. Escolher a área pelo ponto do endereço e o raio em km ficam para depois, sem mudar o modelo. Realiza o "CEP e raio depois" das decisões 74 e 95 (13/12/2026) | Aceita | — |
| 201 | Quando o CEP não traz coordenada, o admin localiza o endereço da loja pelo Nominatim (OSM), numa rota só de staff (`GET /staff/geo/locate`), com cache de 30 dias e no máximo 1 consulta por segundo no sistema todo (política do OSM). A loja (cliente) não usa essa rota sem decisão nova (13/12/2026) | Aceita | — |
| 202 | A tela de Horários sai da regra (4) da 189: o cartão "Semana padrão" ocupa a largura toda, sem a coluna de título de 280 px, porque a linha do tempo de cada dia precisa de espaço. Um dia está aberto se e só se tem turno: o toggle é atalho (desligar guarda os turnos na sessão; ligar devolve os guardados ou cria 18:00–23:00). O estado vazio oferece modelos fixos ("Só jantar", "Almoço e jantar", "Do zero"), que preenchem o editor sem salvar. O status, no admin e na loja, é calculado e escrito no fuso do restaurante, que passa a vir no `OpeningStatus` (`timeZone`); antes o texto usava o fuso do navegador. A barra de salvar segue a 194, e a D1 da spec 005 não muda (24 h continua valendo, sem duração mínima). Spec [024](specs/024-horarios.md) (13/12/2026) | Aceita | — |
| 203 | No checkout, o CEP é opcional ("Não sei o CEP"), e cidade e UF vêm com as da loja. Rua, número, bairro, cidade e UF são obrigatórios. O complemento fica no `address_details`. O endereço lembrado no navegador passa ao formato `ff.customer.v2`, que aproveita nome e telefone do `v1` (13/12/2026) | Aceita | — |
| 207 | O contorno do bairro é um GeoJSON `Polygon` de um anel só, sem buraco, com no máximo 500 pontos, guardado em `unit_neighborhoods.area` (`jsonb`), com `area_source = 'drawn'`. A loja não recebe o contorno: quem decide a área pelo ponto é o servidor (tarefa 4). A tarefa 3 do estudo 021 se divide em 3a (desenhar) e 3b (bairros do IBGE) (13/12/2026) | Aceita | — |
| 209 | A loja (cliente) passa a usar a localização pelo Nominatim, só pelo servidor, na rota `GET /public/stores/by-host/:host/delivery-area`. A rota tem limite por IP (60 por hora), cache de 30 dias e a cota global de 1 consulta por segundo. Ela devolve só o id do bairro, "fora" ou "desconhecido", nunca o ponto nem o contorno. O ponto marca a área, e o cliente pode trocar. Fora de todos os contornos, a loja só avisa. Muda a 201 nesse ponto; respeita a 197, a 200 e a 207 (13/12/2026) | Aceita | — |
| 210 | A malha de bairros vem do WFS do IBGE (camada `qg_2022_650_bairro_agreg`, Censo 2022, versão 1.0.0, em `[lng, lat]`), carregada por cidade pelo comando `geo:load-city`, na tabela global `geo_neighborhoods`. Na carga, cada bairro vira um anel só (a maior parte, sem buracos), simplificado até 500 pontos. O admin manda só o código do bairro oficial; o servidor copia o contorno e grava `area_source = 'ibge'` e `ibge_code`. A cidade da unidade é achada pelo código IBGE e, sem ele, pelo nome e UF. A 3b não depende mais da cidade do piloto (13/12/2026) | Aceita | — |
| 211 | A Entrega do admin vira seleção: o dono adiciona cidades (UF e município da lista de localidades do IBGE) e, em cada uma, escolhe **cidade inteira** (uma taxa) ou **por bairros** (os bairros do IBGE, carregados na hora, mais bairros digitados), com uma taxa por item; não mistura os dois na mesma cidade: criar ou reativar um modo desativa o outro, na mesma transação. A cidade fica em `unit_neighborhoods` (`kind` = `neighborhood` ou `city`, `city_ibge_code`, `city_name`, `state`), e o nome do bairro é único por cidade. O mapa de desenho e o clique nos bairros saem da tela, e as setas de ordem também; o contorno guardado continua valendo na área pelo ponto (030). Muda a 199 e a 207 no que toca à tela. O checkout com cidade e bairro é a 032b (13/12/2026) | Aceita | — |
| 204 | A lista de restaurantes da plataforma é paginada no servidor: `GET /platform/tenants?page&pageSize&q` devolve `{ items, total, page, pageSize }`, 20 por página, do mais novo para o mais antigo. A busca por nome (sem acento e sem caixa) ou slug também vai para o servidor, e a situação é calculada só para a página. Busca e página ficam na URL. Revê a lista inteira com busca no front da spec 010 (13/12/2026) | Aceita | — |
| 214 | O produto se chama **EatWise**: o nome visível muda em `BRAND.name`, e os identificadores internos (pacotes, papéis do banco, `FOODFLOW_*`) não mudam. Muda a 82 no nome e fecha a 54: os domínios são `eatwise.com.br` (marca, painel e lojas) e `admineatwise.com.br` (plataforma), com DNS no Route 53 (14/12/2026; [spec 034](specs/034-colocar-no-ar.md)) | Aceita | — |
| 215 | Endereços: página comercial em `eatwise.com.br`; admin do restaurante em `painel.eatwise.com.br`; lojas em `<slug>.eatwise.com.br`; plataforma em `admineatwise.com.br`; stage com `stage.` antes do domínio (`painel.stage.eatwise.com.br`, `<slug>.stage.eatwise.com.br`, `stage.admineatwise.com.br`). A API continua em `/api` de cada host (46), e `api.eatwise.com.br` fica reservado para integração externa. Muda a 16: painel e lojas dividem o domínio registrável, protegidos pelo cookie host-only `__Host-`, pelo `originGuard` e por o código das lojas ser nosso; a plataforma fica num domínio à parte. A 147 se cumpre pelos nomes reservados (`RESERVED_SLUGS`) (14/12/2026) | Aceita | — |
| 216 | Alerta de erro pelo CloudWatch: alarmes nos `Errors` do Lambda da API e do worker, no 5xx do API Gateway e em metric filters dos logs `erro não tratado` e do evento `dead` do outbox, todos para um tópico SNS com assinatura por e-mail. Os grupos de log do Lambda guardam 14 dias em stage e 30 em prod. Sem serviço de fora (14/12/2026) | Aceita | — |
| 217 | Backup pelo histórico (PITR) do Neon, na janela do plano contratado, conferida no console. O `docs/runbooks/backup.md` ensina a restaurar num branch do Neon, conferir e promover; um ensaio em stage faz parte do aceite da 034d (14/12/2026) | Aceita | — |
| 218 | **Uma conta AWS só**, nova e dedicada ao EatWise, com stage e prod juntos. A separação é pelo nome com o stage (`foodflow-stage-*`, `/foodflow/<stage>/…`) e pelo environment do GitHub. O IAM Identity Center fica na própria conta (o console cria uma Organization de uma conta só). As duas zonas do Route 53 (`eatwise.com.br` e `admineatwise.com.br`) ficam nessa conta, sem delegação. As contas separadas voltam a ser estudadas depois de validar o produto. Muda a 55 e a parte "conta" da 54 e da 57 (14/12/2026; [spec 034a](specs/034a-marca-eatwise.md)) | Aceita | — |

## Ordem de trabalho

| # | Decisão | Status | ADR |
|---|---|---|---|
| 62 | Deploy adiado até ser preciso publicar o sistema: execução do runbook da T15a, T15b, T16, nome do produto e domínios ficam para depois, e o nome `foodflow` continua provisório. O desenvolvimento segue local, e a T17 vem antes do deploy (30/11/2026) | Travada | — |
| 64 | Spec 001 na ordem 001a → 001c → 001b, para a demonstração do montador; até a 001b, o catálogo vem do `dev:seed`, com o cardápio do mockup nos dois tenants (30/11/2026) | Travada | — |
| 75 | Caminho até o produto vendável em fases: 0 decisões (nome e domínio, pagamento, entrega, piloto) → 1 Vitrine → 2 Pedido, com o deploy de stage → 3 No ar → 4 depois do piloto. A reunião de venda é no fim da Fase 2, com o stage publicado. Revê a 62: o deploy volta a ser preciso (02/12/2026) | Travada | — |
| 79 | A v1 é a versão publicada que substitui o MenuDino na operação de uma pizzaria: paridade com o que o piloto usa e claramente melhor nas dores dele. Escopo e hipóteses em [`produto-v1.md`](produto-v1.md); a régua e as fases da 75 deixam de valer, e o roteiro será refeito (02/12/2026) | Travada | — |
| 80 | Roteiro até a v1 em três marcos: 1 O pedido funciona (003a, 004 catálogo geral, 005 funcionamento, 006 pedido) → 2 A loja vende (007 aparência, 003b/c visual, 008 cupons, stage; reunião de venda) → 3 No ar (009 admin da plataforma, 010 clientes e relatórios, 011 fidelidade, 002, prod, implantação do piloto). Detalhe e status no [`ROADMAP.md`](ROADMAP.md) (02/12/2026) | Travada | — |
| 81 | A loja do piloto é o Standard com a identidade dele (cores, fonte, logo, fotos e capa), não um app Custom; o `store-core` e a `deriveTheme` deixam o Custom pronto para depois (02/12/2026) | Travada | — |
| 82 | O nome do produto continua FoodFlow por enquanto; o nome e os domínios visíveis ficam num lugar só, para trocar por configuração. Identificadores internos (pacotes, papéis do banco) não mudam (02/12/2026) | Mudada pela 214 | — |
| 83 | Fidelidade por cashback na v1: saldo por telefone, sem saque, usado como desconto; usar o saldo exige confirmar o telefone por código (OTP só nesse momento) (02/12/2026) | Proposta | — |
| 113 | A H1 é assumida como "não depende": o piloto não precisa que o pedido caia no Consumer. Sem contato com o cliente ainda, o plano segue o caminho de menor resistência, e a H1 deixa de travar a spec 006. Se a resposta vier "depende", o Marco 1 segue e a escolha entre integrar e trocar de piloto é feita antes do Marco 2 (`produto-v1.md`, H1) (03/12/2026) | Travada | — |
| 114 | O token de acompanhamento é gerado pela loja (32 bytes aleatórios, base64url) e enviado no checkout com a `idempotencyKey`; o servidor guarda só o hash. Assim, um pedido repetido pela idempotência devolve o mesmo token. Ajusta a 107 (03/12/2026) | Travada | — |
| 116 | O token de acompanhamento não vai no caminho da URL. Na loja, ele fica no fragmento (`/pedido#<token>`), que o navegador não envia ao servidor nem no `Referer`; na API, vai no header `X-Order-Token` de `GET …/orders/track`. O log não grava headers e mascara o caminho como defesa extra. O CloudFront repassa o header à API (Marco 2). Ajusta a 107 e as seções 9.2 e 10.3 da spec 006 (04/12/2026). O número 115 está reservado pela branch `docs/economia-de-contexto` | Travada | — |

## Forma de trabalho

| # | Decisão | Status | ADR |
|---|---|---|---|
| 24 | Opus planeja e revisa; Sonnet implementa; Haiku faz tarefas mecânicas | Travada | — |
| 25 | Níveis: épico → fatia (Claude web) → tarefa (Claude Code + Opus) | Travada | — |
| 26 | Handoff sempre por arquivo no repositório (`docs/specs`, `docs/decisions`), nunca por conversa | Travada | — |
| 27 | Primeira entrega = uma base de ponta a ponta revisada a fundo, que serve de gabarito para a IA copiar | Travada | — |
| 28 | Guardrails no CI: TS strict, Zod, checagem de fronteiras entre módulos, teste de isolamento de tenant, lint de migrations | Travada | — |
| 84 | Processo de desenvolvimento com IA em 7 etapas e 4 portões (começar a tarefa, aprovar o plano, push e PR, merge), descrito no [`DEVELOPMENT_WORKFLOW.md`](DEVELOPMENT_WORKFLOW.md). O [`ROADMAP.md`](ROADMAP.md) é o único lugar com status de tarefa; toda sessão começa conferindo o estado real do repositório. Push, PR e merge são do usuário. O [`PROJECT.md`](PROJECT.md) substitui o `vision.md` e o `mvp.md` (02/12/2026) | Travada | — |
| 98 | Planejamento amplo, implementação incremental: a funcionalidade é estudada e planejada por inteiro na spec, e implementada em tarefas, uma por vez, com merge de cada uma. Módulo com risco (auth, pagamento, pedidos, tenant) começa por uma sessão de estudo separada; em módulo simples, a decisão é do usuário. Toda spec nova tem a seção "Como funciona", que o usuário valida antes de aprovar. A tarefa tem nome no lugar do número (`<modulo>/<nome>`, branch `feat/<modulo>-<nome>`) e o tamanho de uma revisão de 15 a 30 minutos; trabalho mecânico vai numa tarefa só. O ROADMAP mostra o módulo de cada tarefa. Vale a partir da spec 006; a 004, já em execução, mantém os IDs `004-Tnn`. Emenda a 84 (02/12/2026). O "merge de cada uma" foi trocado pela 187 | Travada | — |
| 115 | Economia de contexto: uma tarefa ou conversa de planejamento por sessão, com `/clear` no fim; teto de cerca de 150 mil tokens de contexto, depois `/compact` ou sessão nova; documento grande e saída de `git` lidos só no trecho necessário. Até 03/12/2026, quatro sessões longas fizeram 64% do gasto de tokens do projeto (03/12/2026) | Travada | — |
| 187 | Uma branch e um PR por funcionalidade entregue: spec, arquivos das tarefas, contratos, código, testes e docs vão juntos em `feat/NNN-<nome>`, com um commit ou mais por tarefa. Não há mais PR só de docs nem PR por tarefa; o plano é aprovado na conversa. Muda a 98 (merge por tarefa). Motivo: o usuário fazia push e merge demais. Vale a partir da 015 (11/12/2026) | Aceita | — |
| 195 | Processo v2, para mais entrega com menos token. O plano nasce no plan mode do Opus e a aprovação dele é o único portão antes da execução (os portões "começar" e "aprovar o plano" viram um). O plano é um arquivo só, `docs/specs/NNN-<nome>.md`, sem pasta de tarefas. Quem implementa é um subagente Sonnet chamado pelo Opus; quem pesquisa no código é o subagente `Explore` com Haiku. Uma tarefa = uma branch = um commit = um PR: nada é commitado no planejamento, e plano, código, docs, decisão e ROADMAP entram juntos depois da revisão; ajuste posterior é commit novo. O e2e sai (pasta `e2e/`, passo do CI e o `perf:lighthouse`, que dependia do `e2e/serve.ts`), e a captura de tela deixa de ser obrigatória: as telas são testadas à mão pelo usuário, pelo "como testar" do plano. Muda a 24 (o Opus conduz por subagentes), a 84 (três portões), a 98 e a 187 (um PR por tarefa) e a 126 (só o `perf:size` fica). Motivo: commits e cerimônia demais por tarefa, e o e2e e as capturas gastavam tempo e token num sistema que o usuário testa sozinho. Vale a partir de 13/12/2026 | Aceita | — |
| 205 | O executor (Sonnet) economiza token. Durante o trabalho, roda só os testes dos arquivos afetados; a verificação completa roda uma vez, no fim. Não espera com `sleep`: comando longo vai em segundo plano, com notificação. Não tira captura de tela nem lê imagem, e lê só o trecho necessário dos arquivos. Tarefa grande é executada em partes, com uma chamada ao executor por parte. As regras ficam no prompt da etapa 2 do `DEVELOPMENT_WORKFLOW.md`. Complementa a 195 e a 115. Motivo: de 07 a 13/12/2026, as requisições subiram 89% e o custo estimado cerca de 38%, com a mesma entrega (94 PRs contra 93); cerca de 70% do aumento veio dos subagentes, que leram 433 imagens, usaram `sleep` 341 vezes (44 na semana anterior) e rodaram a verificação completa várias vezes por tarefa | Aceita | — |
| 206 | A verificação antes do commit vai pelo risco: só docs pede `format:check`; merge da `main` com código nos arquivos da tarefa pede `typecheck` e os testes dos pacotes afetados; o commit da tarefa pede a verificação completa. E a linha do Marco 2 no ROADMAP vira uma linha por spec, para os PRs não disputarem a mesma linha. Muda a regra "antes de todo commit" do `CLAUDE.md` (13/12/2026) | Aceita | — |
| 208 | A barra de salvar deixa de ficar presa no rodapé. Toda tela com salvar tem dois botões: "Salvar" à direita do título (no cabeçalho da página ou do modal) e a barra no fim do conteúdo, que rola com a página. O `FfSaveBar` continua o único componente: leva o botão de cima ao cabeçalho com `Teleport defer`, por um id que `PageShell` e o modal fornecem. Sem cabeçalho em volta, só a barra. Substitui a 194; respeita a 189, a 193 e a 202. Motivo: a barra presa cobria o conteúdo. (A 207 está reservada pela spec 028.) | Aceita | — |
| 196 | O esgotado não volta sozinho: fica até alguém desmarcar, em Produtos (produto e variação) ou na Configuração (opção). Saem o modo do esgotado (tabela `catalog_settings`, rotas `/staff/catalog/settings` e a aba "Esgotado" da Configuração) e a hora de volta (`sold_out_until`); a etiqueta é só "Esgotado", e a loja diz "Esgotado", sem "hoje". Substitui a 191, a D7 e a D8 da spec 004 e o "volta sozinho no dia seguinte" da 183. Motivo: o restaurante marca esgotado porque acabou; volta quando chega, e quem sabe disso é a pessoa, não o relógio (13/12/2026) | Aceita | — |
