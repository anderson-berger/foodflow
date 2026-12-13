# FoodFlow — O projeto

> Porta de entrada. Resume o que está decidido e aponta onde está o detalhe; não decide nada sozinho.
> Nome provisório: o nome visível fica em `BRAND.name` (decisão 82).

| Para saber | Leia |
|---|---|
| O que a v1 tem e não tem, hipóteses do piloto | [`produto-v1.md`](produto-v1.md) |
| Em que ponto estamos e o que vem depois | [`ROADMAP.md`](ROADMAP.md) |
| Como trabalhamos com IA | [`DEVELOPMENT_WORKFLOW.md`](DEVELOPMENT_WORKFLOW.md) |
| Por que cada escolha foi feita | [`decisoes.md`](decisoes.md) |
| O que o código faz hoje | [`domains/platform.md`](domains/platform.md), [`domains/cardapio.md`](domains/cardapio.md) |
| Como criar um módulo | [`guides/novo-modulo.md`](guides/novo-modulo.md) |

## 1. O produto

Uma plataforma SaaS multi-tenant de delivery e operação para food service (decisão 1). Cada restaurante tem:

- uma **loja pública própria**, com a marca dele: cardápio, montador, carrinho, checkout e acompanhamento;
- um **admin** para operar os pedidos e configurar a loja;
- e, no futuro, aplicações operacionais (KDS, PDV, entregador).

Todos os apps consomem uma única API: um pedido é criado uma vez só, com as mesmas regras, venha de onde vier (decisão 7).

A **v1** é a primeira versão publicada: ela substitui o MenuDino na operação de uma pizzaria (decisão 79). Escopo em [`produto-v1.md`](produto-v1.md).

## 2. O problema

Pizzarias que vendem online pelo Consumer + MenuDino convivem com interface ultrapassada, lentidão, instabilidade, uso complicado para o restaurante e para o consumidor e cupons difíceis de gerenciar (relato do dono do piloto, `produto-v1.md` seção 2).

Na loja deles também observamos: cardápio em acordeão, meio a meio confuso (sabores misturados, regra de preço invisível, sem desenho da pizza), complementos sem regras (várias bordas, itens duplicados por tamanho), preview do link com a marca MenuDino e zoom bloqueado no celular.

O ponto forte do concorrente é a amplitude (fiscal, impressoras, caixa, estoque, iFood, entregador). **Não competimos em amplitude no início**: empatamos no básico e somos claramente melhores onde dói.

## 3. Para quem

- **Primeiro cliente (o piloto):** uma pizzaria insatisfeita com o MenuDino. O nome real fica fora do repositório; no seed, `forno-alto` e `nonna-verde`.
- **Segmento inicial:** pizzarias, porque o montador é o diferencial.
- **Depois:** hamburguerias, açaiterias, restaurantes e marmitarias. Por isso o catálogo não é só pizza (decisão 71), e nada no pedido, na entrega ou no pagamento assume que o produto é pizza.
- **Modelo comercial:** taxa de implantação + mensalidade, com a implantação feita por nós (`produto-v1.md` seção 8).

## 4. Onde seremos claramente melhores (decisão 5)

1. **Motor de catálogo e montador de pizza.** O tamanho define quantos sabores cabem; a regra de preço é configurável; borda é escolha única; complementos têm preço por tamanho sem cadastro duplicado; o cliente vê a pizza dividida enquanto monta.
2. **Loja com a marca do restaurante.** Identidade por tokens (Standard) ou app sob medida (Custom), preview do link com a marca dele, carregamento rápido (decisões 66, 67).
3. **100% web.** Sem instalação; o dono gerencia pelo celular.

## 5. Stack

| Camada | Escolha | Decisão |
|---|---|---|
| Linguagem | TypeScript strict em tudo; Node.js 24 | 9, 28 |
| Monorepo | npm workspaces: `apps/*`, `packages/*` | 10, 21 |
| API | Hono, modular monolith, REST sob `/api` | 9, 43 |
| Banco | PostgreSQL 18; Kysely + kysely-codegen; migrations em SQL puro (dbmate) com lint (squawk) | 8, 44 |
| Contratos | Zod 4 em `packages/contracts`, compartilhado entre API e fronts | 47 |
| Fronts | Quasar 2 + Vue 3 (`<script setup>`) + Pinia: `apps/admin` e `apps/loja` | 47 |
| Testes | Vitest contra Postgres real; teste manual das telas pelo usuário (decisão 195) | 50 |
| Fronteiras | dependency-cruiser no CI (`.dependency-cruiser.cjs`) | 28 |
| CI | GitHub Actions: typecheck, lint, format, depcruise, lint:sql, testes, build | 49 |
| Infra (planejada, sem deploy ainda) | AWS Lambda + Neon, Serverless Framework 4, stage e prod com o mesmo artefato | 19, 23, 48, 52 |

Versões fixadas: spec 000, "Leia só isto".

## 6. Arquitetura em uma página

```
apps/loja  ── packages/store-core ──┐        (regras da loja, sem visual)
apps/admin ─────────────────────────┼── packages/api-client ── HTTP /api ── apps/api ── packages/db ── PostgreSQL
                                    │
        packages/menu-pricing   (preço do item do cardápio: API e loja)
        packages/contracts      (Zod, erros, papéis: todos)
```

Quem pode importar o quê está em `.dependency-cruiser.cjs`; o detalhe de cada parte, em [`domains/platform.md`](domains/platform.md).

- **Isolamento entre restaurantes em 4 camadas:** contexto de tenant, autorização, repositórios com escopo obrigatório e RLS no Postgres; FKs compostas `(tenant_id, id)` (decisões 6, 11, 12). O CI prova o isolamento a cada PR.
- **Apps não importam uns dos outros**, só `packages/`; um módulo da API só importa outro pelo `index.ts` dele (decisão 10).
- **O gabarito é o módulo Unidades** da spec 000: todo módulo novo copia a estrutura dele (decisão 42).
- **Regras puras em pacotes:** o preço do item do cardápio (`menu-pricing`, decisões 58 e 87) e o comportamento da loja (`store-core`, decisão 76). Um front muda a tela, nunca a regra.
- **Loja pelo host:** a loja descobre o restaurante pelo endereço (decisão 46); cada loja num subdomínio.

## 7. Princípios e restrições

- **O servidor recalcula tudo** antes de gravar um pedido; o snapshot guarda produtos e preços (decisão 14).
- **Dinheiro em centavos**, datas em `timestamptz` UTC, IDs UUID (decisão 13).
- **Preparado sem construir:** o pedido nasce com `channel` (`storefront`, `pos`, `whatsapp`, `ifood`), e o snapshot guarda o que a nota fiscal vai precisar (decisões 3, 4).
- **O tenant nunca envia CSS, JS ou HTML:** o tema é só por tokens validados (decisão 66).
- **Fora da v1:** gateway de pagamento, nota fiscal, integrações, mensagens automáticas, KDS, PDV, domínio próprio, cobrança automática (`produto-v1.md` seção 7).
- **Evolução prevista depois da v1:** PDV → emissão fiscal (via provedor de API) → entregador → estoque e fichas técnicas → financeiro e caixa → integrações (iFood, WhatsApp) → relatórios → planos e cobrança do SaaS.
