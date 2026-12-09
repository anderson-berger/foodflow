# `admin/pizzas-v3` — Cardápio: moldura, abas e Pizzas com o kit

> Spec [009b](../009b-admin-visual.md): seções Como funciona, Tema e Kit; critérios 3, 5 e 6; decisão 145 · Depende de: `admin/kit-entrega` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/admin-pizzas-v3` · Commit: `feat(admin): cardápio de pizzas com o kit v3 (admin/pizzas-v3)`
> Escrita contra a `main` em `25b499c`.

## Objetivo

1. A moldura do Cardápio (abas Pizzas · Produtos · Disponibilidade hoje) e as sub-abas no estilo v3.
2. Duas peças novas no kit, que a `admin/produtos-v3` e a `admin/promocoes-v3` também usam: `FfTabs` e `FfListRow`.
3. As cinco abas de Pizzas (`pizza-catalog/tabs.ts`: Tamanhos, Faixas e preços, Sabores, Bordas e adicionais, Regras) com o kit; os sabores numa lista com foto.

Referência visual: a maquete (link na spec), página "v2", quadro `SaboresV2`, no estilo da página "Design system (v3)". Use a maquete como desenho, não copie o HTML dela.

**Fora desta tarefa**: a chave "À venda / Esgotado" dentro da lista de sabores (na maquete). Esgotar continua na aba "Disponibilidade hoje"; a lista só **mostra** o estado.

## Arquivos

```
apps/admin/src/components/ui/FfTabs.vue                         novo: abas em pílula, com contador opcional
apps/admin/src/components/ui/FfListRow.vue                      novo: linha de lista com foto ou ícone
apps/admin/src/modules/catalog/pages/CatalogPage.vue            PageHeader "Cardápio" e as abas com FfTabs
apps/admin/src/modules/pizza-catalog/pages/PizzaCatalogPage.vue sub-abas com FfTabs e contadores
apps/admin/src/modules/pizza-catalog/tabs/FlavorsTab.vue        lista com foto, filtro por categoria, diálogo com o kit
apps/admin/src/modules/pizza-catalog/tabs/SizesTab.vue
apps/admin/src/modules/pizza-catalog/tabs/TiersTab.vue
apps/admin/src/modules/pizza-catalog/tabs/OptionsTab.vue
apps/admin/src/modules/pizza-catalog/tabs/RulesTab.vue
apps/admin/src/modules/pizza-catalog/flavor-list.ts             novo: filtro por categoria, estado do sabor, contadores
apps/admin/src/__tests__/flavor-list.test.ts                    novo
apps/admin/src/__tests__/ff-kit.test.ts                         + FfTabs
```

Se o `depcruise` reclamar do lugar de algum arquivo, ajuste e diga no relatório. Não crie regra nova.

## Passos

### 1. Kit

- `FfTabs`: props `tabs: { value, label, count? }[]`, `modelValue`, `label` (o `aria-label` da lista). Pílulas; a ativa em `--ff-primary-soft` com texto `--ff-primary`; contador num selo pequeno. `role="tablist"`, cada aba `role="tab"` com `aria-selected`, setas mudam a aba. Rola na horizontal no celular, dentro do próprio componente (a página não rola de lado). Para as abas por rota (a moldura do Cardápio), aceite `to` em cada aba e use `router-link` por baixo, com `aria-current="page"` na ativa.
- `FfListRow`: foto 56 px com raio 14 px (`photoUrl`), ou um ícone no quadrado suave quando não há foto; título, linha de baixo (texto 3), slot `meta` (selos e preço, à direita no desktop, embaixo no celular) e slot `actions`. Linha inteira clicável quando tem `@click` (com `role="button"` e teclado). Sem foto, o quadrado tem o texto "Sem foto" só para leitor de tela.

### 2. Moldura do Cardápio

`CatalogPage`: `PageHeader` "Cardápio" com a descrição "Mudanças aparecem na loja na hora." e as três abas por rota com o `FfTabs`. Os rótulos das abas ficam como hoje.

`PizzaCatalogPage`: as sub-abas com o `FfTabs`, na ordem e com os rótulos do `tabs.ts` (a aba continua em `?aba=`), e o contador de sabores, tamanhos e faixas; sem contador nas outras. "Recarregar" e o carregando como hoje, com o kit (`FfButton` `text`; `FfNotice` para erro).

### 3. Sabores

- Filtro por categoria em pílulas ("Todas" e as categorias que existem no cardápio), com o mesmo `FfTabs` ou botões `tonal`; o botão "Novo sabor" (`primary`) à direita.
- Lista num `FfCard` `flush` com `FfListRow`: foto, nome, ingredientes (descrição) na linha de baixo, selo da faixa e o estado com `FfTag`: "À venda" (sucesso), "Esgotado hoje" (atenção, de `availability.soldOut`), "Desativado" (neutro, `active` falso). Destaque (`featured`) com um selo `primary`.
- Linha abre o diálogo de edição de hoje. O diálogo segue o kit: título h2, campos `FfField`, botões `FfButton` (Cancelar `secondary`, Salvar `primary`); a foto continua com o componente de envio de hoje.
- A regra do filtro, do estado e dos contadores fica em `flavor-list.ts`.

### 4. Tamanhos, Faixas, Bordas e adicionais, Regras

Mesmo comportamento de hoje, com o kit:
- listas `q-list bordered` viram `FfCard flush` com `FfListRow` (sem foto: ícone no quadrado suave);
- a matriz de preços das faixas fica numa tabela dentro do `FfCard`; no celular, cada faixa vira um bloco com os preços por tamanho um embaixo do outro, sem rolagem lateral;
- diálogos com o kit, como em Sabores;
- avisos com `FfNotice`; "Nenhum…" com o `EmptyState`.

Nenhuma regra de cálculo, validação ou ordem muda: os `.ts` do módulo (`price-matrix.ts`, `option-groups.ts`, `rules-preview.ts`, `size-form.ts`, `flavor-form.ts`) só mudam se uma função nova de vista precisar morar ali.

## Testes

- `flavor-list.test.ts`: filtro "Todas" e por categoria; estado À venda, Esgotado hoje e Desativado; contador por categoria.
- `ff-kit.test.ts`: `FfTabs` com seta para a direita muda a aba e o `aria-selected`.

## Testes que mudam

- `pizza-catalog.test.ts`, `price-matrix.test.ts`, `option-groups.test.ts`, `rules-preview.test.ts`, `flavor-form.test.ts`, `money.test.ts`: nenhuma asserção muda.
- Nenhum e2e passa pelo Cardápio do admin hoje (`grep` feito em `e2e/tests`).
- Qualquer teste que precise mudar de **asserção**: pare e relate.

## Capturas (obrigatório)

Como na `admin/kit-entrega` (portas livres; ocupadas, **não mate o processo**, pule e diga; login `dono@forno-alto.test`; script Playwright no scratchpad). A 1440 px e a 390 px:

1. Sabores, "Todas", com pelo menos um sabor com foto e um sem.
2. Sabores filtrado por uma categoria.
3. O diálogo de editar sabor.
4. Tamanhos; Faixas e preços; Bordas e adicionais; Regras.

Olhe as imagens, corrija o que estiver quebrado e liste os caminhos absolutos no relatório. Desfaça o que mudou no banco. Pare os servidores que você subiu.

## Antes do commit

- `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` na raiz.
- `git status --short --ignored`: nada que o teste precise pode ficar fora do commit.
- Não faça push.

## Critérios desta tarefa

Critérios 3, 5 e 6 da spec, para o Cardápio de pizzas. Cada aba cabe a 390 px sem rolagem lateral da página.
