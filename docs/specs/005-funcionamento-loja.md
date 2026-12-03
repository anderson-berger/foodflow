# Spec 005 — Funcionamento da loja

> Épico: Operação · Versão: v1 (03/12/2026) · Status: **aprovada; 005a a 005c entregues** (03/12/2026)
> Gabarito: Spec 000 (Unidades) e Spec 004. Tudo que esta spec não diz segue a 000. **Se divergirem, vale a 000**, exceto nas decisões novas da seção 2.
> Roteiro: [`ROADMAP.md`](../ROADMAP.md), Marco 1, item 3. Escopo do produto: [`produto-v1.md`](../produto-v1.md), 5.1 ("Funcionamento"), 5.2 ("Entrega", "Horários", "Pagamento", "Dados da loja"), H2 e H4.
> Três fatias: **005a** (modelo, horário e Pix puros, API), **005b** (admin), **005c** (loja). Tarefas em [`005/README.md`](005/README.md).

## 1. Objetivo

Cada unidade do restaurante passa a ter:

- **horário por dia da semana**, inclusive turnos que passam da meia-noite;
- **pausa na hora**, para o forno cheio;
- **entrega** com taxa fixa ou por bairro, e **retirada** no balcão;
- **pedido mínimo** e **tempo estimado**;
- **formas de pagamento:** dinheiro com troco, Pix pela chave, crédito, débito e vale-refeição.

A loja mostra se está aberta, quando abre ou fecha, quanto custa a entrega e quanto tempo leva. Fechada, o cliente navega e monta o carrinho, mas não finaliza. O checkout é da spec 006, que usa tudo o que esta spec grava.

## 2. Decisões novas que esta spec propõe

Aprovadas com a v1, em 03/12/2026: estão no `decisoes.md` como **Travada**.

| # | Proposta | Por quê, em uma linha |
|---|---|---|
| 92 | O funcionamento é **por unidade**: horário, pausa, entrega, bairros, retirada, pedido mínimo, tempo estimado e pagamento. A escolha de unidade pelo cliente, quando houver mais de uma, é da spec 006 | Segue a decisão 1 (o pedido pertence a uma unidade). Com uma unidade, como o piloto, o cliente não percebe |
| 93 | **Aberta = dentro do horário e sem pausa.** O botão atual de abrir e fechar (`units.toggle_open`) vira **pausar e retomar**. A pausa vale até alguém retomar ou até o fim do turno em que foi dada, o que vier primeiro. A coluna `is_open` deixa de ser lida e sai numa migration futura | Cobre o "forno cheio" do produto-v1 sem que o balcão precise lembrar de reabrir no dia seguinte |
| 94 | **O fuso é do restaurante** (`tenants.time_zone`), de uma lista fechada de fusos brasileiros, com `America/Sao_Paulo` como padrão. O admin da plataforma (spec 009) edita. O horário das unidades e o "esgotado hoje" (decisão 88) usam esse fuso | Um fuso por unidade complicaria o esgotado, que é do catálogo do tenant. Não há caso real de duas unidades em fusos diferentes |
| 95 | **Bairros numa lista fechada por unidade**, cada um com a sua taxa. O cliente escolhe da lista. Bairro fora da lista não é atendido. CEP e entrega por raio ficam para depois (decisão 74) | Sem serviço externo, e o restaurante controla exatamente onde entrega |
| 96 | **Pedido mínimo único por unidade**, sobre o subtotal dos itens, sem a taxa. Vale para entrega e retirada | É o que o piloto usa (R$ 20). Mínimo por bairro ou por modo fica para quando pedirem |
| 97 | O **"copia e cola" do Pix** (BR Code estático, padrão EMV do Banco Central, com o valor) é uma **função pura** num pacote novo, `packages/pix`. Nesta spec ela serve à prévia no admin; na 006, ao checkout. A chave Pix **não** sai no catálogo público: só no pedido | Sem gateway (H2 e decisão 73). A prévia mostra ao dono, antes da primeira venda, que a chave está certa |

**Ajuste de decisões anteriores:** a 88 dizia que a 005 trocaria o fuso fixo "pelo da loja". Pela 94, é o fuso do restaurante, que no piloto é o mesmo.

## 3. Glossário

| Termo | Significado |
|---|---|
| Turno | Um intervalo de abertura num dia da semana: 18:00–23:30. Até 3 por dia (almoço e jantar, por exemplo) |
| Turno que vira o dia | Fecha "antes" de abrir: 18:00–02:00 começa na sexta e termina às 02:00 de sábado |
| Pausa | Fechamento manual e temporário, dentro de um turno |
| Modo de entrega | `fixed` (uma taxa), `neighborhoods` (taxa por bairro) ou `off` (sem entrega) |
| Tempo estimado | Uma faixa em minutos, como "45–70 min", separada para entrega e para retirada |

## 4. Quem faz o quê

| Parte | Responsabilidade |
|---|---|
| **Dono e gerente** (`units.update`) | Configuram horário, entrega, bairros, retirada, mínimo, tempo e pagamento da unidade |
| **Atendente** (`units.toggle_open`, só das unidades dele) | Pausa e retoma a unidade |
| **API** | Guarda e valida (D1–D12), calcula se está aberta com o relógio do banco e no fuso do restaurante, e entrega à loja só o que é público |
| **`packages/opening-hours`** | Função pura: aberta agora, até quando, quando abre, quando acaba o turno |
| **`packages/pix`** | Função pura: monta o "copia e cola" e valida a chave |
| **`store-core` e loja** | Mostram o estado e as condições de entrega. Não decidem nada: a 006 recusa o pedido com a loja fechada |

## 5. Regras de domínio

| # | Regra |
|---|---|
| D1 | **Turnos:** de 0 a 3 por dia da semana (0 = domingo). `opens_at` e `closes_at` em minutos do dia (0–1439). `closes_at < opens_at` é um turno que vira o dia e termina no dia seguinte. **`closes_at = opens_at` é um turno de 24 horas.** Os turnos não se sobrepõem, contando a parte que passa da meia-noite sobre o dia seguinte (de sábado para domingo também) |
| D2 | **Sem nenhum turno, a unidade está sempre fechada.** Uma unidade nova nasce assim |
| D3 | **Aberta agora** (no fuso do restaurante, com o `now()` do banco): existe um turno que contém o instante, e a unidade não está pausada (D4). O fim do turno é exclusivo: 23:30 já está fechado |
| D4 | **Pausa:** `paused_until` recebe o fim do turno atual. Pausar fora de um turno é `422 unit_not_in_shift`. Retomar grava `null`. Passado o `paused_until`, a pausa acaba sozinha |
| D5 | **Próxima abertura:** o início do próximo turno depois do instante, procurando até 7 dias. Sem turno, `null`. Pausada, a próxima abertura é o fim da pausa, se o turno continuar depois dele |
| D6 | **Entrega:** modo `fixed` exige `delivery_fee_cents` (0–100.000). Modo `neighborhoods` exige pelo menos um bairro ativo. Modo `off` exige a retirada ligada. A unidade precisa aceitar pelo menos um dos dois (`422 no_fulfillment_mode`) |
| D7 | **Bairros:** nome de 1 a 60, taxa de 0 a 100.000, nome único por unidade (sem acento e sem caixa), até 200 por unidade (o limite do reordenar), ordenados por `sort`. Nunca são apagados, só desativados (molde da decisão 61) |
| D8 | **Pedido mínimo:** 0 a 1.000.000 centavos. 0 = sem mínimo |
| D9 | **Tempo estimado:** mínimo e máximo de 1 a 300 minutos, mínimo ≤ máximo. Um par para entrega e outro para retirada. Obrigatório para o modo que está ligado |
| D10 | **Pagamento:** dinheiro, Pix, crédito, débito e vale-refeição, cada um ligado ou desligado. Pelo menos um ligado (`422 no_payment_method`) |
| D11 | **Pix:** ligar o Pix exige a chave completa: tipo (`cpf`, `cnpj`, `email`, `phone`, `random`), a chave válida para o tipo, o nome do recebedor (1–25, sem acento no payload) e a cidade (1–15). Chave inválida é `422 pix_key_invalid` |
| D12 | **Público:** a loja recebe o estado, o horário da semana, a entrega (modo, taxa ou bairros com taxa, retirada), o mínimo, os tempos e **quais** formas de pagamento estão ligadas. Nunca a chave Pix |

## 6. Banco (005a, T01)

Uma migration, no molde das de catálogo (RLS forçado, FK composta, `version` no que o admin edita).

| Tabela ou coluna | O que é |
|---|---|
| `tenants.time_zone` | `text not null default 'America/Sao_Paulo'`, com check na lista: `America/Sao_Paulo`, `America/Manaus`, `America/Cuiaba`, `America/Campo_Grande`, `America/Porto_Velho`, `America/Boa_Vista`, `America/Rio_Branco`, `America/Belem`, `America/Fortaleza`, `America/Recife`, `America/Maceio`, `America/Bahia`, `America/Araguaina`, `America/Noronha` |
| `units.paused_until` | `timestamptz`, nulo = sem pausa |
| `unit_shifts` | `unit_id`, `weekday` (0–6), `opens_at` e `closes_at` (0–1439), sem check entre os dois (igual = 24 h). A D1 completa é do service. Sem `version`: a semana é gravada inteira de uma vez |
| `unit_settings` | PK `(tenant_id, unit_id)`. `delivery_mode`, `delivery_fee_cents`, `pickup_enabled`, `min_order_cents`, `delivery_minutes_min/max`, `pickup_minutes_min/max`, os 5 booleanos de pagamento, `pix_key_type`, `pix_key`, `pix_merchant_name`, `pix_merchant_city` e `version`. Sem linha: entrega desligada, retirada desligada e nenhum pagamento (a unidade não vende) |
| `unit_neighborhoods` | `unit_id`, `name`, `fee_cents`, `active`, `sort`, `version`. Índice único em `(tenant_id, unit_id, lower(unaccent(name)))`. Se o `unaccent` não estiver disponível, a unicidade fica só no service; a T01 decide e relata |

## 7. Funções puras (005a, T02 e T03)

### 7.1 `packages/opening-hours` (T02)

```ts
export interface Shift { weekday: number; opensAt: number; closesAt: number }   // minutos do dia
export interface OpeningState {
  open: boolean;
  /** Aberta: quando fecha (fim do turno ou da pausa, o que vier primeiro). */
  closesAt: Date | null;
  /** Fechada: quando abre de novo (D5); null se não há turno. */
  opensAt: Date | null;
  paused: boolean;
}
export function openingState(shifts: Shift[], timeZone: string, now: Date, pausedUntil: Date | null): OpeningState;
/** O fim do turno que contém now, ou null fora de turno (D4). */
export function currentShiftEnd(shifts: Shift[], timeZone: string, now: Date): Date | null;
/** D1: a primeira violação, ou null. */
export function shiftsError(shifts: Shift[]): 'too_many' | 'overlap' | 'invalid' | null;
```

O fuso é tratado com `Intl.DateTimeFormat`, como o `soldOutUntil` da 004, e tem testes com fusos de horário de verão, caso o Brasil volte a ter.

### 7.2 `packages/pix` (T03)

```ts
export type PixKeyType = 'cpf' | 'cnpj' | 'email' | 'phone' | 'random';
export function normalizePixKey(type: PixKeyType, key: string): string | null;   // null = inválida
export function pixPayload(input: {
  key: string;                        // já normalizada
  merchantName: string; merchantCity: string;
  amountCents?: number; txid?: string;   // sem valor, o campo 54 não sai; txid padrão '***'
}): string;   // EMV com CRC16-CCITT
```

Regras da chave: CPF e CNPJ com dígito verificador; telefone em `+55DDDNÚMERO`; e-mail em minúsculas; aleatória como UUID. O nome e a cidade saem sem acento, com a caixa como foi digitada, cortados no limite do padrão. O teste de referência é um payload conhecido, publicado pelo Banco Central, conferido byte a byte.

## 8. Contratos (005a)

Num arquivo novo, `packages/contracts/src/operation.ts`:

- `Shift`, `PutUnitShiftsInput` (`{ shifts: Shift[] }`, até 21 turnos);
- `UnitSettings` e `PutUnitSettingsInput` (com `version`; `0` cria);
- `Neighborhood`, `CreateNeighborhoodInput`, `UpdateNeighborhoodInput`, reordenar (`ReorderInput` da 004);
- `PixKeyType`, `PixPreviewInput` e `PixPreviewResult`;
- `OpeningStatus` (`{ open, paused, closesAt, opensAt }`, com ISO).

`PublicStore.units[]` ganha campos, sem tirar nenhum:

```ts
status: OpeningStatus,              // o isOpen atual continua, igual a status.open
week: Shift[],                      // para "Horários" na loja
delivery: {
  mode: 'fixed' | 'neighborhoods' | 'off',
  feeCents: number | null,          // só no fixed
  neighborhoods: { id, name, feeCents }[],   // só os ativos, no neighborhoods
  minutes: { min, max } | null,
},
pickup: { enabled: boolean, minutes: { min, max } | null },
minOrderCents: number,
payments: { cash, pix, credit, debit, mealVoucher },   // booleanos
```

`Unit` (admin) ganha `status: OpeningStatus` e `pausedUntil`.

## 9. API

### 9.1 Admin (005a, T04)

Todas ficam em `/staff/units/:unitId`. Pedem `units.read` para ler, `units.update` para gravar e `units.toggle_open` para pausar. O escopo de unidade é o da spec 000: o atendente só vê as unidades dele.

| Rota | O que faz |
|---|---|
| `GET /operation` | Turnos, configurações (`version: 0` sem linha), bairros (inativos inclusive) e o `status` |
| `PUT /shifts` | Substitui a semana inteira. D1 → `422 shifts_invalid`, com o motivo nos `details` |
| `PUT /settings` | D6, D8, D9, D10, D11. `version` como nas configurações da pizza |
| `POST /neighborhoods` · `PATCH /neighborhoods/:id` · `PUT /neighborhoods/order` | D7. Nome repetido → `422 neighborhood_duplicated`. Desativar o último bairro ativo com o modo `neighborhoods` → `422 no_fulfillment_mode` |
| `POST /pix-preview` | `{ amountCents }` → `{ payload }` com a chave gravada. Sem Pix configurado → `422 pix_not_configured` |
| `POST /open` e `POST /close` (já existem) | Passam a significar retomar e pausar (D4). O evento `unit.status_changed` continua saindo. O `close` fora de turno dá `422 unit_not_in_shift` |

### 9.2 Pública (005a, T05)

`GET /api/public/stores/by-host/:host` ganha os campos da seção 8. O `status` usa o `now()` do banco e o `tenants.time_zone`. O cache é de **10 s**, como hoje: na hora da virada, a loja pode levar até 10 s para mudar o estado. Isso é aceito, porque a 006 confere de novo no pedido.

### 9.3 Esgotado no fuso do restaurante (T04)

O `soldOutUntil` da 004-T06b recebe o fuso de `tenants.time_zone`, em vez do fixo. A assinatura ganha o parâmetro, e os testes B1 a B3 continuam valendo com `America/Sao_Paulo`.

### 9.4 Erros novos (todos `422`)

`shifts_invalid`, `unit_not_in_shift`, `no_fulfillment_mode`, `no_payment_method`, `pix_key_invalid`, `pix_not_configured` e `neighborhood_duplicated`.

## 10. Admin (005b, T06)

A página da unidade (`UnitFormPage`) ganha abas: **Dados** (a de hoje), **Horários**, **Entrega** e **Pagamento**.

- **Horários:** uma linha por dia da semana, com até 3 turnos ("+ turno" e lixeira). Mostra "vira o dia" quando o fechamento é antes da abertura. Um botão "Copiar para todos os dias" e um único "Salvar semana".
- **Entrega:**
  - o modo (Taxa fixa, Por bairro ou Sem entrega);
  - a taxa fixa ou a lista de bairros (nome, taxa, ativo e setas, cada linha com o seu Salvar);
  - a retirada;
  - o pedido mínimo;
  - os dois tempos estimados.
- **Pagamento:** os 5 interruptores. Com o Pix ligado, aparecem o tipo de chave, a chave, o nome e a cidade, e a prévia "Como o cliente vai ver" (o `copia e cola` de R$ 1,00, com o botão de copiar, para o dono testar no app do banco).
- **Lista de unidades:** o botão de abrir e fechar vira **Pausar** / **Retomar**, e o estado mostra "Aberta até 23:30", "Pausada até 23:30" ou "Fechada · abre sexta 18:00".

As regras das telas ficam em `.ts` testáveis (`shifts-form.ts` e `delivery-form.ts`), e as telas são conferidas à mão.

## 11. Loja (005c, T07)

- **Cabeçalho:** "Aberta · fecha às 23:30", "Pausada · volta às 21:10" ou "Fechada · abre hoje às 18:00" (ou "abre sexta às 18:00"). Sem turno: "Fechada".
- **Barra de condições**, abaixo do cabeçalho:
  - "Entrega R$ 5,00" ou "Entrega a partir de R$ 3,00" (por bairro);
  - "45–70 min";
  - "Pedido mínimo R$ 20,00";
  - "Retirada no balcão", quando ligada;
  - um link "Horários e pagamento", que abre um diálogo com a semana e as formas aceitas.
- **Loja fechada:** um aviso no topo ("Estamos fechados. Você pode montar seu pedido e finalizar quando abrirmos."). O cardápio, o montador e o carrinho funcionam.
- **Com várias unidades:** a loja mostra a primeira aberta, ou a primeira, se todas estiverem fechadas. A escolha é da 006 (decisão 92).
- **`store-core`:** `storeStatus(store)`, `deliverySummary(unit)` e os textos, em funções puras testadas. O relógio da loja **não** recalcula o estado: ele vem da API, e a página recarrega a loja a cada 60 s enquanto está aberta.

## 12. Seed (T05)

| Tenant | Turnos | Entrega | Pagamento |
|---|---|---|---|
| forno-alto | Todos os dias, 24 h (`00:00`–`00:00`): a demonstração fica sempre aberta | Por bairro: Centro R$ 3,00, Jardim R$ 6,00, Vila Nova R$ 9,00. Retirada ligada. Mínimo R$ 20,00. Entrega 45–70 min, retirada 20–30 min | Os 5 ligados. Pix com chave aleatória de teste |
| nonna-verde | Terça a domingo, 18:00–23:30 (a demonstração mostra "fechada" fora disso) | Taxa fixa R$ 7,00, retirada desligada, sem mínimo, 40–60 min | Dinheiro, crédito e débito |

O seed só grava em unidade sem `unit_settings`, como a 004 fez com os produtos.

## 13. Critérios de aceite

### 13.1 Horário (T02)

| # | Caso | Esperado |
|---|---|---|
| H1 | Sexta 20:00 com o turno sexta 18:00–23:30 | Aberta, fecha 23:30 |
| H2 | Sexta 23:30 em ponto | Fechada (o fim é exclusivo) |
| H3 | Sábado 01:00 com o turno sexta 18:00–02:00 | Aberta, fecha sábado 02:00 |
| H4 | Segunda 10:00, só com turnos de terça | Fechada, abre terça no horário |
| H5 | Sem turnos | Fechada, `opensAt` `null` |
| H6 | Aberta e com `pausedUntil` no futuro | Fechada, `paused`, `opensAt` = fim da pausa |
| H7 | `pausedUntil` no passado | Aberta |
| H8 | Dois turnos que se sobrepõem · um turno de sexta que vira o dia sobre um turno de sábado 01:00 · 4 turnos num dia | `overlap` · `overlap` · `too_many` |
| H9 | `currentShiftEnd` fora de turno | `null` |
| H10 | Fuso `America/Manaus` (UTC−4) | Os mesmos casos, deslocados uma hora em relação a São Paulo |
| H11 | Almoço 11:00–14:00 e jantar 18:00–23:00, às 15:00 | Fechada, abre às 18:00 do mesmo dia |
| H12 | Turno de 24 h (abre = fecha) todos os dias, às 23:59 | Aberta. Os 7 turnos não se sobrepõem |

### 13.2 Pix (T03)

| # | Caso | Esperado |
|---|---|---|
| X1 | O exemplo do manual do Banco Central (chave aleatória `123e4567-e12b-12d1-a456-426655440000`, "Fulano de Tal", "BRASILIA", sem valor) | `00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D` |
| X2 | CPF com dígito errado · CNPJ válido · telefone `(11) 98765-4321` · e-mail com maiúsculas · UUID | `null` · normalizado · `+5511987654321` · minúsculas · aceito |
| X3 | Nome com acento e 30 letras | Sem acento, 25 letras |
| X4 | `amountCents` 4990 | Campo 54 com `49.90` |

### 13.3 API (T04 e T05)

| # | Caso | Esperado |
|---|---|---|
| O1 | `PUT /shifts` com sobreposição | `422 shifts_invalid`, com o motivo |
| O2 | `PUT /settings` com o modo `off` e a retirada desligada | `422 no_fulfillment_mode` |
| O3 | Pix ligado sem chave · com CPF inválido | `422 pix_key_invalid` nos dois |
| O4 | Nenhuma forma de pagamento | `422 no_payment_method` |
| O5 | Bairro com nome repetido ("Jardim" e "jardim") | `422 neighborhood_duplicated` |
| O6 | Desativar o último bairro ativo no modo `neighborhoods` | `422 no_fulfillment_mode` |
| O7 | `POST /close` dentro de um turno · fora de turno | `paused_until` = fim do turno · `422 unit_not_in_shift` |
| O8 | `POST /open` com pausa | `paused_until` nulo e loja aberta |
| O9 | Atendente pausa a unidade dele · a de outra unidade · grava horário | `200` · `404` · `403` |
| O10 | Catálogo público com `paused_until` no passado | Aberta |
| O11 | Público | Sem `pixKey` em lugar nenhum do JSON, só os booleanos de pagamento |
| O12 | `POST /pix-preview` com a chave do seed | O `payload` passa no `pixPayload` com o mesmo resultado, e o CRC confere |
| O13 | Tenant com `time_zone` `America/Manaus` | Status calculado nesse fuso. O esgotado `next_day` volta às 05:00 de Manaus |
| O14 | Unidade sem `unit_settings` | Público com entrega `off`, retirada desligada e nenhum pagamento. O admin mostra `version: 0` |
| O15 | Matriz papel × rota das rotas novas, no molde do Z2 | Owner e manager configuram, o atendente só pausa, e a cozinha e o entregador só leem, ou nada, conforme o `ROLE_PERMISSIONS` atual |

### 13.4 Admin e loja (T06 e T07)

| # | Caso | Esperado |
|---|---|---|
| M1 | `shifts-form`: "Copiar para todos os dias" | 7 dias iguais |
| M2 | `shifts-form`: 18:00–02:00 | Marcado "vira o dia" e válido |
| M3 | `delivery-form`: modo por bairro sem bairro | Mensagem antes de enviar |
| L1 | Cabeçalho com cada estado (aberta, pausada, fechada abrindo hoje, fechada abrindo noutro dia, sem turno) | Os 5 textos da seção 11 |
| L2 | Barra de condições: fixa · por bairro · retirada só | "Entrega R$ 7,00" · "Entrega a partir de R$ 3,00" · "Retirada no balcão" |
| L3 | Loja fechada | O aviso aparece, e o montador e o "Adicionar" funcionam |
| L4 | Diálogo "Horários e pagamento" | A semana em ordem a partir de hoje, os turnos que viram o dia, e as formas aceitas por extenso |
| E6 | E2E: o forno-alto mostra "Aberta" e "Entrega a partir de R$ 3,00". O nonna-verde, num horário fixado pelo teste, mostra "Fechada", e uma pizza ainda vai ao carrinho | Verde. O relógio do e2e é fixado pela API de testes ou o caso usa uma unidade sem turno (a T07 decide e relata) |

### 13.5 A 005 termina quando

- H, X, O, M, L e E6 passam.
- O e2e do montador e o E5 da 004 passam sem mudança.
- O `docs/domains/unidades.md`, novo, descreve o funcionamento.
- O roteiro manual está no guia de demonstração: configurar um bairro, pausar e retomar, ver a prévia do Pix e pagar R$ 1,00 no app do banco.

## 14. Para a spec 006

- O checkout recusa o pedido com a loja fechada (D3), abaixo do mínimo (D8), com um bairro fora da lista (D7) ou com uma forma de pagamento desligada (D10).
- A taxa vem do modo e do bairro escolhido.
- O Pix usa o `pixPayload` com o valor do pedido.
- O pedido grava um retrato da taxa, do tempo estimado e da forma de pagamento (decisão 14).

## 15. Fora do escopo

- Pedido agendado (resposta de 03/12/2026).
- Escolha de unidade pelo cliente: spec 006.
- CEP, mapa e entrega por raio (decisão 74).
- Feriados e exceções de data: só a semana fixa. Num feriado, o balcão pausa.
- Frete grátis acima de um valor: spec 008 (cupons e promoções).
- Gateway e confirmação automática do Pix (H2).
- Editar o `time_zone`: spec 009.

## 16. Em aberto

- **H1 (Consumer):** não afeta esta spec.
- **Unidade com dois endereços de retirada:** não existe. A retirada é no endereço da unidade.
