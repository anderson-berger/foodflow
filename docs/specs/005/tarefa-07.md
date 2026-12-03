# T07 — Loja: estado, condições, aviso de fechada; e2e E6; aceite da 005

> Spec [005](../005-funcionamento-loja.md): seções 11 e 13.5, D12 · Depende de: T05 · Modelo: Sonnet · **Revisão Opus: sim**
> Pode correr em paralelo com a T06. Só uma das duas roda o e2e por vez (ver o prompt da condutora).

## Objetivo

O cliente vê na loja:

- se está aberta, até quando ou quando abre;
- a taxa de entrega e o tempo;
- o pedido mínimo e a retirada;
- num diálogo, os horários e as formas de pagamento.

Fechada, a loja avisa, mas o cardápio, o montador e o carrinho continuam funcionando. É a última tarefa da 005, então inclui o aceite.

## Arquivos

```
packages/store-core/src/operation/status-text.ts     novo: statusText, primaryUnit
packages/store-core/src/operation/conditions.ts      novo: deliverySummary, paymentNames, weekRows
packages/store-core/src/storefront/storefront.ts     + reloadStore()
packages/store-core/src/index.ts                     + exports
packages/store-core/test/operation.test.ts           novo
apps/loja/src/modules/store/components/ConditionsBar.vue   novo
apps/loja/src/modules/store/components/ClosedBanner.vue    novo
apps/loja/src/modules/store/components/HoursDialog.vue     novo
apps/loja/src/modules/pizza-builder/components/StoreHeader.vue   recebe o texto do estado
apps/loja/src/pages/StorePage.vue                    a barra, o aviso, o diálogo e a recarga de 60 s
apps/loja/src/__tests__/StorePage.operation.test.ts  novo
apps/loja/src/__tests__/StorePage.test.ts            (ver "Testes que mudam")
e2e/tests/funcionamento.spec.ts                      novo: E6
docs/guides/demo-montador.md                         + o roteiro manual da 005
docs/domains/unidades.md                             + a loja
docs/specs/005-funcionamento-loja.md                 só o status no cabeçalho
```

## `store-core` (funções puras, testadas sem tela)

| Função | O que faz |
|---|---|
| `primaryUnit(store)` | A primeira unidade aberta; sem nenhuma, a primeira; sem unidades, `null` |
| `statusText(status, now)` | Os textos da seção 11, com a hora local do navegador: "Aberta · fecha às 23:30", "Pausada · volta às 21:10", "Fechada · abre hoje às 18:00", "Fechada · abre amanhã às 18:00", "Fechada · abre sexta às 18:00", "Fechada" |
| `deliverySummary(unit)` | A lista de pedaços da barra, na ordem: "Entrega R$ 7,00" ou "Entrega a partir de R$ 3,00" (o menor bairro), ou nada sem entrega; "45–70 min"; "Pedido mínimo R$ 20,00", só se for maior que 0; "Retirada no balcão", com a retirada ligada |
| `paymentNames(payments)` | "Dinheiro", "Pix", "Cartão de crédito", "Cartão de débito", "Vale-refeição", na ordem, só os ligados |
| `weekRows(week, now)` | 7 linhas a partir de hoje ("Hoje", "Amanhã" e depois o nome do dia), cada uma com os turnos em texto ("18:00 às 02:00 (vira o dia)", "24 horas") ou "Fechado" |

O `storefront` ganha `reloadStore()`, que relê só a loja e mantém o resto se falhar.

## Loja

- **`StoreHeader`:** troca o "Aberta agora"/"Fechada" pelo `statusText` da `primaryUnit`. A classe "aberta" continua só quando `status.open`.
- **`ConditionsBar`:** abaixo do cabeçalho. Os pedaços do `deliverySummary` em linha, separados por "·", mais o botão "Horários e pagamento", que abre o `HoursDialog`. **Não** use `h2`: os testes atuais contam os `h2` da página.
- **`ClosedBanner`:** com a `primaryUnit` fechada, um aviso com `role="status"`: "Estamos fechados. Você pode montar seu pedido e finalizar quando abrirmos."
- **`HoursDialog`:** o `weekRows` e o `paymentNames` ("Aceitamos: …").
- **`StorePage`:** enquanto a página está montada, chama o `storefront.reloadStore()` a cada 60 s, e para ao desmontar.
- A lista "Nossas unidades" continua como está, com "Aberta agora"/"Fechada" por unidade, porque o E1 depende dela.

## Testes que mudam

1. `StorePage.test.ts`, os testes do cabeçalho ("mostra a sigla, e "Aberta agora"…" e "sem unidade aberta, mostra "Fechada""):
   - o fixture ganha um `status` aberto com `closesAt` numa unidade;
   - a expectativa passa a ser "Aberta · fecha às …" (calcule o texto esperado com o mesmo `statusText`) e "Fechada".

   As asserções da lista de unidades (`units()`) **não** mudam.

Fixtures só ganham campos. Outra mudança de asserção: **pare e relate**.

## Critérios de aceite

Os critérios L1 a L4 e E6 estão na [seção 13.4 da spec](../005-funcionamento-loja.md).

**`store-core/test/operation.test.ts`:** os 6 textos do `statusText` (com `now` fixo), `primaryUnit` nos três casos, `deliverySummary` (fixa, por bairro, sem entrega com retirada, mínimo 0), `paymentNames` e `weekRows` (hoje primeiro, turno que vira o dia, 24 h, dia sem turno).

**`StorePage.operation.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| L1 | Os 5 estados no cabeçalho | Os textos do `statusText` |
| L2 | A barra: fixa · por bairro · só retirada | "Entrega R$ 7,00" · "Entrega a partir de R$ 3,00" · "Retirada no balcão" |
| L3 | Unidade fechada | O aviso aparece. O link "Monte sua pizza" e o carrinho funcionam |
| L4 | O diálogo | A semana a partir de hoje, "vira o dia" e as formas por extenso |
| L5 | A recarga | Com timers falsos, depois de 60 s a URL da loja é chamada de novo |

**E6** (`e2e/tests/funcionamento.spec.ts`, com o cardápio do `dev:seed`):

- forno-alto: o cabeçalho começa com "Aberta" (24 h), e a barra mostra "Entrega a partir de R$ 3,00", "Pedido mínimo R$ 20,00" e "Retirada no balcão". O diálogo mostra "24 horas" e "Vale-refeição";
- nonna-verde: a barra mostra "Entrega R$ 7,00" e não mostra "Retirada". O cabeçalho mostra "Aberta" ou "Fechada", porque depende da hora em que o teste roda. Não fixe o relógio.

## Aceite da 005 (13.5)

1. **Roteiro manual.** No `demo-montador.md`, a seção "Funcionamento da loja", com estes passos:
   1. configurar um bairro no nonna-verde e vê-lo na loja;
   2. pausar o forno-alto pela lista de unidades, ver "Pausada" na loja e retomar;
   3. gerar a prévia do Pix e pagar R$ 1,00 no app do banco.

   Ela fica para o usuário: não suba o `npm run dev` se a outra sessão estiver rodando o e2e.
2. **Critérios automáticos.** Liste o arquivo de cada grupo (H, X, O, M, L, E6) no relatório. O M é da T06; se ela ainda não estiver na `main`, diga isso.
3. **Docs.** O `unidades.md` fica completo, com a loja.
4. **Status.** No cabeçalho da spec, o status passa a "aprovada; 005a a 005c entregues". O ROADMAP **não** muda nesta tarefa.

## Fora do escopo

- A escolha da unidade e o bloqueio do pedido com a loja fechada: spec 006.
- O visual Balcão: 003b e 003c.

## Ao terminar

Relatório da etapa 5, com:

- os critérios do `store-core`, L1 a L5 e E6, um a um;
- o teste que mudou, com o antes e o depois;
- a lista de critérios → arquivo;
- qualquer desvio, com o motivo.

Commit local, sem push.
