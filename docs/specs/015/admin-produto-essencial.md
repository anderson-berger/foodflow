# `admin/produto-essencial`: o formulário de produto com o essencial primeiro

> Spec [015](../015-cadastro-produto.md): seções "Layout" (só a coluna da esquerda), "Essencial", "Seções recolhidas" e "Salvar", e a decisão 183. Critérios: 1 a 6, 9 a 11.
> Depende de: `fix/produto-sem-cor` (decisão 182, já na `main`) · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/015-cadastro-produto` (decisão 186) · Commit: `feat(admin): cadastro de produto com o essencial primeiro (admin/produto-essencial)`

## Objetivo

Reorganizar a [`ProductFormPage.vue`](../../../apps/admin/src/modules/menu/pages/ProductFormPage.vue) sem mudar o que ela grava:

- o essencial no topo (foto, nome, categoria e preço);
- o resto em seções recolhidas com resumo;
- "Nova categoria" dentro do select;
- sem o "Voltar aos produtos";
- a barra de criar sempre visível num produto novo, com "Criar e cadastrar outro".

A foto ao criar e a prévia são as tarefas 2 e 3. Aqui a foto de um produto novo continua mostrando "Salve o produto para enviar a foto."; ela só muda de lugar. A página continua em `PageShell narrow`.

## Arquivos

| Arquivo | O que muda |
|---|---|
| `apps/admin/src/modules/menu/pages/ProductFormPage.vue` | Nova ordem; sai o botão do cabeçalho e o `FfButton` "Nova categoria"; usa os componentes abaixo |
| `apps/admin/src/modules/menu/components/ProductSection.vue` (novo) | A linha recolhível: `title`, `summary`, `v-model:open`, slot padrão. Um `button` com `aria-expanded` e `aria-controls`; o conteúdo num `div` com `id` e `v-show` |
| `apps/admin/src/modules/menu/components/ProductPriceField.vue` (novo) | O bloco de preço inteiro, saído da página: chave Faixa/Por tamanho, células, variações. Props: `form`, `menu`, `errors`, `readonly` |
| `apps/admin/src/modules/menu/product-form.ts` | As funções puras abaixo |
| `apps/admin/src/components/ui/FfSaveBar.vue` | Slot `extra` e prop `text` (ver "Salvar") |
| `apps/admin/src/modules/menu/pages/ProductsPage.vue` | Mostra o aviso do `history.state` (ver "Salvar") |
| `apps/admin/src/__tests__/menu-product-form.test.ts` | Os testes das funções novas |
| `apps/admin/src/__tests__/product-form-page.test.ts` (novo) | Teste de componente, no molde de [`set-password.test.ts`](../../../apps/admin/src/__tests__/set-password.test.ts) e da API simulada de [`api-mock.ts`](../../../apps/admin/src/__tests__/api-mock.ts) |

Se a página passar de 600 linhas, extraia também o cartão "Essencial" para `ProductEssentials.vue`. Não crie outros arquivos.

## Funções puras em `product-form.ts`

```ts
/** O id do item "+ Nova categoria" no select; nunca é um uuid. */
export const NEW_CATEGORY = '__new__';

export type ProductSectionId = 'details' | 'options' | 'featured';

/** O resumo de cada seção fechada (spec 015, "Seções recolhidas"). */
export function sectionSummaries(
  values: ProductFormValues,
  menu: StaffMenu,
): Record<ProductSectionId, string>;

/** As seções que têm erro: abrem sozinhas ao tentar salvar. */
export function sectionsWithErrors(errors: Record<string, string>): ProductSectionId[];

/** Os preços da faixa, em uma linha: "P R$ 34,90 · M R$ 49,90", só os tamanhos ativos. */
export function tierPriceLine(menu: StaffMenu, tierId: string): string;

/** Sem grade e com uma variação só: a tela mostra só o campo Preço. */
export const isSinglePrice = (values: ProductFormValues, grid: MenuGrid | null): boolean =>
  grid === null && values.variants.length <= 1;

/** Depois de "Criar e cadastrar outro": vazio, com a mesma categoria. */
export function nextProductForm(menu: StaffMenu, previous: ProductFormValues): ProductFormValues;
```

Regras dos resumos:

- **`details`:**
  - a descrição sem espaços nas pontas, cortada em 40 letras com "…";
  - com ingredientes, mais " · N ingredientes" (com 1, "1 ingrediente");
  - sem descrição, "N ingredientes";
  - sem nenhum dos dois, "Nenhuma".
- **`options`:** "Da categoria: " mais os nomes de `inheritedGroups`, separados por ", ". Com extras, mais " · + N deste produto". Sem nada, "Nenhum".
- **`featured`:** "Sim" ou "Não".

Erros por seção: `description` vai para `details`. Nenhum erro atual vai para `options` ou `featured`, mas a função as aceita para o futuro.

`formatReais` já existe em [`money.ts`](../../../apps/admin/src/modules/menu/money.ts): use-o no `tierPriceLine`. Use o nome curto do tamanho, que é o `size.name` inteiro: não abrevie.

## A tela

Ordem dentro do `form`:

1. **`FfCard` "Essencial"** (sem título visível no celular; `title="Essencial"` no desktop é aceitável):
   - **Foto:** o bloco atual do cartão Foto, sem o cartão próprio, à esquerda (160 px no desktop, 96 px abaixo de 600 px) e com o restante à direita. Em produto novo: o quadrado vazio com o texto "Salve o produto para enviar a foto.", em 13 px.
   - **Nome:** com `autofocus` só em produto novo.
   - **Categoria:** o `q-select` atual. As `categoryOptions` ganham no fim `{ value: NEW_CATEGORY, label: '+ Nova categoria' }`, só com `canManage`. No `pickCategory`, `NEW_CATEGORY` abre o `NewCategoryDialog` e não muda `form.categoryId`. Separe o item com a opção `separator` do `q-select` (slot `option`), ou com uma classe que desenhe a borda de cima.
   - **Preço:** o `ProductPriceField`, ocupando a largura toda do cartão, abaixo da foto.
2. **`ProductSection` "Descrição e ingredientes":** a descrição (o `FfField` atual) e o select de ingredientes, sem o `FfCard` e sem o rótulo "Ingredientes" repetido. O texto de ajuda "Escolha na lista ou digite um nome novo e aperte Enter para criar." fica embaixo do select.
3. **`ProductSection` "Adicionais":** o conteúdo atual do cartão Adicionais. O select "Só deste produto" ganha `placeholder` "Nenhum grupo extra" (com `form.optionGroupIds` vazio).
4. **`ProductSection` "Destaque":** o `FfSwitchRow` atual.
5. **`FfSaveBar`** (ver "Salvar").

As três seções ficam num `FfCard` só, uma embaixo da outra, separadas por `border-top: 1px solid var(--ff-border)`. Todas começam fechadas. O `open` de cada uma fica num `reactive` da página. No `submit`, quando `productFormErrors` não está vazio, abra as seções de `sectionsWithErrors` antes de mostrar os erros.

### Preço (`ProductPriceField`)

- **Com grade:** troque o `FfOptionCards` por dois `FfButton` lado a lado, num `div role="radiogroup" aria-label="Como o preço é definido"`, com os rótulos "Faixa" e "Por tamanho". Use `variant="secondary"` e `aria-checked`, com o escolhido em `variant="primary"`. Se o kit tiver um segmentado, use-o.
  - Faixa: o select com `placeholder="Escolha a faixa"`. Embaixo, com faixa escolhida, `tierPriceLine` em 13 px e `var(--ff-text-secondary)`. O aviso "Esta grade ainda não tem faixas…" continua.
  - Por tamanho: as células atuais.
- **Sem grade, `isSinglePrice`:** um `FfField` "Preço" ligado a `form.variants[0].price`, com o prefixo "R$" e `inputmode="decimal"`. Embaixo, o `FfButton variant="text"` "+ Outra variação". Ele chama o `addVariant` atual, e a lista completa aparece porque `isSinglePrice` passa a ser falso. O nome "Único" continua em `variants[0].name` (`DEFAULT_VARIANT_NAME`).
- **Sem grade, com duas ou mais variações:** a lista atual (nome, preço, ativo e remover). Ao remover até sobrar uma, volta ao campo único.
- Os erros `cell:*`, `tierId`, `variants` e `variant:*` continuam como hoje. Com o campo único, o erro de `variant:0:price` aparece no campo "Preço".

### Salvar

- **`FfSaveBar`:**
  - em produto novo, `:dirty="true"` sempre, com "Criar produto";
  - em produto que já existe, como hoje.
  - Para o "Criar e cadastrar outro", adicione ao [`FfSaveBar`](../../../apps/admin/src/components/ui/FfSaveBar.vue) um slot `extra` antes dos botões atuais. Ele só aparece em produto novo, com `FfButton variant="secondary"`.
  - O `FfSaveBar` também ganha a prop `text`, com o padrão "Alterações não salvas". Em produto novo, a página passa "Produto novo", porque a barra fica sempre visível.
  - O "Descartar" de um produto novo volta o formulário a `toProductForm(menu, undefined, categoryId)`.
- **`create()`** ganha o parâmetro `next: 'list' | 'another'`:
  - **`'list'`:** `router.replace` para `/cardapio/produtos`, com `state: { notice: 'Produto criado.' }`. Se só os adicionais falharem, vá para a edição do produto com o erro, como hoje. A [`ProductsPage.vue`](../../../apps/admin/src/modules/menu/pages/ProductsPage.vue) passa a ler o `window.history.state.notice`, como a `ProductFormPage` já faz na linha ~93, e o mostra num `FfNotice tone="info"`.
  - **`'another'`:** fica na rota. O form recebe `nextProductForm(menu, form)` e `saved` recebe `cloneForm` dele, para não ficar sujo. `done` recebe `` `${nome} criado. Cadastre o próximo.` ``, o foco volta ao Nome, e a página rola para o topo.
- **Enter:** o `form` já tem `@submit.prevent="submit"`. Confira que os `q-input` de uma linha enviam com Enter. Se não enviarem, adicione um `button type="submit"` escondido, com uma classe local que o esconda só visualmente (o admin não tem `sr-only` global). A descrição é `textarea` e não envia.
- **Cabeçalho:** sai o `#actions` com "Voltar aos produtos". O `router` continua sendo usado no `create`.

## Testes

Em `menu-product-form.test.ts`:

- `sectionSummaries`:
  - descrição longa cortada em 40 letras com "…";
  - "1 ingrediente" e "3 ingredientes";
  - "Nenhuma";
  - "Da categoria: Borda, Adicionais · + 1 deste produto";
  - "Nenhum";
  - "Sim" e "Não".
- `sectionsWithErrors`: `{ description }` dá `['details']`; `{ name }` dá `[]`.
- `tierPriceLine`: só os tamanhos ativos, na ordem da grade, com `formatReais`.
- `isSinglePrice`: com grade é falso; sem grade, verdadeiro com 0 ou 1 variação e falso com 2.
- `nextProductForm`: mantém a categoria, limpa o resto e traz uma variação "Único" vazia quando a categoria não tem grade.

Em `product-form-page.test.ts`, com a API simulada:

- Produto novo numa categoria sem grade:
  - preencher Nome e Preço e clicar "Criar produto" chama `createMenuProduct` com `variants: [{ name: 'Único', priceCents }]`;
  - a rota vai para `/cardapio/produtos`.
- "Criar e cadastrar outro":
  - fica em `/cardapio/produtos/novo`;
  - o Nome volta vazio e a categoria se mantém;
  - aparece o aviso com o nome.
- O select de categoria tem "+ Nova categoria" por último. Escolhê-lo abre o diálogo e não muda a categoria.
- Salvar com a descrição maior que 300 letras abre "Descrição e ingredientes".
- Não existe botão com o texto "Voltar aos produtos".

## Fora do escopo

- Enviar a foto ao criar (tarefa 2) e a prévia da loja (tarefa 3).
- Tirar o `narrow`: as duas colunas entram na tarefa 3.
- Mudança em API, contratos, banco ou loja.
- Mudar a lista de produtos além de mostrar o aviso.

## Capturas (critério 10)

Com o dev do usuário no ar, siga a memória de capturas: admin do worktree em 90xx e login pela 9000.

- Tire capturas a 1440 × 900 e a 390 × 844 de:
  - produto novo em Pizzas salgadas;
  - produto novo em Refrigerantes;
  - edição da Calabresa, com as seções fechadas e com "Adicionais" aberta.
- Confira o critério 1 (o essencial e a barra aparecem sem rolar) e meça a altura da edição da Calabresa a 1440. O alvo final é de 1100 px, na tarefa 3. Aqui, registre o número no relato da tarefa.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

O `npm run e2e` roda antes do push, com o dev parado. Nenhum e2e abre esta tela hoje; confira com `grep -rn "produtos/novo\|Criar produto\|Nova categoria" e2e/tests`.

## Entrega

- Um commit ou mais na `feat/015-cadastro-produto`, sem push: o PR é um só, com a 015 completa (decisão 186).
- ROADMAP: a 015 com a tarefa 1 concluída na branch.
- O arquivo da tarefa 2 (`015/admin-produto-foto-ao-criar.md`) entra na mesma branch.
