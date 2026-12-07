# `loja/acompanhamento` — A página do pedido no Balcão

> Spec [003](../003-loja-standard.md) v2: seções 7.1 e 7.2 · Decisão 127 · Depende de: `loja/componentes-camadas` · Modelo: Haiku ou Sonnet · Revisão Opus: não
> Branch: `feat/loja-acompanhamento` · Commit: `feat(loja): página do pedido no Balcão (loja/acompanhamento)`
> Escrita contra a `main` em `6451801` (PR #108). Mexe só no `OrderPage.vue`: pode correr junto com qualquer outra da 003c.

## Objetivo

Refazer a página `/pedido` no Balcão: o status atual em destaque, a linha do tempo, o Pix (quando houver), os itens e os totais, a unidade. A regra continua no `useOrderTracking`, no `timeline` e no `statusLabel`: nenhuma mudança no `store-core`, e nenhum texto muda.

## Arquivos

```
apps/loja/src/modules/orders/pages/OrderPage.vue   refeito
apps/loja/src/__tests__/OrderPage.test.ts          sem mudança de asserção (ver abaixo)
```

As regras da `loja/componentes-base` valem aqui. No `OrderPage.vue`, nenhum `q-*` nem `--ff-color-*`; o `q-layout` sai.

## A página

Uma coluna, até 640 px, centrada, com as margens da spec (7.1). No desktop, a mesma coluna: a página é curta e de leitura.

```
<header>
  <h1> Pedido #12 </h1>                                  Letreiro (--ff-font-display 800, 28/32)
  cartão do status (role="status", aria-live="polite"):
    ícone do status · statusLabel em H2 · "Previsão: 40–50 min" (só aberto)
  <UiAlert kind="info"> Sem conexão. Tentando de novo. </UiAlert>   (offline)
  <UiAlert kind="error"> Motivo: … </UiAlert>             (recusado ou cancelado)
</header>
<ol aria-label="Andamento do pedido">                    linha do tempo
<section aria-labelledby="pix-title">                    Pix (só com pixPayload)
<section aria-labelledby="items-title">                  Itens e totais
<p> unidade e telefone </p>
<UiButton variant="tertiary"> Voltar à loja </UiButton>  (router.push('/'))
```

**Cartão do status:** superfície `primary-soft` com o texto `ink` (aberto), `success-soft` (entregue ou retirado) ou `error-soft` (recusado ou cancelado); raio `lg`, 16 px de respiro. O ícone à esquerda, 32 px, `aria-hidden`: `symRoundedSchedule` (aguardando), `symRoundedSkillet` (em preparo), `symRoundedTwoWheeler` (saiu para entrega), `symRoundedStorefront` (pronto para retirada), `symRoundedCheckCircle` (concluído), `symRoundedCancel` (recusado ou cancelado). Se algum desses ícones não existir no `@quasar/extras/material-symbols-rounded`, use o mais próximo e diga qual no relatório. A cor nunca é o único sinal: o texto do status está sempre lá.

**Linha do tempo:** o `<ol>` e o `aria-current="step"` não mudam. Cada passo: um marcador de 12 px à esquerda, ligado ao próximo por uma linha vertical de 2 px. Feito (`done`): marcador `primary` cheio, linha `primary`. Atual (`current`): marcador `primary` com anel de 4 px `primary-soft`, texto em 700. Futuro: marcador vazio com borda `line`, texto `ink-2`. Uma palavra a mais para o leitor de tela não é necessária: o `aria-current` diz o atual.

**Pix:** `h2` "Pague com Pix"; o `input` só de leitura (`readonly`, `aria-label="Pix copia e cola"`) no visual do `UiField`, com fonte monoespaçada e o texto cortado com reticências; ao lado (desktop) ou embaixo (celular), `UiButton` "Copiar" / "Copiado" (o mesmo `copyPix`); a dica de hoje em Pequeno.

**Itens e totais:** a mesma estrutura de hoje, com o visual do `OrderSummary` da `loja/checkout`: itens com `summary`, tamanho em Pequeno, `UiPrice`; totais em `<dl>`; pagamento e troco abaixo, em Pequeno.

**Estados:**

| Estado | Com o Balcão |
|---|---|
| Carregando | Skeleton: o cartão do status (96 px) e quatro linhas, com `aria-busy="true"` e `aria-label="Carregando"` |
| Pedido não encontrado | `UiEmpty` (`:level="1"`, `symRoundedReceiptLong`, título "Pedido não encontrado", texto "Confira o link do pedido.", ação `UiButton` "Voltar à loja") |
| Erro ao carregar | `role="alert"` com o `UiEmpty` (`:level="1"`, `symRoundedCloudOff`, "Algo deu errado", "Não foi possível carregar o pedido.", ação "Tentar de novo" → `tracking.load`) |

Se a `loja/topo-loja` ainda não estiver na `main`, o `UiEmpty` não tem `level`: espere por ela ou ponha o `h1` fora do `UiEmpty` e diga no relatório.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| R1 | Pedido aguardando | `h1` "Pedido #12"; `role="status"` com "Aguardando o restaurante" e "Previsão: 40–50 min" |
| R2 | A consulta seguinte traz "Em preparo" | O cartão muda; na linha do tempo, o passo novo com `aria-current="step"` |
| R3 | Entregue | O cartão de concluído, sem previsão |
| R4 | Recusado com motivo | "Pedido recusado" e "Motivo: Sem entregador hoje" |
| R5 | Com Pix | O `input[readonly]` com o payload; "Copiar" chama a área de transferência e mostra "Copiado" |
| R6 | Itens, pagamento, unidade | "Média", "Dinheiro", "Troco para" e o `a[href^="tel:"]` |
| R7 | Não encontrado · erro | `h1` "Pedido não encontrado" e "Voltar à loja" · `role="alert"` com "Tentar de novo" |
| R8 | `grep -n "q-\|\-\-ff-color-" apps/loja/src/modules/orders/pages/OrderPage.vue` | Nada |
| R9 | Prints em 360 px e 1280 px: aguardando com Pix, em preparo, entregue, recusado | Conferidos pelo usuário na etapa 5 |
| R10 | `npm test` e `npm run e2e` | Passam, sem mudança de asserção |

O `OrderPage.test.ts` procura por texto, `h1`, `input[readonly]` e `a[href^="tel:"]`: **nenhum teste deve mudar**. Se algum precisar, pare e relate.

## Fora do escopo

- Novos dados na página (mapa, entregador, avaliar o pedido).
- O link "Acompanhar pedido" na loja (`loja/topo-loja`).

## Ao terminar

Relatório da etapa 5: R1 a R10, um a um. Prints do R9 com o Playwright contra o `npm run dev -w @foodflow/loja` (o `dev:seed` e um pedido feito pela loja; para os outros status, o admin): diga onde estão. Commit local, sem push.
