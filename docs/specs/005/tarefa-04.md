# T04 — API do admin: turnos, configurações, bairros e prévia do Pix; seed

> Spec [005](../005-funcionamento-loja.md): seções 8 e 9.1, D1, D6 a D11, seção 12 · Depende de: T01, T02 e T03 · Modelo: Sonnet · **Revisão Opus: sim**
> O estado de "aberta" (pausar e retomar, `isOpen` calculado, loja pública) é da **T05**. Ver "Ajustes" no [README](README.md).

## Objetivo

O dono e o gerente passam a gravar, pela API, o horário, a entrega, os bairros, o pedido mínimo, os tempos e o pagamento de cada unidade, e a ver a prévia do "copia e cola" do Pix. O `dev:seed` grava o funcionamento de demonstração (seção 12).

Esta tarefa **não** muda o que já existe: o `isOpen`, o `open` e o `close` de Unidades continuam como estão até a T05.

## Onde mora

No módulo [`units`](../../../apps/api/src/modules/units/index.ts), em arquivos próprios:

```
apps/api/src/modules/units/units.operation.routes.ts
apps/api/src/modules/units/units.operation.service.ts
apps/api/src/modules/units/units.operation.repository.ts
apps/api/src/modules/units/units.operation.mapper.ts
apps/api/src/modules/units/units.operation.seed.ts       seedUnitOperation, DEMO_OPERATION
apps/api/src/modules/units/units.operation.lock.ts       trava por unidade
apps/api/src/modules/units/index.ts                      + registerUnitOperationRoutes, seed
apps/api/src/modules/units/__tests__/units.operation.test.ts
apps/api/src/modules/units/__tests__/units.operation.routes.test.ts      matriz e isolamento
apps/api/src/modules/units/__tests__/units.operation.seed.test.ts
apps/api/src/app.ts                                      + registerUnitOperationRoutes
apps/api/src/cli/dev-seed.ts                             + funcionamento (ver "Seed")
apps/api/package.json, apps/api/tsconfig.json            + @foodflow/opening-hours e @foodflow/pix
packages/contracts/src/operation.ts                      novo
packages/contracts/src/errors.ts                         + os 7 códigos da 9.4
packages/contracts/src/index.ts                          + export
packages/contracts/test/operation.test.ts                novo
docs/domains/unidades.md                                 novo
docs/specs/005/README.md                                 a tabela do plano, já ajustada pela condutora (não mexa)
```

## Contratos (`operation.ts`)

Use os helpers do `product.ts` (`text`, `timestamps`, `hasChanges`), copiados sem exportar, e o `ReorderInput` da 004 para a ordem dos bairros.

```ts
const minute = z.number().int().min(0).max(1439);
export const Shift = z.object({ weekday: z.number().int().min(0).max(6), opensAt: minute, closesAt: minute });
export const PutUnitShiftsInput = z.object({ shifts: z.array(Shift).max(21) });

const cents = (max: number) => z.number().int().min(0).max(max);
const Minutes = z.object({ min: z.number().int().min(1).max(300), max: z.number().int().min(1).max(300) })
  .refine((m) => m.min <= m.max, { message: 'O mínimo passa do máximo', path: ['min'] });
export const DeliveryMode = z.enum(['fixed', 'neighborhoods', 'off']);
export const PixKeyType = z.enum(['cpf', 'cnpj', 'email', 'phone', 'random']);
const Payments = z.object({ cash: z.boolean(), pix: z.boolean(), credit: z.boolean(), debit: z.boolean(), mealVoucher: z.boolean() });
const PixConfig = z.object({
  keyType: PixKeyType,
  key: z.string().trim().min(1).max(77),
  merchantName: text(25),
  merchantCity: text(15),
});

const SettingsFields = z.object({
  deliveryMode: DeliveryMode,
  deliveryFeeCents: cents(100_000).nullable(),
  pickupEnabled: z.boolean(),
  minOrderCents: cents(1_000_000),
  deliveryMinutes: Minutes.nullable(),
  pickupMinutes: Minutes.nullable(),
  payments: Payments,
  pix: PixConfig.nullable(),
});

/** version 0 = sem linha: entrega e retirada desligadas, nenhum pagamento, datas null. */
export const UnitSettings = SettingsFields.extend({
  version: z.number().int().min(0),
  createdAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime().nullable(),
});

/** As regras de forma vão no Zod (400); as que dependem do banco ou da spec com 422, no service. */
export const PutUnitSettingsInput = SettingsFields.extend({ version: inputVersionOrNew })
  .refine((s) => (s.deliveryMode === 'fixed') === (s.deliveryFeeCents !== null), {
    message: 'Taxa fixa só com o modo fixo', path: ['deliveryFeeCents'],
  })
  .refine((s) => s.deliveryMode === 'off' || s.deliveryMinutes !== null, {
    message: 'Informe o tempo de entrega', path: ['deliveryMinutes'],
  })
  .refine((s) => !s.pickupEnabled || s.pickupMinutes !== null, {
    message: 'Informe o tempo de retirada', path: ['pickupMinutes'],
  });

export const Neighborhood = z.object({
  id: z.uuid(), name: z.string(), feeCents: z.number().int(), sort: z.number().int(),
  active: z.boolean(), version: z.number().int().positive(), ...timestamps,
});
export const CreateNeighborhoodInput = z.object({ name: text(60), feeCents: cents(100_000) });
export const UpdateNeighborhoodInput = z.object({
  version: inputVersion, name: text(60).optional(), feeCents: cents(100_000).optional(), active: z.boolean().optional(),
}).refine(hasChanges, NOTHING_TO_CHANGE);

export const UnitOperation = z.object({
  shifts: z.array(Shift),                 // por (weekday, opensAt)
  settings: UnitSettings,
  neighborhoods: z.array(Neighborhood),   // por (sort, name), inativos inclusive
});

export const PixPreviewInput = z.object({ amountCents: z.number().int().min(1).max(1_000_000) });
export const PixPreviewResult = z.object({ payload: z.string() });

export const NeighborhoodIdParams = z.object({ unitId: z.uuid(), neighborhoodId: z.uuid() });
```

Exporte o `type` de cada um. O `OpeningStatus` e os campos públicos são da T05.

## Rotas (sob `/staff/units/:unitId`)

| Rota | Permissão | Sucesso | Regras |
|---|---|---|---|
| `GET /operation` | `units.read` | 200 `UnitOperation` | Unidade fora do escopo ou de outro tenant → `404` |
| `PUT /shifts` | `units.update` | 200 `Shift[]` | `shiftsError` do `opening-hours` → `422 shifts_invalid`, `details: [{ path: 'shifts', issue: <motivo> }]`. Apaga os turnos da unidade e grava os novos, na mesma transação |
| `PUT /settings` | `units.update` | 200 `UnitSettings` | Ordem das checagens: `version` (0 cria; senão, precisa bater, ou `409`) → D6 → D10 → D11. **D6:** sem entrega (`off`) e sem retirada → `422 no_fulfillment_mode`; modo `neighborhoods` sem nenhum bairro ativo → `422 no_fulfillment_mode`. **D10:** nenhum pagamento → `422 no_payment_method`. **D11:** com `payments.pix`, `pix` nulo ou `normalizePixKey` devolvendo `null` → `422 pix_key_invalid`. A chave é gravada **normalizada**. Sem Pix ligado, o `pix` pode vir preenchido e é gravado (o dono deixa pronto) |
| `POST /neighborhoods` | `units.update` | 201 `Neighborhood` | Nome repetido, sem acento e sem caixa, contando os inativos → `422 neighborhood_duplicated`. Até 300 por unidade → `422 catalog_limit_reached`. Nasce ativo, no fim da lista |
| `PATCH /neighborhoods/:neighborhoodId` | `units.update` | 200 | `version`. Nome repetido → `422 neighborhood_duplicated`. Desativar o último ativo com o modo `neighborhoods` → `422 no_fulfillment_mode` |
| `PUT /neighborhoods/order` | `units.update` | 200 `Neighborhood[]` | D10 da 004: conjunto exato, senão `422 order_mismatch`. Não sobe o `version` |
| `POST /pix-preview` | `units.update` | 200 `PixPreviewResult` | Usa a chave **gravada**. Sem `pix` gravado → `422 pix_not_configured`. `pixPayload({ key, merchantName, merchantCity, amountCents })`, sem `txid` |

**Escopo de unidade:** todas as rotas conferem o `inUnitScope(ctx, unitId)` antes de qualquer leitura ou gravação, como o `updateUnit`. Fora do escopo, `404`.

**Trava:** `lockUnitOperation(tx, unitId)` (advisory lock com a chave `unit-operation:<unitId>`, molde do `lockProductCatalog`) no começo de toda gravação de configuração, bairro ou turno. Ela protege a D6 contra desativar o último bairro ao mesmo tempo que se troca o modo.

**"Sem acento e sem caixa":** `name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()`, comparado no service com os bairros da unidade lidos depois da trava.

**Erros novos em `errors.ts`:** os 7 da seção 9.4, com estas mensagens:

| Código | Mensagem |
|---|---|
| `shifts_invalid` | "Os turnos se sobrepõem ou estão fora do formato" |
| `unit_not_in_shift` | "Só dá para pausar durante um turno" |
| `no_fulfillment_mode` | "Ligue a entrega ou a retirada" |
| `no_payment_method` | "Ligue pelo menos uma forma de pagamento" |
| `pix_key_invalid` | "Chave Pix inválida para o tipo escolhido" |
| `pix_not_configured` | "Cadastre a chave Pix antes" |
| `neighborhood_duplicated` | "Já existe um bairro com esse nome" |

O `unit_not_in_shift` é usado na T05.

## Seed

`DEMO_OPERATION` traz as duas linhas da seção 12 da spec. A chave Pix de teste do forno-alto é a aleatória `123e4567-e12b-12d1-a456-426655440000`, com o recebedor "Forno Alto" em "Sao Paulo". O forno-alto tem os turnos de 24 h (`opensAt = closesAt = 0`) nos 7 dias.

`seedUnitOperation(tx, unitId, seed)` não faz nada se a unidade já tem `unit_settings`, e devolve se gravou. O `dev-seed.ts` chama a função para a unidade de cada tenant, na criação e, como fez a 004-T03 com os produtos, também com o forno-alto já existente. A mensagem dos produtos ("só os produtos que faltavam foram gravados") passa a ser "O forno-alto já existe: só o que faltava foi gravado." quando grava produtos ou funcionamento.

## Critérios de aceite

Os critérios O1 a O6, O12, O14 (a parte do admin) e O15 estão na [seção 13.3 da spec](../005-funcionamento-loja.md).

**`units.operation.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| O1 | `PUT /shifts` com sex 18–22 e sex 21–23 | `422 shifts_invalid`, com `issue: 'overlap'` |
| O1b | `PUT /shifts` com almoço e jantar · depois com `[]` | `200` com os dois turnos · `200` com nenhum |
| O2 | `PUT /settings` com `off` e retirada desligada | `422 no_fulfillment_mode` |
| O2b | Modo `neighborhoods` sem bairro ativo | `422 no_fulfillment_mode` |
| O2c | Modo `fixed` sem taxa · `off` com taxa | `400` nos dois |
| O3 | Pix ligado com `pix: null` · com CPF `123.456.789-00` | `422 pix_key_invalid` nos dois |
| O3b | Pix com telefone `(11) 98765-4321` | `200`, com a chave gravada `+5511987654321` |
| O4 | Os 5 pagamentos desligados | `422 no_payment_method` |
| O5 | Bairros "Jardim" e depois "jardím" · e um "Centro" inativo e depois "centro" | `422 neighborhood_duplicated` nos dois |
| O6 | Modo `neighborhoods` com um bairro ativo: desativá-lo | `422 no_fulfillment_mode`. Com o modo `fixed`, aceita |
| O12 | `POST /pix-preview` com 100 centavos, depois de gravar a chave do seed | O `payload` é igual a `pixPayload` da mesma chave e valor, e termina num CRC que confere (`crc16` do corpo) |
| O12b | `POST /pix-preview` sem Pix gravado | `422 pix_not_configured` |
| O14 | `GET /operation` de uma unidade nova | `shifts: []`, `settings.version: 0`, entrega `off`, retirada desligada, pagamentos falsos, `neighborhoods: []` |
| P1 | `PUT /settings` com `version` 0 duas vezes | A segunda dá `409` |
| P2 | Reordenar bairros com um a menos | `422 order_mismatch`. Com o conjunto certo, `sort` = posição e `version` igual |
| P3 | 301º bairro (insira 300 no banco antes) | `422 catalog_limit_reached` |

**`units.operation.routes.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| O15 | Matriz papel × rota das 7 rotas, no molde do Z2, com "a matriz cobre todas as rotas de /staff/units" incluindo as novas | Owner e manager gravam. O atendente lê a unidade dele e recebe `403` ao gravar. A cozinha lê. O entregador recebe `403` |
| O9a | Atendente: `GET /operation` de uma unidade fora do escopo dele | `404` |
| I1 | Id de unidade de outro tenant em cada rota · bairro de outra unidade na URL | `404` |
| R1 | Sem cookie | `401` |

**`units.operation.seed.test.ts`:** o `seedUnitOperation` duas vezes não grava a segunda. O `devSeed` com o forno-alto existente e sem funcionamento grava nos dois tenants. O `GET /operation` do forno-alto mostra os 3 bairros, a retirada e os 5 pagamentos.

**Contratos (`operation.test.ts`):** `PutUnitShiftsInput` com 22 turnos é recusado. `Minutes` com mínimo maior que o máximo é recusado. `PutUnitSettingsInput` com `fixed` e sem taxa é recusado.

**Mais:**

- Todos os testes atuais passam sem mudança, **com uma exceção prevista**. No `units.routes.test.ts`, o teste "a matriz cobre todas as rotas de Unidades" filtra por `startsWith('/staff/units')` e pegaria as 7 rotas novas. O filtro passa a excluir as rotas cujo caminho termina em `/operation`, `/shifts`, `/settings`, `/neighborhoods`, `/neighborhoods/:neighborhoodId`, `/neighborhoods/order` ou `/pix-preview`, numa constante `OPERATION_SUFFIXES`. O teste novo do O15 usa o filtro complementar, e os dois juntos cobrem todas as rotas de `/staff/units`. Qualquer outra mudança de asserção: **pare e relate**.
- Esta tarefa não toca no `isOpen`, no `open` nem no `close`.
- `npm run e2e` verde (o seed mudou).
- `docs/domains/unidades.md`: o que existe de Unidades (spec 000) e, agora, o funcionamento gravado. Diga que o estado de "aberta" muda na T05.

## Fora do escopo

- Pausar e retomar, `isOpen` calculado, loja pública e o esgotado no fuso do restaurante: T05.
- Telas: T06 e T07.

## Ao terminar

Relatório da etapa 5, com:

- os critérios O1 a O6 (com os casos b e c), O9a, O12 (com O12b), O14, O15, P1 a P3, I1, R1, o seed e os contratos, um a um;
- a saída do e2e;
- qualquer desvio, com o motivo.

Commit local, sem push.
