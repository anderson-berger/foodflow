# T19 — Admin: aba Bordas e adicionais

> Spec 001: seção 10 (aba Bordas e adicionais), 6.2 (option-groups, items), 6.3, seção 4 (Borda e Adicionais são só grupos) · Depende de: T17 (`price-matrix.ts`); T15 para o teste manual

## Objetivo

A aba mostra cada grupo de opções como um cartão com a regra de escolha e as opções numa matriz de preços igual à das faixas. O admin cria e edita grupos e opções, e ativa e desativa os dois.

## Arquivos

```
apps/admin/src/modules/pizza-catalog/tabs/OptionsTab.vue      substitui o provisório
apps/admin/src/modules/pizza-catalog/option-groups.ts         groupRuleText, groupFormErrors, groupChanges (abaixo)
apps/admin/src/__tests__/option-groups.test.ts                testes
```

Reaproveite `price-matrix.ts` da T17 para as opções de cada grupo. Não copie a lógica da matriz.

## Cartão do grupo

- Um `QCard` por grupo, na ordem do catálogo. No topo: o nome, o texto da regra, "Vale por fração" quando `allowPerFraction`, um `QToggle` **Ativo** e o ícone de editar. Grupo inativo: o cartão fica com o selo "Inativo" e opacidade reduzida (uma classe no `app.css`, sem cor nova), e as opções continuam editáveis.
- **Texto da regra:**

  ```ts
  export function groupRuleText(minSelect: number, maxSelect: number): string;
  // (1, 1) → "Obrigatório · escolha 1"     (2, 2) → "Obrigatório · escolha 2"
  // (1, 3) → "Obrigatório · de 1 a 3"      (0, 1) → "Opcional · até 1"     (0, 3) → "Opcional · até 3"
  ```

- **Opções:** a matriz de preços da T17, com uma linha por item, um `QToggle` **Ativo** por linha e o **Salvar** por linha. A linha de nova opção chama `createOptionItem(groupId, { name, prices, sort })`, com `sort` = maior `sort` do grupo + 10.
  - Reativar uma opção pelo toggle manda `{ version, active: true }`. Se faltar preço num tamanho ativo, a API responde `prices_incomplete`, e o `state.save` da T16 mostra "… Falta: Grande.". O admin preenche a célula, salva e ativa de novo.
  - Como nas faixas, o `prices` enviado leva também os preços gravados dos tamanhos inativos.
- Sem tamanho ativo, a matriz mostra "Ative um tamanho para preencher os preços.", como na T17.

## Formulário do grupo (`QDialog`)

| Campo | Controle | Regra |
|---|---|---|
| Nome | `QInput` | 1 a 40 |
| Mínimo | `QInput` numérico | 0 a 20 |
| Máximo | `QInput` numérico | 1 a 20, e ≥ mínimo |
| Escolha por fração | `QToggle` "O cliente pode pôr esta opção só em parte da pizza" | |
| Ordem | `QInput` numérico | 0 a 10000 |

- Na edição, `groupChanges(original, values)` devolve só o que mudou, mais o `version`. **Se o mínimo ou o máximo mudou, os dois vão juntos** (o contrato da T12 exige o par). Nada mudou → `null`, e o diálogo fecha sem chamar a API.
- Um texto de ajuda, abaixo do formulário: "Borda: mínimo 1, máximo 1, sem escolha por fração, com uma opção 'Sem borda recheada' de preço 0. Adicionais: mínimo 0." (seção 4).
- Novo grupo: mínimo 0, máximo 1, sem escolha por fração, ordem = maior `sort` + 10.
- Sem `catalog.manage`: sem botões, toggles desabilitados e matriz só leitura.

## Critérios de aceite

`option-groups.test.ts`:

- `groupRuleText` nos cinco exemplos acima.
- `groupFormErrors`: nome vazio, mínimo 21, máximo 0 e mínimo maior que o máximo dão erro no campo certo.
- `groupChanges`: só o nome → `{ version, name }`; só o máximo → `{ version, minSelect, maxSelect }` com o mínimo atual; nada → `null`.
- Uma opção de grupo com um tamanho inativo: a `priceRowChanges` da T17, aplicada a um `OptionItem`, leva o preço inativo (um teste aqui, para provar que a matriz serve às opções).

Teste manual: no `forno-alto`, criar a opção "Cebola" em Adicionais com os 4 preços e vê-la no passo 2 do montador; desativar Cheddar e ver a borda sumir da loja; desativar Bacon, ativar um tamanho novo, tentar reativar Bacon e ver o aviso do tamanho sem preço.

## Fora do escopo

Mover opção de grupo. Limite de adicionais por fração (seção 13, em aberto).
