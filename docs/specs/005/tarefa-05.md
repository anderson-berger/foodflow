# T05 — Estado de "aberta": pausar e retomar, loja pública e esgotado no fuso

> Spec [005](../005-funcionamento-loja.md): D2 a D5, D12, seções 8, 9.1 (open e close), 9.2 e 9.3, decisões 93 e 94 · Depende de: T04 · Modelo: Sonnet · **Revisão Opus: sim**

## Objetivo

A unidade passa a estar aberta **pelo horário e sem pausa**, e não mais pela coluna `is_open`:

- o `open` e o `close` de Unidades viram **retomar** e **pausar** (decisão 93);
- o `Unit` e o `PublicStore` ganham o estado calculado;
- a loja pública passa a receber a entrega, a retirada, o mínimo, os tempos e as formas de pagamento (D12);
- o esgotado `next_day` passa a usar o fuso do restaurante (decisão 94).

É a tarefa que muda testes antigos de Unidades. A lista exata está em "Testes que mudam".

## Arquivos

```
packages/contracts/src/operation.ts       + OpeningStatus e os campos públicos
packages/contracts/src/units.ts           Unit e PublicStore com os campos novos
apps/api/src/modules/units/units.service.ts        open/close = retomar/pausar; status
apps/api/src/modules/units/units.repository.ts     setPausedUntil; leitura do fuso e do now()
apps/api/src/modules/units/units.mapper.ts         toUnit e toPublicUnit com o estado
apps/api/src/modules/units/units.operation.*       GET /operation devolve também o status
apps/api/src/modules/catalog-availability/sold-out-until.ts    + parâmetro timeZone
apps/api/src/modules/catalog-availability/catalog-availability.service.ts   passa o fuso do tenant
apps/api/src/modules/units/__tests__/units.status.test.ts     novo
(os testes e fixtures listados em "Testes que mudam")
docs/domains/unidades.md                  o estado, a pausa e a loja pública
```

## Contratos

```ts
// operation.ts
export const OpeningStatus = z.object({
  open: z.boolean(),
  paused: z.boolean(),
  closesAt: z.iso.datetime().nullable(),   // aberta: quando fecha
  opensAt: z.iso.datetime().nullable(),    // fechada: quando abre; null sem turno
});

const PublicMinutes = z.object({ min: z.number().int(), max: z.number().int() });
export const PublicUnitOperation = z.object({
  status: OpeningStatus,
  week: z.array(Shift),
  delivery: z.object({
    mode: DeliveryMode,
    feeCents: z.number().int().nullable(),             // só no fixed
    neighborhoods: z.array(z.object({ id: z.uuid(), name: z.string(), feeCents: z.number().int() })),
    minutes: PublicMinutes.nullable(),
  }),
  pickup: z.object({ enabled: z.boolean(), minutes: PublicMinutes.nullable() }),
  minOrderCents: z.number().int(),
  payments: z.object({ cash: z.boolean(), pix: z.boolean(), credit: z.boolean(), debit: z.boolean(), mealVoucher: z.boolean() }),
});
```

- **`units.ts`:**
  - o `Unit` ganha `status: OpeningStatus` e `pausedUntil: z.iso.datetime().nullable()`. O `isOpen` continua, sempre igual a `status.open`;
  - o `PublicStore.units[]` passa a ser o pick de hoje **mais** os campos de `PublicUnitOperation`. Para evitar o import circular, o `PublicUnitOperation` pode morar no `units.ts`; decida e relate.
- **`UnitOperation`** (o `GET /operation` da T04) ganha `status: OpeningStatus`.

## O estado (D3, D5)

- **Entrada:** os turnos da unidade, o `tenants.time_zone`, o `now()` do banco (`select now()` na transação, como no esgotado) e o `paused_until`.
- **Conta:** o `openingState` do `@foodflow/opening-hours`. O mapper converte as datas para ISO.
- **Leitura do fuso:** o `tenants` é global, sem RLS. Leia o fuso num repositório de plataforma (`tenantsRepo.findById` já existe e pode ganhar o campo) **antes** do `withTenant`, como o `resolvePublicTenant` faz. No admin, o `ctx.tenantId` dá o tenant.
- **Nunca** use o `ctx.clock` para o estado: o relógio é o do banco (ajuste 2 da 004).

**A coluna `is_open` deixa de ser lida e escrita.** Ela fica no banco, com o default, até uma migration futura (decisão 93).

## Pausar e retomar

O molde é o `setUnitOpen` de hoje: trava a linha (`findForUpdate`), confere o escopo e grava um evento **só quando o estado muda**.

| Rota | Comportamento |
|---|---|
| `POST /staff/units/:unitId/close` (**pausar**) | Lê os turnos, o fuso e o `now()`. `currentShiftEnd` `null` → `422 unit_not_in_shift`. Já pausada (`paused_until > now()`) → devolve a unidade, sem gravar nem gerar evento. Senão, grava `paused_until = fim do turno`, mais o evento |
| `POST /staff/units/:unitId/open` (**retomar**) | Pausada → grava `paused_until = null`, mais o evento. Sem pausa → devolve a unidade, sem gravar nem gerar evento |

O evento continua `unit.status_changed`, com o mesmo payload `{ unitId, isOpen, changedBy }`, e o `isOpen` é o `status.open` **depois** da mudança.

## Loja pública (D12)

O `getPublicStore` lê, por unidade, os turnos, o `unit_settings` e os bairros **ativos**, e devolve os campos novos:

- **Unidade sem `unit_settings`:** entrega `off`, sem taxa e sem bairros, retirada desligada, mínimo 0 e os pagamentos falsos (O14);
- **`delivery.feeCents`:** só no modo `fixed`;
- **`delivery.neighborhoods`:** só no modo `neighborhoods`, com os ativos por `(sort, name)`;
- **`minutes`:** `null` no modo desligado;
- **chave Pix:** nunca (O11).

O cache continua 10 s.

## Esgotado no fuso do restaurante (9.3)

```ts
export function soldOutUntil(now: Date, mode: SoldOutMode, timeZone: string): Date | null
```

O `ZONE` fixo sai: o `offsetMinutes` passa a receber o fuso. O `setAvailability` lê o `tenants.time_zone` (pela mesma função de plataforma do estado) e o passa.

## Limite de bairros (ajuste da T04)

O `ReorderInput` da 004 aceita até 200 ids, e a T04 deixou até 300 bairros por unidade: acima de 200, a ordem não poderia ser gravada. O limite de bairros passa a **200** (no service da T04 e na D7 da spec, que a condutora já ajustou). O teste P3 da T04 passa a inserir 200 e a esperar o `catalog_limit_reached` no 201º.

## Testes que mudam

Só estes podem mudar de asserção, e só no que está descrito. Para ter uma unidade "aberta" num teste, grave um turno de 24 h (`opens_at = closes_at = 0`) nos 7 dias, com um insert direto em `unit_shifts`. Crie um helper `openAllWeek(tenantId, unitId)` nos fixtures de Unidades.

1. **Objetos esperados de `Unit`** (`units.service.test.ts` "nasce fechada…" e `units.routes.test.ts` U1): ganham `status` (fechada, sem turno: `{ open: false, paused: false, closesAt: null, opensAt: null }`) e `pausedUntil: null`.
2. **`units.service.test.ts`**, "só gera evento quando o estado muda", "marca a requisição só quando gravou evento" e "um update com a version lida antes do open passa":
   - a unidade ganha o `openAllWeek`;
   - a sequência vira pausar, pausar de novo (sem evento), retomar, retomar de novo (sem evento);
   - os `isOpen` esperados são `false` depois de pausar e `true` depois de retomar.
3. **`units.concurrency.test.ts`**, "gera um único evento": a unidade ganha o `openAllWeek`, as chamadas em paralelo são de **pausar**, e todas devolvem `isOpen: false`, com um evento só.
4. **`units.isolation.test.ts`**, U5: o caso "aberta: true" passa a ser "pausada: true". A unidade de A ganha o `openAllWeek` e é pausada pelo dono de A antes. A asserção (tudo `404` e nada muda em A) é a mesma.
5. **`platform/outbox/__tests__/sweep.test.ts`**: a unidade ganha o `openAllWeek`, a chamada passa a ser o `close`, e a resposta esperada é `isOpen: false`. O resto do teste (o evento pendente e o sweep) não muda.
6. **`units.public.test.ts`**:
   - o primeiro teste deixa de gravar `isOpen: true` no banco e passa a usar o `openAllWeek` na unidade que deve aparecer aberta;
   - o teste de chaves ganha os campos novos;
   - os objetos esperados ganham os campos novos, com os valores de unidade sem configuração.
7. **`units.operation.test.ts`**, P3: 300 → 200 bairros inseridos, e o 201º recusado.
8. **`sold-out-until.test.ts`**: as chamadas ganham `'America/Sao_Paulo'`. Os valores esperados não mudam.
9. **Fixtures** que o `typecheck` apontar, com os campos novos e valores neutros (fechada, sem turno, sem configuração):
   - o `store` do `StorePage.test.ts` e dos outros testes de tela da loja;
   - o `FORNO_ALTO_STORE` do `store-core/testing`;
   - o `unit()` dos fixtures do admin;
   - o `endpoints.test.ts` do `api-client`.
   
   Nenhuma asserção muda por causa deles.

Se outro teste precisar mudar de asserção, **pare e relate**.

## Critérios de aceite

Os critérios O7 a O11, O13 e O14 (a parte pública) estão na [seção 13.3 da spec](../005-funcionamento-loja.md). Ficam em `units.status.test.ts`, salvo indicação:

| # | Caso | Esperado |
|---|---|---|
| O7 | `close` numa unidade com 24 h · numa unidade sem turno | `paused_until` = fim do turno (a meia-noite local do dia seguinte), `isOpen: false`, `status.paused` · `422 unit_not_in_shift` |
| O8 | `open` numa unidade pausada | `paused_until` nulo, `isOpen: true` |
| O9 | Atendente pausa a unidade dele · a de outra unidade | `200` · `404` |
| O10 | `paused_until` no passado (por `UPDATE`) | Aberta no admin e na loja pública |
| O11 | `GET` público de uma unidade com Pix configurado | O JSON bruto não tem `pix`, `pixKey`, `key` nem `merchantName` em lugar nenhum. Os pagamentos vêm só como booleanos |
| O13 | Tenant com `time_zone` `America/Manaus` e um turno sex 18:00–23:30 | O `status` é calculado nesse fuso (use um turno que contenha o `now()` real em Manaus e outro que não contenha, calculados no teste a partir do `now()` do banco). Num teste à parte, `soldOutUntil(now, 'next_day', 'America/Manaus')` dá 09:00Z |
| O14 | Público de uma unidade sem configuração | Entrega `off`, retirada desligada, mínimo 0, pagamentos falsos, `week: []`, `status.open` falso |
| S1 | Público do forno-alto do seed | Aberta, entrega por bairro com os 3 bairros, retirada 20–30, mínimo 2000, os 5 pagamentos |
| S2 | `GET /operation` | Traz o `status`, igual ao do `GET /staff/units/:id` |

**Mais:**

- `npm run e2e` verde. O forno-alto continua "Aberta agora" na loja, porque o seed tem 24 h.
- O `docs/domains/unidades.md` explica:
  - o estado e a pausa;
  - o fim da `is_open`;
  - o relógio do banco e o fuso do restaurante;
  - o que a loja pública recebe e o que não recebe (a chave Pix).

## Fora do escopo

- Telas do admin e da loja: T06 e T07.
- Remover a coluna `is_open`: uma migration futura.

## Ao terminar

Relatório da etapa 5, com:

- os critérios O7 a O11, O13, O14, S1 e S2, um a um;
- cada teste que mudou, com o antes e o depois, na ordem da lista acima;
- a saída do e2e;
- onde ficou o `PublicUnitOperation`;
- qualquer desvio, com o motivo.

Commit local, sem push.
