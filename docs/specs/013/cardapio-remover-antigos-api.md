# `cardapio/remover-antigos-api`: a API, o banco e os contratos sem o cardápio antigo

> Spec [013](../013-cardapio-unificado.md): seções 5, 6, 7, 10 e 11 (C9 e C10), e as decisões 170 e 176. Critérios: C10, e o C9 para os pedidos antigos.
> Depende de: `cardapio/remover-antigos-telas` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/cardapio-remover-antigos-api` · Commit: `refactor(cardapio): API, banco e contratos sem o cardápio antigo (cardapio/remover-antigos-api)`

## Objetivo

Segunda metade da tarefa 11. Depois da `remover-antigos-telas`, nada no navegador chama o cardápio antigo. Esta tarefa apaga o que sobra:
- os módulos `pizza-catalog` e `product-catalog` da API, com as rotas;
- as 14 tabelas antigas;
- os pacotes `pizza-pricing` e `product-pricing`;
- as partes antigas dos contratos;
- o seed antigo.

No fim, vale o C10: não sobra tabela, rota, pacote nem tela do catálogo antigo, e o depcruise passa.

**O que não sai:** os pedidos antigos. Os itens `pizza` e `product` já gravados continuam abrindo no painel (C9 e decisão 176). O retrato deles (`quote`) continua com o tipo que tem hoje.

## Banco

Migration nova, `drop_old_catalog`, que apaga:

| Pizza (001) | Produto (004) |
|---|---|
| `pizza_sizes`, `pizza_settings`, `pizza_flavors` | `product_categories`, `products`, `product_variants` |
| `price_tiers`, `price_tier_prices` | `product_option_groups`, `product_option_items`, `product_option_group_links` |
| `option_groups`, `option_items`, `option_item_prices` | |

- Apague na ordem das chaves estrangeiras: as tabelas filhas antes das mães.
- **Ficam:**
  - o `catalog_settings` (modo do esgotado, seção 5);
  - o `order_items` como está, com o `kind` aceitando `pizza`, `product` e `item`, e o `order_items_size_check`;
  - as migrations antigas, que são histórico.
- O `order_items` não tem chave estrangeira para as tabelas antigas (conferido em 11/12/2026). Confira de novo no `schema.sql` antes de escrever o drop.
- O comentário do topo diz por que é seguro: stage e prod ainda não têm cardápio antigo em uso (decisão 177: a 013 vem antes do deploy de stage).
- **`migrate:down`:** recria as 14 tabelas vazias, como estão hoje no `schema.sql`, com colunas, checks, chaves, índices, RLS, policies e grants. Os dados não voltam, e o comentário diz isso.
- O squawk barra `drop table`. Desligue só as regras que barrarem, com `squawk-ignore-file`, como na migration `menu`, e com o motivo no comentário.
- Valide com `begin; \i up; \i down; \i up; rollback;` num `psql -f`, com `lock_timeout` curto. Depois rode `npm run db:migrate`, regenere o `schema.sql` e os tipos (`db:types`) e rode o `typecheck`.

## API

- Apague `apps/api/src/modules/pizza-catalog/` e `apps/api/src/modules/product-catalog/`, com os testes.
- `app.ts`: saem os quatro `register*` dos módulos antigos. As rotas `/staff/pizza*`, `/staff/products*` e as leituras públicas do catálogo antigo deixam de existir.
- **`catalog-availability`:**
  - o `TARGETS` fica só com `menu_product`, `menu_variant` e `menu_option`;
  - os testes dos alvos antigos saem;
  - o que eles cobriam do modo do esgotado, das permissões e do tenant passa para os alvos novos, se ainda não estiver no `catalog-availability.menu.test.ts`;
  - sai também o `LegacyTarget` dos testes.
- **`orders`:**
  - o `placeOrder` aceita só `kind: 'item'`. Saem a cotação de pizza e de produto e os imports dos pacotes antigos;
  - o `orders.staff.mapper.ts` continua lendo `pizza` e `product` (C9).
- **Testes de pedido** (`orders/__tests__/fixtures.ts`, `orders.checkout.test.ts` e os que usam as fixtures: faça `grep`):
  - os pedidos passam a ser montados com o cardápio novo (`seedMenu`, pelo `index.ts` do `menu`);
  - um teste do C9 grava direto no banco um pedido com um item `pizza` e um `product`, com o retrato no formato de hoje, e confere que o painel os mostra;
  - se já existir um teste assim, ele passa a gravar direto em vez de chamar o `placeOrder`.
- **Seed** (`cli/dev-seed.ts`): saem o `seedPizzaCatalog` e o `seedProductCatalog`, e os campos `pizza` e `products` dos tenants.

## Contratos

- **`pizza.ts` e `product.ts` saem.** Antes, o que o resto usa muda de lugar:
  - para `menu.ts`: `PricingRule`, `FractionOptionPricing`, `FlavorColor`, `Availability` e `ReorderInput`. São as peças que a `cardapio/contratos-calculo` e a `cardapio/api-admin-base` mandaram importar e "a `remover-antigos` move";
  - para um arquivo novo, `legacy-quotes.ts`: `PizzaQuote`, `ProductQuote` e os esquemas de que eles dependem, com o comentário "retrato dos pedidos antigos (decisão 176)". O `orders.ts` importa de lá.
- **`orders.ts`:**
  - o `OrderItemInput` fica só com o ramo `item`;
  - o `StaffOrderItem` continua com os três ramos.
- **`catalog.ts`:** o `AvailabilityTarget` fica só com os três alvos `menu_*`. O teste do contrato muda de "oito alvos" para três.
- **`errors.ts`:** saem os códigos que só o código apagado usava. Faça `grep` por cada um em `apps` e `packages`. Se algum mapa de mensagens do admin ou da loja tiver a entrada, ela sai junto.
- Os testes em `packages/contracts/test` dos arquivos apagados saem. Os das peças movidas acompanham a peça.

## Ordem das opções no `quoteItem`

A 11a achou uma diferença entre as duas formas do item, no `packages/menu-pricing/src/quote.ts`:
- **com variação:** as opções saem na ordem dos grupos e, dentro de cada grupo, na do grupo;
- **com tamanho** (passo 12): saem na ordem em que chegaram no input.

A loja monta o input na ordem certa (`useSizedBuilder`), mas um cliente da API que mande outra ordem recebe a cotação fora de ordem. A forma com tamanho passa a ordenar como a com variação: grupos na ordem do item (4.5) e, dentro de cada grupo, a ordem do grupo. Uma opção por parte fica junto das outras do mesmo grupo, na ordem das partes.

- O formato do `MenuQuote` não muda, só a ordem.
- O preço não muda. Se um caso traduzido do `menu-pricing` mudar de valor, pare e relate.
- O pedido já gravado não muda: o retrato fica como está.
- Teste no `menu-pricing`: o input com as opções fora de ordem gera a cotação na ordem dos grupos.

## Pacotes e fronteiras

- Apague `packages/pizza-pricing/` e `packages/product-pricing/`.
- Tire as referências na raiz e nos `package.json` (`apps/api`), e nos `tsconfig` e configs de teste que os citem (`grep`).
- Rode `npm install` para atualizar o `package-lock.json` e inclua o lock no commit. Confira com `npm ci --ignore-scripts`.
- **`.dependency-cruiser.cjs`:**
  - saem as regras `pizza-pricing-only-contracts` e `product-pricing-only-contracts`;
  - saem os casos delas em `tools/depcruise/rules.test.ts`, e as fixtures em `tools/depcruise/fixtures/` que só serviam a elas;
  - a fixture `contracts/src/imports-pizza-pricing.ts` testa a regra `contracts-only-zod`: troque o import por `menu-pricing`, sem perder o caso.

## Docs

Como na tarefa anterior: se o lint `doc-paths` apontar caminho apagado, corrija só o caminho. A reescrita dos domínios é da `cardapio/aceite`.

## Fora do escopo

- Mudar o retrato dos pedidos antigos, ou migrar esses pedidos para `item`.
- Renomear o módulo `catalog-availability` ou as rotas `/staff/catalog/*`. Elas continuam sendo o esgotado.
- `docs/domains/` (tarefa `cardapio/aceite`).

## Testes

- Os testes apagados saem com o código deles. Liste as pastas, não teste por teste.
- Liste cada teste existente que mudou de dado ou de asserção, com o motivo.
- Testes novos:
  - o C9 com o pedido antigo gravado direto no banco;
  - o `placeOrder` com `kind: 'pizza'` dando `400`;
  - a ordem das opções do item com tamanho, no `menu-pricing`.

## Verificação

```
npm run format:check && npm run lint && npm run lint:sql && npm run typecheck && npm run depcruise && npm test && npm run e2e
```

Rode o e2e só com as portas 3000, 9000, 9002 e 9100 livres. Veja o dono de cada porta com `ss -ltnp` e `readlink /proc/<pid>/cwd`. Não mate nada: espere, por até ~25 min.

**C10:** o `grep` abaixo só pode achar as migrations antigas, o `legacy-quotes.ts`, o mapper do painel, comentários de origem ("copiado do `product-catalog`") e `dist/`. Cole o resultado na entrega.

```
grep -rlnE "pizza_flavors|pizza_sizes|price_tiers|product_categories|product_variants|product_option|\boption_(groups|items|item_prices)\b|pizza-pricing|product-pricing|pizza-catalog|product-catalog|PizzaItemInput|ProductItemInput" apps packages tools e2e --include=*.ts --include=*.vue --include=*.json --include=*.sql --include=*.cjs | grep -v node_modules
```

## Entrega

- Um commit, sem push.
- Na entrega:
  - as pastas e tabelas apagadas;
  - as peças movidas dos contratos;
  - os testes existentes que mudaram;
  - a validação da migration (up, down, up);
  - o resultado do `grep` do C10 e o do e2e;
  - toda decisão que esta tarefa não fixava.
