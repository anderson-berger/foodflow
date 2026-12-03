# `pedidos/base-do-checkout` — O que o checkout usa dos outros módulos

> Spec [006](../006-pedido.md): seção 9.1 ("Módulos tocados", passos 1 e 3), decisões 104, 105 e 112 · Depende de: `pedidos/migration`, `pedidos/contratos` (na `main`) · Modelo: Sonnet · **Revisão Opus: sim**
> Branch: `feat/pedidos-base-do-checkout` · Commit: `feat(pedidos): base do checkout nos módulos e na plataforma (pedidos/base-do-checkout)`
> Primeira metade da `pedidos/api-checkout` do plano aprovado, dividida pelo tamanho (README da 006, "Ajustes", item 3).

## Objetivo

Preparar, fora do módulo de pedidos, as cinco peças que o checkout usa. Nenhuma rota nova e nenhum comportamento visível muda. A `pedidos/api-checkout` só monta o pedido com elas.

1. O limite de tentativas cobra uma lista qualquer de chaves (hoje só sabe as do login).
2. Um middleware de origem para o `POST` público que grava (decisão 104), com a ADR-002.
3. O `outbox.append` aceita uma hora futura (`notBefore`), para o cancelamento automático (decisão 112).
4. Os catálogos de pizza e de produtos podem ser lidos **dentro de uma transação que já existe**.
5. O módulo de unidades entrega, dentro dessa transação e já com as travas da decisão 105, tudo o que o checkout confere.

## Arquivos

```
apps/api/src/platform/auth/throttle.ts                         reserveCharges; o reserve do login passa a usá-lo
apps/api/src/platform/http/middlewares/store-origin-guard.ts   novo
apps/api/src/platform/outbox/append.ts                         opção notBefore
apps/api/src/modules/pizza-catalog/pizza-catalog.service.ts    loadPublicPizzaCatalog(tx)
apps/api/src/modules/pizza-catalog/index.ts                    exporta
apps/api/src/modules/product-catalog/product-catalog.service.ts loadPublicProductCatalog(tx)
apps/api/src/modules/product-catalog/index.ts                  exporta
apps/api/src/modules/units/units.ordering.ts                   novo: orderingConditions
apps/api/src/modules/units/index.ts                            exporta
docs/decisions/ADR-002-post-publico-que-grava.md               novo
testes (seção "Testes")
```

O `app.ts` **não** muda: o middleware é ligado na `pedidos/api-checkout`, junto com a rota.

## 1. `throttle.reserveCharges`

Em `throttle.ts`, extraia do `reserve` atual a parte que cobra:

```ts
/** Cobra todas as chaves ou nenhuma: se uma estourou, desfaz e lança 429. */
async reserveCharges(charges: readonly Charge[], now: Date): Promise<void>
```

Ela ordena por `key` (com o `byKey` que já existe, contra deadlock), abre a transação e chama `throttleRepo.reserve` em cada uma, lançando `too_many_attempts`. O `reserve(email, ip, now)` do login passa a montar as três chaves e chamar `reserveCharges`. Exporte o tipo `Charge` pelo `throttle.ts` (reexporte do repo).

**Atenção:** o `cleanupExpired` usa a maior janela de `LIMITS` (1 h). As janelas do pedido também são de 1 h. Deixe um comentário no `cleanupExpired`: uma janela maior que 1 h em outra cobrança exige ajustar o cálculo.

## 2. `storeOriginGuard` e ADR-002

```ts
// Origem do POST público que grava (decisão 104, ADR-002).
export const storeOriginGuard = createMiddleware<AppEnv>(async (c, next) => { … });
```

Em `POST/PUT/PATCH/DELETE`, recusa com `403 forbidden` se:

- o `Content-Type` (antes do `;`, em minúsculas) não é `application/json`; ou
- o `Origin` falta, não é uma URL válida, ou o `hostname` dele é diferente do parâmetro `:host` da rota (`c.req.param('host')`, comparado em minúsculas).

A porta e o esquema do `Origin` não importam: no ambiente local, a loja roda em `http://forno-alto.loja.localhost:9002`, e o `:host` é `forno-alto.loja.localhost`. O `GET` passa direto. **Não** consulte o banco: o host inexistente vira `404` no service, pelo `resolvePublicTenant`.

A ADR-002 (`docs/decisions/ADR-002-post-publico-que-grava.md`), curta, com **Contexto**, **Decisão** e **Consequências**:

- Contexto: o primeiro `POST` público que grava; a regra do `originGuard` (lista fixa `ALLOWED_ORIGINS`) não serve a lojas com endereço por restaurante; a rota não usa cookie.
- Decisão: as três camadas da decisão 104. Origem igual ao host da loja; limite de 20 pedidos por hora por IP e de 10 por hora por telefone, no `auth_throttle`; chave de idempotência e token de acompanhamento gerados pela loja (decisão 114).
- Consequências: o `Origin` só barra outros sites num navegador. Um robô forja o header, e quem o segura é o limite. Um IP de operadora (CGNAT) compartilhado por muitos clientes pode bater nos 20 por hora: os limites são revistos antes do stage (spec 006, seção 16).

No `decisoes.md`, a coluna ADR da decisão 104 passa a apontar para o arquivo.

## 3. `outbox.append` com `notBefore`

```ts
async append(tx: TenantTx, event: OutboxEvent, clock: Clock, options: { notBefore?: Date } = {}): Promise<void>
```

`nextAttemptAt: options.notBefore ?? now`. O `occurredAt` continua `now`. A única chamada atual (`units.service.ts`) não muda.

## 4. Catálogos dentro da transação

```ts
// pizza-catalog.service.ts
/** O catálogo público lido no tx de quem chama (o pedido, spec 006, P2). */
export async function loadPublicPizzaCatalog(tx: TenantTx): Promise<PublicPizzaCatalog> {
  return toPublicCatalog(await repo.loadActiveCatalog(tx));
}
```

O `getPublicCatalog(host)` passa a usar `withTenant(…, loadPublicPizzaCatalog)`. O mesmo no produto: `loadPublicProductCatalog(tx)` com `repo.loadVisibleCatalog` e `toPublicProductCatalog`, e o `getPublicProductCatalog` usando a função nova. Os dois entram no `index.ts` do módulo. O esgotado continua pelo `now()` do banco, que, no `tx` do pedido, é o mesmo instante da conferência da loja aberta.

## 5. `orderingConditions` (unidades)

Arquivo novo, `apps/api/src/modules/units/units.ordering.ts`, exportado pelo `index.ts`:

```ts
export interface OrderingConditions {
  now: Date;                                            // now() do banco, no tx
  unit: { id: string; name: string; phone: string | null };
  open: boolean;                                        // D3 da 005: horário e sem pausa
  delivery: {
    mode: DeliveryMode;                                 // 'off' sem unit_settings
    feeCents: number | null;                            // só no fixed
    minutes: { min: number; max: number } | null;
  };
  neighborhoods: { id: string; name: string; feeCents: number }[];   // só os ativos
  pickup: { enabled: boolean; minutes: { min: number; max: number } | null };
  minOrderCents: number;
  payments: Record<PaymentMethod, boolean>;             // chaves do contrato: cash, pix, credit, debit, meal_voucher
  pix: { key: string; merchantName: string; merchantCity: string } | null;   // a chave já normalizada
  autoCancelMinutes: number | null;
}

/**
 * Trava a unidade para o pedido (decisão 105): o advisory lock das gravações de funcionamento
 * e, depois, o for update na linha da unidade, nesta ordem. Sem a unidade, null.
 * O fuso é lido pelo chamador, antes de abrir a transação (tenantTimeZone, tabela global).
 */
export async function orderingConditions(
  tx: TenantTx,
  unitId: string,
  timeZone: string,
): Promise<OrderingConditions | null>
```

- A ordem das travas é obrigatória: `lockUnitOperationRow` e depois `unitsRepo.findForUpdate`. Pausar só pega a linha; editar turnos e configurações só pega o advisory lock. Assim nenhum dos dois forma ciclo com o pedido.
- `open` sai do `openingState` com os turnos, o fuso, o `now` do banco e o `pausedUntil`, como o `statusOf` do `units.service.ts`. Reaproveite o que der, sem mudar o comportamento de quem já usa.
- **Sem `unit_settings`**, a unidade não vende: entrega `off`, retirada desligada, mínimo 0, todos os pagamentos `false`, Pix e prazo nulos.
- `PaymentMethod` vem de `@foodflow/contracts`. Os nomes do banco (`pay_meal_voucher`) viram `meal_voucher`.
- `autoCancelMinutes` lê a coluna direto da linha (`SettingsRow`), sem mexer no `SettingsValues`.

## Testes

| # | Arquivo | Caso | Esperado |
|---|---|---|---|
| B1 | `throttle.test.ts` (novo `describe`) | `reserveCharges` com duas chaves, uma já no limite | `429`, e a outra **não** foi cobrada |
| B2 | idem | Duas chaves abaixo do limite | As duas cobradas uma vez |
| B3 | `store-origin-guard.test.ts` (novo, com um `Hono` só com o middleware, uma rota `POST /x/:host` e o `onError` da API) | `Origin: http://forno-alto.loja.localhost:9002` e `:host` `forno-alto.loja.localhost` | Passa |
| B4 | idem | `Origin` de outro host · ausente · `"null"` · `Content-Type: text/plain` | `403` nos quatro |
| B5 | idem | `GET` sem `Origin` | Passa |
| B6 | `worker-loop.test.ts` (novo caso) | Evento com `notBefore` 10 min no futuro | O `runWorker` não o processa; com o relógio 10 min à frente, processa |
| B7 | `pizza-catalog.public.test.ts` ou novo | `loadPublicPizzaCatalog` num `withTenant` | Igual ao corpo do `GET /pizza/catalog` do mesmo tenant |
| B8 | `product-catalog.public.test.ts` ou novo | O mesmo para produtos | Igual ao `GET /products/catalog` |
| B9 | `units.ordering.test.ts` (novo) | Unidade aberta 24 h, do seed | `open: true`, entrega por bairro com os 3 bairros, os 5 pagamentos, Pix com a chave normalizada, `autoCancelMinutes: null` |
| B10 | idem | Unidade pausada · sem turno | `open: false` nos dois |
| B11 | idem | Sem `unit_settings` | Entrega `off`, retirada desligada, mínimo 0, pagamentos `false`, Pix nulo |
| B12 | idem | Um bairro inativo | Fora de `neighborhoods` |
| B13 | idem | `unitId` de outro tenant · inexistente | `null` nos dois |
| B14 | idem | `auto_cancel_minutes` 15 gravado direto na linha | `autoCancelMinutes: 15` |
| B15 | — | A ADR-002 existe, e o `decisoes.md` aponta para ela | Sim |

**Mais:**

- Os testes atuais passam **sem mudança**: os de login e de limite (`throttle*.test.ts`, `login.test.ts`), o outbox, os catálogos públicos e unidades.
- `npm run typecheck` e `npm run depcruise` verdes. O `orders` ainda não existe, então nenhum módulo importa as funções novas fora dos testes: é esperado.

## Fora do escopo

O módulo `orders`, a rota, o `app.ts` e o contrato: `pedidos/api-checkout`.

## Ao terminar

Relatório da etapa 5: B1 a B15, um a um. Commit local, sem push.
