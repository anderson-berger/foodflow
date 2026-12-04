# Spec 006 — tarefas

Fonte da verdade: [`../006-pedido.md`](../006-pedido.md) (v1). **Se uma tarefa e a spec divergirem, vale a spec.** O status de cada tarefa fica no [`ROADMAP.md`](../../ROADMAP.md). Estudo que originou a spec: [`estudo.md`](estudo.md).

Regra para quem executa: uma tarefa por sessão, um PR. Leia a tarefa inteira e depois só as seções da spec que ela cita. Se precisar inventar estrutura, pare e pergunte. Se um teste fora da lista "Testes que mudam" da tarefa precisar mudar de asserção, pare e relate.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Com migration, rode também `npm run lint:sql`. Nas tarefas que pedem, rode `npm run e2e`.

**Os arquivos das tarefas (`<modulo>-<nome>.md`)** são escritos depois da aprovação desta página. Os três sem dependência foram juntos, num PR de docs: [`pedidos-migration.md`](pedidos-migration.md), [`pedidos-contratos.md`](pedidos-contratos.md) e [`carrinho-entrada-no-item.md`](carrinho-entrada-no-item.md). Os demais vão na branch da tarefa anterior (decisão 98).

## Plano

| Ordem | Fatia | Tarefa (ID) | Módulo | Entrega | Depende de | Modelo | Revisão Opus | Critérios |
|---|---|---|---|---|---|---|---|---|
| 1 | 006a | `pedidos/migration` | pedidos | `orders`, `order_items`, `unit_order_counters`, `unit_settings.auto_cancel_minutes`, com testes de constraint e RLS | — | Sonnet | ✔ | Seção 7 |
| 2 | 006a | `pedidos/contratos` | pedidos | `orders.ts` (entradas, saídas, `nextStatuses`), permissões e erros novos | — | Sonnet | | S1 (teste puro), seção 8 |
| 3 | 006a | `carrinho/entrada-no-item` | carrinho | O item guarda o `input`; chave `ff.cart.v2` | — | Haiku | | K1, K2 |
| 4a | 006a | `pedidos/base-do-checkout` | pedidos | Limite com chaves livres, `storeOriginGuard` e ADR-002, `outbox.append` com `notBefore`, catálogos lidos no `tx`, `orderingConditions` nas unidades | 1, 2 | Sonnet | ✔ | B1–B15 |
| 4b | 006a | `pedidos/api-checkout` | pedidos | `POST` do pedido: idempotência, limite, travas, contador, Pix, retrato e eventos; token da loja (decisão 114) | 4a | Sonnet | ✔ | C1–C18 |
| 5 | 006a | `loja/checkout` | loja | `store-core/checkout` e a página `/checkout` | 3, 4b | Sonnet | | L1–L12 |
| 6 | 006a | `pedidos/acompanhamento` | pedidos | `GET` público, página `/pedido/:token`, pedidos do aparelho | 5 | Sonnet | | T1–T11 |
| 7 | 006b | `pedidos/api-painel` | pedidos | Lista com cursor, detalhe, status e pagamento | 4b | Sonnet | ✔ | B1–B10 |
| 8a | 006b | `admin/painel-pedidos` | admin | `api-client` do painel, página `/pedidos`, seletor de unidade, colunas, cartão, consulta a cada 4 s, "Sem conexão" | 7 | Sonnet | | M1, M4–M13 |
| 8b | 006b | [`admin/acoes-pedido`](admin-acoes-pedido.md) | admin | Detalhe com os itens por extenso, botões de `nextStatuses` pela permissão, pagamento, diálogo de motivo, conflito de versão | 8a | Sonnet | | A1–A14 |
| 8c | 006b | [`admin/alarme-pedidos`](admin-alarme-pedidos.md) | admin | "Iniciar turno", alarme em loop, notificação, Wake Lock, som do "Sem conexão", "Sessão expirada" | 8b | Sonnet | | M2, L1–L10 |
| 9 | 006b | [`pedidos/cancelamento-automatico`](pedidos-cancelamento-automatico.md) | pedidos | Campo na configuração (API e aba Entrega), handler do outbox, contagem no cartão | 8a | Sonnet | ✔ | N1–N3 |
| 10 | 006b | `pedidos/comanda` | pedidos | Página da comanda de 80 mm, "Imprimir ao aceitar", guia do Chrome | 8b, **H5** | Sonnet | | M3 |
| 11 | 006b | `pedidos/aceite` | pedidos | E2E E7, `docs/domains/pedidos.md`, roteiro no guia de demonstração, aceite da 006 | 6, 8c, 9, 10 | Sonnet | ✔ | E7, 14.5 |

## Ordem e paralelismo

```
migration ─┐
contratos ─┴─ base-do-checkout ─ api-checkout ─┬─ loja/checkout ─ acompanhamento ─────────────┐
entrada-no-item ────────────┘                                              │
                            └─ api-painel ─ painel-pedidos ─┬─ acoes-pedido ─┬─ alarme-pedidos ──┼─ aceite
                                                            │                └─ comanda (H5) ────┤
                                                            └─ cancelamento-automatico ──────────┘
```

- `pedidos/migration`, `pedidos/contratos` e `carrinho/entrada-no-item` não dependem de nada e não mexem nos mesmos arquivos: podem correr juntas.
- Depois da `pedidos/api-checkout`, a linha da loja (5, 6) e a do painel (7, 8) podem correr juntas: uma mexe no `store-core` e na loja; a outra, no admin.
- Só uma tarefa por vez roda o e2e: as portas são as mesmas.

## Ajustes em relação ao plano aprovado

1. **`pedidos/migration`: uma linha na API** (03/12/2026, durante a execução). A coluna `unit_settings.auto_cancel_minutes` entra nos tipos gerados, e o `SettingsValues` (`units.operation.repository.ts`), derivado deles, passou a exigi-la, o que quebrou o typecheck. Ela entrou no `Omit` do `SettingsValues`: o `PUT /settings` não toca a coluna até a `pedidos/cancelamento-automatico`, e a linha nova nasce com nulo (desligado, decisão 100). A tarefa dizia "nenhum código de API muda"; a migration não mudou.
2. **`carrinho/entrada-no-item`: dois testes da loja** (03/12/2026, durante a execução). `apps/loja/src/__tests__/StorePage.test.ts` e `StorePage.operation.test.ts` chamavam o `cart.add` com a assinatura antiga e ficaram fora da lista "Testes que mudam". Eles passaram a enviar a entrada; nenhuma asserção mudou.

3. **`pedidos/api-checkout` dividida em duas** (03/12/2026, antes de começar). Com a rota, o middleware, o limite, as exportações de três módulos, o outbox e 15 critérios com dois testes de concorrência, ela passava muito de 30 minutos de revisão. A **`pedidos/base-do-checkout`** prepara, fora do módulo de pedidos, o que o checkout usa; a **`pedidos/api-checkout`** monta o pedido. As dependências das tarefas seguintes não mudam: elas esperam a `pedidos/api-checkout`.
4. **Token de acompanhamento gerado pela loja** (decisão 114, 03/12/2026, ao escrever a `pedidos/api-checkout`). Com só o hash no banco (decisão 107), um pedido repetido pela idempotência não teria como devolver o token. A loja gera o token junto com a `idempotencyKey`, e o `PlaceOrderInput` ganha o campo `trackingToken`.
5. **`loja/checkout`: página provisória do pedido** (ao escrever a tarefa). A página `/pedido/:token` é da `pedidos/acompanhamento`, que vem depois. Para o cliente não cair na loja sem confirmação, a `loja/checkout` cria a rota com o número do pedido e já grava o `ff.orders.v1`.
6. **`pedidos/acompanhamento`: o token sai da URL** (decisão 116, 04/12/2026, ao aprovar a tarefa). Na loja, ele vai no fragmento (`/pedido#<token>`); na API, no header `X-Order-Token` de `GET …/orders/track`. O caminho ia para logs e para o `Referer`. Sem o token no caminho, a meta de referrer da 10.3 não é mais necessária. O log mascara o caminho como defesa extra e não grava headers. O CloudFront precisa repassar o header (Marco 2).
7. **`pedidos/acompanhamento` e `pedidos/api-painel` em paralelo** (04/12/2026). Cada uma tem o arquivo na própria branch; o ROADMAP, este README e a decisão 116 vão na `pedidos/acompanhamento`. No módulo `orders`, uma fica nos arquivos `public` e a outra cria os `staff`. Nenhum arquivo de teste é comum às duas; o código em comum é só o `app.ts`, em linhas diferentes. A segunda a entrar na `main` faz rebase sobre ela e roda de novo a verificação.

8. **`admin/painel-pedidos` dividida em três** (04/12/2026, ao escrever a tarefa). Com o `api-client`, a consulta com cursor, as colunas, o detalhe com os itens por extenso, as ações com o diálogo de motivo e o alarme com notificação e Wake Lock, ela passava muito de 30 minutos de revisão. A [`admin/painel-pedidos`](admin-painel-pedidos.md) mostra os pedidos e os recebe sozinha; a **`admin/acoes-pedido`** abre o detalhe e muda o status e o pagamento; a **`admin/alarme-pedidos`** toca o alarme. O alarme fica por último e separado porque é o risco desta fatia (o navegador pode não tocar). Com isso, a `pedidos/cancelamento-automatico` passa a depender só da primeira (o cartão), a `pedidos/comanda` da segunda (o "Imprimir" no detalhe e o "Imprimir ao aceitar"), e a `pedidos/aceite` também da terceira. O M2 (`deve tocar`) vai para a `admin/alarme-pedidos`. As três mexem na mesma página: correm uma de cada vez.

Nas próximas tarefas, a condutora roda `db:types` e `typecheck` ao validar uma migration, e procura em `apps/*` as chamadas de uma assinatura que muda.

## Riscos

| Risco | Onde | Como a tarefa trata |
|---|---|---|
| Pedido aceito com a loja fechada (corrida com a pausa) | `api-checkout` | Travas da decisão 105 e o teste de concorrência C12 |
| Número repetido sob carga | `api-checkout` | Contador na transação e o teste C13 |
| Cardápio lido fora da transação do pedido | `api-checkout` | Leitura pelo `tx`, exportada pelo `index.ts` dos módulos de catálogo |
| Robô ou clique duplo gravando pedidos | `api-checkout` | Origem, limite e idempotência (decisão 104), testes C8–C10 |
| Painel perde um pedido na consulta incremental | `api-painel` | Sobreposição de 30 s (decisão 108) e o teste B2 |
| Navegador não toca o alarme | `alarme-pedidos` | "Iniciar turno" libera o áudio; o roteiro manual confere no celular e no PC do balcão |
| Sessão expira durante o turno | `painel-pedidos`, `alarme-pedidos` | `401` para a consulta (M9); a `alarme-pedidos` para o alarme e mostra o aviso |
| Dados pessoais em log ou no link | `api-checkout`, `acompanhamento` | C15, T1 e o hash do token |
