# T06 — Admin: Horários, Entrega e Pagamento; Pausar e Retomar

> Spec [005](../005-funcionamento-loja.md): seção 10, D1, D4, D6 a D11 · Depende de: T05 · Modelo: Sonnet · Revisão Opus: não
> Pode correr em paralelo com a T07: só mexe no admin, no `api-client` e no e2e E1. Só uma das duas roda o e2e por vez (ver o prompt da condutora).

## Objetivo

O dono e o gerente configuram o funcionamento de cada unidade pelo admin. O balcão pausa e retoma na lista de unidades. A prévia do Pix mostra o "copia e cola" de R$ 1,00, para o dono testar no app do banco.

## Arquivos

```
packages/api-client/src/units-operation.ts      novo: as 7 rotas da T04
packages/api-client/src/index.ts                + export
packages/api-client/__tests__/endpoints.test.ts + os 7 endpoints
apps/admin/src/modules/units/shifts-form.ts     novo
apps/admin/src/modules/units/settings-form.ts   novo: entrega, retirada, mínimo, tempos, pagamento, Pix
apps/admin/src/modules/units/unit-status.ts     novo: o texto do estado
apps/admin/src/modules/units/useUnitOperation.ts   novo: estado da página (molde do usePizzaCatalog)
apps/admin/src/modules/units/useUnits.ts        setOpen vira pause/resume
apps/admin/src/modules/units/pages/UnitFormPage.vue   abas (só ao editar)
apps/admin/src/modules/units/tabs/ShiftsTab.vue, DeliveryTab.vue, PaymentTab.vue   novos
apps/admin/src/modules/units/pages/UnitsListPage.vue  estado e Pausar/Retomar
apps/admin/src/__tests__/api-mock.ts            + nomes novos
apps/admin/src/__tests__/unit-operation.test.ts novo
apps/admin/src/__tests__/units.test.ts          (ver "Testes que mudam")
e2e/tests/smoke.spec.ts                         E1 volta a abrir a unidade, pelo horário
docs/domains/unidades.md                        + telas do admin
```

## Regras testáveis

**`shifts-form.ts`:**

```ts
export interface ShiftRow { opens: string; closes: string }        // "18:00"
export type WeekForm = ShiftRow[][];                                // índice 0 = domingo
export function toWeekForm(shifts: Shift[]): WeekForm;
export function toShifts(week: WeekForm): Shift[] | string;         // string = mensagem de erro
export function copyToAllDays(week: WeekForm, day: number): WeekForm;
export function crossesMidnight(row: ShiftRow): boolean;            // fecha antes de abrir
export function isAllDay(row: ShiftRow): boolean;                   // abre = fecha
```

- Hora inválida: "Hora inválida em <dia>".
- Mais de 3 turnos: "No máximo 3 turnos por dia".
- `shiftsError` do `@foodflow/opening-hours` com `overlap`: "Turnos sobrepostos". O admin pode importar o pacote, que é puro.

**`settings-form.ts`:** `toSettingsForm(settings)`, `settingsFormError(form, activeNeighborhoods)` e `toPutSettings(form, version)`. As mensagens:

| Situação | Mensagem |
|---|---|
| Modo por bairro sem bairro ativo | "Cadastre um bairro antes" |
| Sem entrega e sem retirada | "Ligue a entrega ou a retirada" |
| Tempo faltando ou mínimo maior que o máximo | "Tempo de entrega inválido" (ou "de retirada") |
| Nenhum pagamento | "Ligue pelo menos uma forma de pagamento" |
| Pix sem chave, nome ou cidade | "Preencha a chave Pix" |

O dinheiro usa o `parseReais`/`formatReais` de `pizza-catalog/money.ts`.

**`unit-status.ts`:** `unitStatusText(status: OpeningStatus, now: Date): string`, com a hora local do navegador. Os textos:

- "Aberta até 23:30";
- "Pausada até 21:10";
- "Fechada · abre hoje às 18:00";
- "Fechada · abre amanhã às 18:00";
- "Fechada · abre sexta às 18:00";
- "Fechada · sem horário".

## Telas

- **`UnitFormPage`:** ao **editar**, abas com a escolhida em `?aba=`: Dados (o formulário de hoje), Horários, Entrega e Pagamento. Criar continua só com os dados.
- **Horários:**
  - uma linha por dia, de domingo a sábado, com até 3 turnos (abre, fecha, lixeira) e "+ turno";
  - o selo "vira o dia" ou "24 horas";
  - "Copiar para todos os dias" em cada dia e um "Salvar semana" no fim, que chama o `putUnitShifts`.
- **Entrega:**
  - o modo (rádio), a taxa fixa ou a tabela de bairros;
  - os bairros com nome, taxa, ativo, Salvar e setas, mais uma linha para criar;
  - a retirada, o mínimo, os dois tempos;
  - "Salvar" grava as configurações inteiras (`putUnitSettings`, com o que está na aba Pagamento também).
- **Pagamento:**
  - os 5 interruptores;
  - com o Pix ligado: o tipo de chave, a chave, o nome e a cidade;
  - "Salvar";
  - "Gerar prévia de R$ 1,00", que chama o `pixPreview` e mostra o payload num campo só leitura, com o botão "Copiar".
- **`UnitsListPage`:** o interruptor "Aberta" sai. Cada unidade mostra o `unitStatusText` e um botão:
  - "Pausar", com a unidade aberta;
  - "Retomar", com ela pausada;
  - nenhum, fechada pelo horário.
  
  Quem não tem `units.toggle_open` só vê o texto. Um `422 unit_not_in_shift` mostra a mensagem do `ERRORS`.

## Testes que mudam

1. `apps/admin/src/__tests__/units.test.ts`, o bloco "interruptor Aberta/Fechada": vira "Pausar e Retomar". Os mesmos três comportamentos (a chamada certa, uma só, e a volta ao estado anterior se a chamada falhar), com `pause`/`resume` no lugar de `setOpen`.
2. `e2e/tests/smoke.spec.ts`, E1: depois de criar "Centro", o dono abre a unidade, vai em Horários, põe um turno 00:00–00:00 no domingo, toca "Copiar para todos os dias" e "Salvar semana". A loja passa a mostrar "Centro · Aberta agora" (o texto da lista de unidades da loja de hoje). O título volta a ser "E1: criar e abrir uma unidade no admin e vê-la na loja".

Fixtures e o `api-mock` só ganham campos ou nomes. Outra mudança de asserção: **pare e relate**.

## Critérios de aceite

No `unit-operation.test.ts`:

| # | Caso | Esperado |
|---|---|---|
| M1 | `copyToAllDays` do domingo com 2 turnos | 7 dias iguais |
| M2 | `toShifts` com 18:00–02:00 · `crossesMidnight` | Válido · `true` |
| M3 | `settingsFormError` no modo por bairro sem bairro ativo | "Cadastre um bairro antes" |
| M4 | `toShifts` com "25:00" · com 4 turnos · com sobreposição | As três mensagens |
| M5 | `toPutSettings` com taxa "5,00" no modo fixo | `deliveryFeeCents` 500. Nos outros modos, `null` |
| M6 | `unitStatusText` nos 6 casos | Os 6 textos |
| M7 | `useUnitOperation.save` com `409` | Recarrega e mostra a `CONFLICT_MESSAGE` |
| M8 | Pausar e retomar no `useUnits` | O texto e o botão trocam pelo que a API devolveu |

**Mais:**

- `npm run e2e` verde, com o E1 novo.
- Conferência à mão, que você pode fazer se as portas estiverem livres; relate. Como dono:
  1. configurar o nonna-verde com um bairro;
  2. pausar o forno-alto e retomar;
  3. gerar a prévia do Pix e conferir que o payload termina num CRC de 4 caracteres.

## Fora do escopo

- QR code da prévia: só o "copia e cola".
- Editar o fuso: spec 009.

## Ao terminar

Relatório da etapa 5: M1 a M8, um a um, os dois testes que mudaram (com o antes e o depois), a saída do e2e e qualquer desvio, com o motivo. Commit local, sem push.
