# T04 — Gravação do catálogo e seed de demonstração

> Spec 001: seção 4 (último parágrafo), seção 7.1 (dados), decisões 63 e 64 · Spec 000: 6.1, T05 (`dev:seed`) · Depende de: T01, T02, 000/T05 · Revisão Opus: não

> **Ajuste em relação à spec:** a gravação do catálogo nasce aqui, e não na 001b, porque o seed e os testes da T05 precisam dela (ajuste 2 do README).

## Objetivo

Uma única função grava um catálogo completo num tenant. O `dev:seed` usa essa função para dar aos dois tenants o cardápio de demonstração da seção 7.1, e os testes da T05 usam a mesma função e o mesmo dado.

## Arquivos

```
apps/api/src/modules/pizza-catalog/index.ts                   por ora só exporta seedPizzaCatalog, os seeds e os tipos de seed
apps/api/src/modules/pizza-catalog/pizza-catalog.repository.ts   insertPizzaCatalog(tx, data)
apps/api/src/modules/pizza-catalog/pizza-catalog.seed.ts      PizzaCatalogSeed (tipo), DEMO_PIZZA_SEED, seedPizzaCatalog(tx, data)
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.seed.test.ts
apps/api/src/cli/dev-seed.ts                                  + catálogo nos dois tenants; atualizar o comentário do topo
apps/api/src/cli/__tests__/dev-seed.test.ts                   + o snapshot passa a contar as linhas do catálogo (abaixo)
```

Sem relógio: `created_at` e `updated_at` usam o `default now()` do banco, como o resto do `dev:seed`.

**Antes de começar:** o `dev-seed.test.ts` roda contra o banco de desenvolvimento. Se ele falhar **antes** de qualquer mudança (por exemplo, com uma unidade criada à mão no admin), pare e avise; não altere o teste para acomodar esse dado.

## Formato do seed

As referências são por **nome**, não por id, para o dado ficar legível. A função gera os ids com `newId()` e resolve os nomes:

```ts
export interface PizzaCatalogSeed {
  settings?: Partial<{ pricingRule: PricingRule; fractionOptionPricing: FractionOptionPricing; allowMixedCategories: boolean }>;
  sizes: { name: string; slices: number; maxFlavors: number; diameterCm?: number; active?: boolean }[];   // active padrão: true
  tiers: { name: string; prices: Record<string /* nome do tamanho */, number> }[];
  flavors: {
    name: string; category: 'savory' | 'sweet'; tier: string;
    description?: string; color?: string; active?: boolean;        // color ausente = null (decisão 63)
  }[];
  optionGroups: {
    name: string; minSelect: number; maxSelect: number; allowPerFraction: boolean; active?: boolean;
    items: { name: string; prices: Record<string, number>; active?: boolean }[];
  }[];
}
```

`DEMO_PIZZA_SEED` traz **exatamente** os dados da seção 7.1, sem `settings`: 4 tamanhos, 3 faixas, 8 sabores com cor e descrição, os grupos Borda (Sem borda recheada, Catupiry, Cheddar) e Adicionais (Bacon, Azeitona preta).

## Detalhes

- **`sort` vem da ordem do array.** Cada lista grava `sort` = índice do item no array (os itens de um grupo, dentro do grupo). A loja ordena por `(sort, name)`, e a ordem da 7.1 é a do mockup, que não é alfabética.
- **`insertPizzaCatalog(tx: TenantTx, rows)`** recebe linhas já com ids e grava na ordem das FKs: tamanhos, faixas, preços de faixa, sabores, grupos, opções, preços de opção e settings (só se `settings` vier). Todas as linhas levam `tenant_id = tx.tenantId`.
- **Nome que não resolve** (uma faixa citada que não existe) → `throw`. É erro de programação no seed.
- **`seedPizzaCatalog`** não verifica a completude de 6.3. Os testes da T05 precisam conseguir montar catálogos incompletos ou com itens inativos. **Mas** `DEMO_PIZZA_SEED` é completo, e um teste prova isso.
- **`dev:seed`.** Depois de criar cada tenant, abre um `withTenant` próprio, **depois** das outras transações e sem aninhar (6.1), e chama `seedPizzaCatalog`:
  - `forno-alto`: `DEMO_PIZZA_SEED`;
  - `nonna-verde`: `{ ...DEMO_PIZZA_SEED, settings: { pricingRule: 'average' } }`.

  O dado de cada tenant fica na lista `TENANTS` do `dev-seed.ts`, ao lado do resto. A idempotência segue a da T05 da 000: se o tenant já existe, não faz nada.

## Critérios de aceite

- Seed no tenant A: os totais de linhas batem com a 7.1 (4 tamanhos, 3 faixas, 12 preços de faixa, 8 sabores, 2 grupos, 5 opções, 20 preços de opção e nenhuma linha em `pizza_settings`).
- O `sort` gravado segue a ordem da 7.1 (Calabresa 0 … Romeu e Julieta 7; Sem borda recheada 0 no grupo Borda).
- Os 8 sabores têm a `color` da 7.1.
- Com `settings: { pricingRule: 'average' }`, uma linha em `pizza_settings` com `average` e os outros dois campos no padrão.
- Com tenant B definido, nada do A aparece.
- Uma faixa inexistente citada num sabor → `throw` e nada gravado (a transação reverte).
- `DEMO_PIZZA_SEED` tem preço para todo par (faixa × tamanho ativo) e (opção × tamanho ativo).
- `dev:seed` duas vezes seguidas não duplica nada; depois dele, os dois tenants têm catálogo. No `dev-seed.test.ts`, o `snapshot(slug)` ganha `pizza: { sizes, tiers, flavors, items, settingsRule }`, e a asserção espera `4, 3, 8, 5` nos dois tenants, com `settingsRule` `null` (sem linha) no `forno-alto` e `'average'` no `nonna-verde`.

## Fora do escopo

Leitura do catálogo e rotas (T05), CRUD do admin (001b).
