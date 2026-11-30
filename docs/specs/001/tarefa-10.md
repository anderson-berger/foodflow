# T10 — Montador, passo 2 e Adicionar

> Spec 001: seção 10, 001c, itens 4, 5 e 6 · Spec 000: 10.7 (tratamento de `ApiError`) · Depende de: T09 (e T05 para o teste manual) · Revisão Opus: não

## Objetivo

O cliente escolhe borda e adicionais, inclusive por fração, e o "Adicionar" confirma o preço no servidor e põe o item no carrinho.

## Arquivos

```
apps/loja/src/modules/pizza-builder/components/OptionGroupPicker.vue    um por grupo
apps/loja/src/modules/pizza-builder/components/FractionChooser.vue      "Pizza inteira" ou frações
apps/loja/src/modules/pizza-builder/useAddToCart.ts                     o fluxo do item 6
apps/loja/src/modules/pizza-builder/pages/BuilderPage.vue               + passo 2 e o botão Adicionar
apps/loja/src/__tests__/BuilderPage.step2.test.ts
apps/loja/src/__tests__/useAddToCart.test.ts
```

## Passo 2

- **`OptionGroupPicker`:** título com o nome do grupo e uma dica ("Escolha 1", "Até 3", "Opcional, até 3"). `maxSelect = 1` → rádios; senão, caixas de seleção. Cada opção mostra o nome e "+ R$ X" no tamanho atual (nada quando 0). Tudo pelo `toggleOption` da T08.
- **`FractionChooser`:** aparece abaixo de cada opção ligada de um grupo com `allowPerFraction`, só quando k > 1. "Pizza inteira" (padrão) ou uma caixa por fração ("1ª · Calabresa"). Desmarcar todas volta para "Pizza inteira". Chama `setOptionFractions`.
- **Rodapé:** o mesmo `BuilderFooter`, com o botão **"Adicionar"** e `formatCents(unitPriceCents)`.
- Voltar para o passo 1 pela aba mantém tudo; mudar frações lá apaga as escolhas por fração (regra da T08).

## `useAddToCart(builder)`

```ts
status: 'idle' | 'sending'
message: string | null
add(): Promise<'added' | 'price-changed' | 'catalog-changed' | 'failed'>
```

1. `status = 'sending'` (o botão fica com `loading` e desabilitado).
2. `api.quotePizza(location.hostname, builder.input)`.
3. Desfechos (spec, item 6):
   - `200` e `unitPriceCents` igual ao local → `cart.add(size.name, quote)` → `'added'`; a página navega para `/`.
   - `200` e valor diferente → `storefront.reloadCatalog()`, `builder.pruneMissing()`, `message = "Os preços foram atualizados. Confira o total."` → `'price-changed'`. Nada vai para o carrinho.
   - `ApiError` com status `422` → `reloadCatalog()`, `pruneMissing()`, `message = "O cardápio mudou. Revise sua pizza."` → `'catalog-changed'`.
   - Qualquer outro erro → `message = "Não foi possível adicionar. Tente de novo."` → `'failed'`; as escolhas ficam.
4. A mensagem aparece num `q-banner` acima do rodapé e some na próxima escolha.

Importante: o valor do servidor é o que vai para o carrinho, nunca o local.

## Critérios de aceite

- `useAddToCart.test.ts`, com `fakeApi` e `DEMO_CATALOG` da T06 (a rota `/pizza/quote` responde cada desfecho): os quatro desfechos acima; no `'price-changed'` o carrinho continua vazio e o catálogo é pedido de novo; no `'catalog-changed'` um sabor que sumiu do novo catálogo sai das frações.
- `BuilderPage.step2.test.ts`:
  - "Sem borda recheada" vem marcada; escolher Catupiry desmarca a anterior e o rodapé mostra "Borda R$ 8,00";
  - com Calabresa + Quatro queijos na Média, Catupiry e Bacon → "Adicionar R$ 71,90";
  - Bacon só na "1ª · Calabresa" na Grande com 3 frações e `fractionOptionPricing = 'proportional'` → "Adicionais R$ 2,67";
  - com `allowPerFraction = false` (Borda), não há escolha de frações;
  - Adicionar com o servidor de acordo → volta para `/`, e a barra do carrinho mostra "1" e o total.
- Manual (registrar no PR, com capturas a 360 px): o fluxo completo em `forno-alto` (R$ 71,90) e em `nonna-verde` (R$ 67,90) com o pedido do mockup.

## Fora do escopo

Quantidade, observações (`notes`), carrinho persistente e checkout (seção 12).
