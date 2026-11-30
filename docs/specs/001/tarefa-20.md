# T20 — Admin: aba Regras, com exemplo calculado ao vivo

> Spec 001: seção 10 (aba Regras), 4 (configurações da pizzaria), 5 (`quotePizza`), 9 (o admin pode importar `pizza-pricing`), 6.2 (`PUT settings`) · Depende de: T16; T13 para o teste manual

## Objetivo

O admin muda as três configurações da pizzaria. Ao lado de cada uma, um exemplo de preço é calculado na hora pelo mesmo `quotePizza` da API e da loja, com o cardápio do próprio tenant.

## Arquivos

```
apps/admin/package.json                                      + "@foodflow/pizza-pricing": "*"
apps/admin/src/modules/pizza-catalog/tabs/RulesTab.vue       substitui o provisório
apps/admin/src/modules/pizza-catalog/rules-preview.ts        previewCatalog e os três exemplos (abaixo)
apps/admin/src/__tests__/rules-preview.test.ts               testes
tools/depcruise/rules.test.ts                                + um caso: apps/admin importando @foodflow/pizza-pricing é permitido
```

Rode `npm install` depois de mudar o `package.json` e confira que o `package-lock.json` só ganha o link do workspace.

## Formulário

| Campo | Controle | Valores |
|---|---|---|
| Preço com mais de um sabor | `QOptionGroup` (rádio) | `highest`: "Cobra o sabor mais caro" · `average`: "Cobra a média dos sabores" |
| Adicional em parte da pizza | `QOptionGroup` (rádio) | `full`: "Cobra o preço cheio" · `proportional`: "Cobra pela parte da pizza" |
| Salgada e doce juntas | `QToggle` | "Permitir salgada e doce na mesma pizza" |

O formulário começa com `catalog.settings`. **Salvar** só habilita quando algo mudou e chama `state.save(() => api.putPizzaSettings({ version: settings.version, ...form }))`; o `version: 0` da primeira vez cria a linha (6.2). Sem `catalog.manage`, tudo desabilitado e sem botão. Os exemplos aparecem para todos.

## Exemplos (`rules-preview.ts`)

```ts
/** O que a loja veria com estas configurações: só itens ativos, como o GET público (6.1). */
export function previewCatalog(staff: StaffPizzaCatalog, settings: PublicPizzaCatalog['settings']): PublicPizzaCatalog;

export interface PreviewLine { label: string; text: string } // ex.: { label: 'Sabor mais caro', text: 'R$ 57,90' }
export type Preview = { ok: true; title: string; lines: PreviewLine[] } | { ok: false; reason: string };

type Settings = PublicPizzaCatalog['settings']; // os valores atuais do formulário, salvos ou não
export function pricingRulePreview(staff: StaffPizzaCatalog, settings: Settings): Preview;
export function optionPricingPreview(staff: StaffPizzaCatalog, settings: Settings): Preview;
export function mixedCategoriesPreview(staff: StaffPizzaCatalog, settings: Settings): Preview;
```

`previewCatalog` filtra igual ao `loadActiveCatalog` da T05 e ao mapper dela: tamanhos, sabores e grupos ativos; itens ativos de grupos ativos; preços só de tamanhos ativos; grupos sem item ativo ficam de fora. Ordem do catálogo.

Cada exemplo mostra **as duas escolhas lado a lado**, calculadas com `quotePizza` sobre `previewCatalog(staff, { ...settings, <campo do exemplo>: <cada valor> })`: as outras duas configurações ficam como estão no formulário, para o admin comparar antes de salvar. A linha da escolha atual do formulário fica em destaque (no `.vue`, não nestas funções). Montagem da pizza do exemplo, sempre com quantidade 1:

- **Tamanho:** o primeiro tamanho ativo com `maxFlavors >= 2`.
- **Opções obrigatórias:** em todo grupo do `previewCatalog` com `minSelect >= 1`, as `minSelect` opções mais baratas nesse tamanho (empate: a ordem do catálogo), na pizza inteira. Sem isso o `quotePizza` responde `option_group_min_not_met`.
- **Regra de preço:** dois sabores da mesma categoria, para o exemplo não depender de `allowMixedCategories`: os salgados, ou os doces se os salgados tiverem todos o mesmo preço no tamanho. O mais barato e o mais caro, pelo preço da faixa no tamanho; em empate, o primeiro na ordem do catálogo. Título: "Média com 1/2 Calabresa e 1/2 Quatro queijos". Linhas: "Sabor mais caro" e "Média", com o `baseCents` formatado ("R$ 57,90"). Nenhuma categoria com dois preços diferentes → `{ ok: false, reason: 'Cadastre sabores de faixas com preços diferentes para ver a diferença.' }`.
- **Adicional em parte:** os dois primeiros sabores, e a primeira opção, na ordem, de um grupo com `allowPerFraction` e preço maior que 0 no tamanho, só na fração 0. Título: "Bacon em 1/2 da Média". Linhas: "Preço cheio" e "Pela parte", com o `priceCents` dessa opção no `quote.options`. Sem opção assim → `reason: 'Cadastre um adicional com escolha por fração para ver o exemplo.'`.
- **Salgada e doce:** o primeiro sabor salgado e o primeiro doce. Título: "Calabresa e Chocolate com morango na Média". Linhas: "Permitido", com o `unitPriceCents`, e "Não permitido", com o texto "A loja não deixa montar". Sem sabor doce → `reason: 'Cadastre um sabor doce para ver o exemplo.'`.
- Sem tamanho ativo com 2 sabores ou mais, os três exemplos dão `reason: 'Ative um tamanho que aceite 2 sabores ou mais.'`.
- Se o `quotePizza` devolver um erro que não é o esperado (por exemplo, `price_not_configured`), o exemplo dá `{ ok: false, reason: <message do ERRORS> }`. Nada de exceção na tela.

O dinheiro sai como "R$ 57,90" (`Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`, como o `formatCents` da loja; o admin não importa a loja, então a função é do admin: ponha `formatCents` no `money.ts` da T16).

## Critérios de aceite

`rules-preview.test.ts`, com um `StaffPizzaCatalog` montado a partir da 7.1 (os mesmos preços; pode ser uma fixture nova, `demoStaffCatalog()`, nas fixtures do admin):

- `pricingRulePreview`: Média, Calabresa (mais barata, Tradicional) e Quatro queijos (mais cara, Especial) → "Sabor mais caro" R$ 57,90 e "Média" R$ 53,90 (os mesmos números do E3 da 001c). Os R$ 8,00 da borda não entram, porque a linha mostra o `baseCents`, e a borda obrigatória mais barata é "Sem borda recheada" (R$ 0).
- `optionPricingPreview`: Bacon em 1/2 da Média → "Preço cheio" R$ 6,00 e "Pela parte" R$ 3,00.
- `mixedCategoriesPreview`: Calabresa e Chocolate com morango na Média com `pricingRule: 'highest'` → "Permitido" com R$ 49,90 (o mais caro entre 49,90 e 45,90); com `'average'` → R$ 47,90.
- Com Quatro queijos e Parma desativados, os salgados ficam todos na Tradicional e os doces todos na Doce → `pricingRulePreview` dá o `reason` de "preços diferentes".
- `pricingRulePreview` com `allowMixedCategories: false` no formulário dá os mesmos números (os dois sabores são salgados).
- Sem sabor doce ativo → `mixedCategoriesPreview` dá o `reason` do texto acima.
- `previewCatalog` não traz o sabor inativo, nem a opção de um grupo inativo, nem o preço de um tamanho inativo.
- Uma faixa sem preço no tamanho do exemplo → `{ ok: false, reason: 'Preço não configurado' }`, sem exceção.
- `tools/depcruise`: o caso novo passa, e os casos existentes continuam.

Teste manual: no `nonna-verde`, a aba mostra "Média" em destaque; trocar para "Sabor mais caro", salvar e ver o rodapé do montador mudar (até 10 s de cache).

## Fora do escopo

Configurações novas além das três de 4. Exemplo com quantidade maior que 1.
