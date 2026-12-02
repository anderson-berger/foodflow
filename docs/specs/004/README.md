# Spec 004 — tarefas

Fonte da verdade: [`../004-catalogo-geral.md`](../004-catalogo-geral.md) (v1). **Se uma tarefa e a spec divergirem, vale a spec.** O status de cada tarefa fica no [`ROADMAP.md`](../../ROADMAP.md).

Regra para quem executa: uma tarefa por sessão, um PR. Leia a tarefa inteira e depois só as seções da spec que ela cita. Se precisar inventar estrutura que não está na tarefa nem na spec, pare e pergunte.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Com migration, rode também `npm run lint:sql`. Nas tarefas que pedem, rode `npm run e2e`.

**Os `tarefa-NN.md` são escritos depois da aprovação desta página**, um por vez ou em lote, antes da tarefa ser liberada. Cada um traz o código ou o contrato já escrito, os caminhos e os critérios da spec que cobre.

## Plano

| # | Fatia | Tarefa | Depende de | Modelo | Revisão Opus | Critérios |
|---|---|---|---|---|---|---|
| T01 | 004a | Migration: as 7 tabelas de produto, `catalog_settings`, e o esgotado e o destaque na pizza. Testes de constraint e de RLS | — | Sonnet | ✔ | Seção 6; teste de constraints |
| T02 | 004a | Contratos públicos de produto (`contracts/product.ts`), os erros novos e o pacote `product-pricing` (`quoteProduct`, `isOrderable`, `fromPriceCents`), com a regra do dependency-cruiser | — | Sonnet | ✔ | Q1–Q14 |
| T03 | 004a | Módulo `product-catalog` na API: as rotas públicas (catálogo e cotação), o seed e o `docs/domains/produtos.md` | T01, T02 | Sonnet | | A1–A7 e seção 12 |
| T04 | 004a | Admin na API: categorias, produtos, variações, ordem e limites | T03 | Sonnet | ✔ | A8–A13, A16–A18, A21 |
| T05 | 004a | Admin na API: grupos, opções, ligação produto–grupo, D5 e a trava | T04 | Sonnet | | A14, A19, A20, G, L, K |
| T06a | 004b | Esgotado e destaque na pizza: contratos, catálogos público e do admin, `quotePizza` com esgotado, destaque da Calabresa no seed | T05 | Sonnet | ✔ | B11–B13, D1–D7 |
| T06b | 004b | Módulo `catalog-availability`: rota de esgotar nos 5 alvos, modo `next_day`/`manual`, permissão nova | T06a | Sonnet | ✔ | A15, B1–B10, B14, B15 |
| T07 | 004c | `store-core`: o carrinho misto, o `storefront` com produtos, o `useProductBuilder`, o `useAddProduct`, o esgotado no montador e o `featuredItems` | T06b | Sonnet | ✔ | S1–S12 |
| T08 | 004c | Loja: destaques, seções por categoria, diálogo do produto, selos e o e2e E5 | T07 | Sonnet | | L1–L6, E5 |
| T09 | 004d | Admin: página de produtos (Categorias, Produtos, Adicionais) | T05 | Sonnet | | M1–M3 |
| T10 | 004d | Admin: página de disponibilidade, modo do esgotado, destaque do sabor, roteiro manual e o aceite da 004 | T06b, T09 | Sonnet | ✔ | M4–M6, 14.4, 14.5 |

## Ordem e paralelismo

```
T01 ─┐
     ├─ T03 ─ T04 ─ T05 ─┬─ T06a ─ T06b ─ T07 ─ T08
T02 ─┘                   │           └──────────────┐
                         └─ T09 ─────────────────── T10
```

- **T01 e T02** não dependem de nada e podem correr em paralelo. Não mexem nos mesmos arquivos.
- **T09** pode correr junto com T06a, T06b, T07 e T08: ela só usa as rotas da T05 e mexe só no admin.
- O resto é sequencial. T03 a T06b mexem no mesmo módulo da API e nos mesmos contratos.

## Por que este tamanho

Cada tarefa precisa ser revisável em cerca de 10 minutos (decisão 84):

- A API de admin foi dividida em duas (T04 e T05) porque cada metade tem a sua regra difícil: a última variação ativa e a ordem, de um lado, e o grupo que não pode ser atendido, do outro.
- O esgotado ficou em duas (T06a e T06b), ver "Ajustes".

## Ajustes em relação ao plano aprovado

1. **T06 dividida em T06a e T06b** (02/12/2026, antes de começar). O escopo não muda. Numa tarefa só, a revisão passaria muito de 10 minutos: os contratos da pizza mexem em uns 6 fixtures, e o módulo novo traz configuração, permissão e fuso. A T06a cuida da leitura do esgotado e do destaque na pizza, e a T06b, da gravação, do modo e da permissão.
2. **O esgotado usa o relógio do banco** (ajusta a spec 9.3, que dizia `Clock` injetado). As leituras da T03 e da T04 já comparam o `sold_out_until` com o `now()` do banco. Nos testes da API, o `Clock` está parado em 01/01/2026: um esgotado calculado com ele nasceria vencido. A T06b lê `select now()` na transação e o passa à função pura `soldOutUntil(now, mode)`.

## Riscos

| Risco | Onde | Como a tarefa trata |
|---|---|---|
| `quotePizza` com códigos novos muda a ordem da 5.2 da spec 001 | T06a | Os testes atuais do `quote.test.ts` passam sem mudança, e a ordem nova entra na spec 001 como ajuste |
| `PublicPizzaCatalog` com campos novos quebra o fixture do `store-core` | T06a | O fixture `DEMO_CATALOG` ganha os campos na mesma tarefa |
| Carrinho salvo no formato da T05 | T07 | S8 |
| A página da loja muda e quebra o E2 e o E3 | T08 | O E2 e o E3 não mudam. Os seletores atuais continuam válidos |
| Fuso fixo em `America/Sao_Paulo` | T06b | Isolado em `soldOutUntil(now, mode)`. A spec 005 troca |
