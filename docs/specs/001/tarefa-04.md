# T04 — Gravação do catálogo para seed e testes

> Spec 001: seção 4 (último parágrafo), seção 7 (dados) · Spec 000: 6.1, T05 (`dev:seed`) · Depende de: T01, T02, 000/T05 · Revisão Opus: não

> **Ajuste em relação à spec:** a gravação do catálogo nasce aqui, e não na 001b, porque o seed e os testes da T05 precisam dela (ajuste 2 do README).

## Objetivo

Uma única função grava um catálogo completo num tenant. O `dev:seed` usa essa função para dar ao `forno-alto` o catálogo da seção 7, e os testes da T05 usam a mesma função.

## Arquivos

```
apps/api/src/modules/pizza-catalog/index.ts                   por ora só exporta seedPizzaCatalog e os tipos de seed
apps/api/src/modules/pizza-catalog/pizza-catalog.repository.ts   insertPizzaCatalog(tx, data)
apps/api/src/modules/pizza-catalog/pizza-catalog.seed.ts      PizzaCatalogSeed (tipo), FORNO_ALTO_PIZZA_SEED, seedPizzaCatalog(tx, data, clock)
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.seed.test.ts
apps/api/src/cli/dev-seed.ts                                  + catálogo do forno-alto
```

## Formato do seed

As referências são por **nome**, não por id, para o dado ficar legível. A função gera os ids com `newId()` e resolve os nomes:

```ts
export interface PizzaCatalogSeed {
  settings?: Partial<{ pricingRule: PricingRule; fractionOptionPricing: FractionOptionPricing; allowMixedCategories: boolean }>;
  sizes: { name: string; slices: number; maxFlavors: number; diameterCm?: number; active?: boolean }[];   // active padrão: true
  tiers: { name: string; prices: Record<string /* nome do tamanho */, number> }[];
  flavors: { name: string; category: 'savory' | 'sweet'; tier: string; description?: string; active?: boolean }[];
  optionGroups: {
    name: string; minSelect: number; maxSelect: number; allowPerFraction: boolean; active?: boolean;
    items: { name: string; prices: Record<string, number>; active?: boolean }[];
  }[];
}
```

`FORNO_ALTO_PIZZA_SEED` traz exatamente os dados da seção 7: Média e Grande; Tradicional e Especial; Calabresa, Margherita, 4 Queijos e Chocolate; os grupos Borda (Sem borda recheada, Catupiry) e Adicionais (Bacon).

## Detalhes

- **`insertPizzaCatalog(tx: TenantTx, rows)`** recebe linhas já com ids e grava na ordem das FKs: tamanhos, faixas, preços de faixa, sabores, grupos, opções, preços de opção e settings (só se `settings` vier). Todas as linhas levam `tenant_id = tx.tenantId`.
- **Nome que não resolve** (uma faixa citada que não existe) → `throw`. É erro de programação no seed.
- **`seedPizzaCatalog`** não verifica a completude de 6.3. Os testes da T05 precisam conseguir montar catálogos incompletos ou com itens inativos. **Mas** `FORNO_ALTO_PIZZA_SEED` é completo, e um teste prova isso.
- **`dev:seed`.** Depois de criar o `forno-alto`, abre um `withTenant` próprio, **depois** das outras transações e sem aninhar (6.1), e chama `seedPizzaCatalog`. A idempotência segue a da T05: se o tenant já existe, não faz nada. O `nonna-verde` fica sem catálogo.

## Critérios de aceite

- Seed no tenant A: os totais de linhas batem com o seed (2 tamanhos, 2 faixas, 4 preços de faixa, 4 sabores, 2 grupos, 3 opções, 6 preços de opção).
- Com tenant B definido, nada do A aparece.
- Uma faixa inexistente citada num sabor → `throw` e nada gravado (a transação reverte).
- `FORNO_ALTO_PIZZA_SEED` tem preço para todo par (faixa × tamanho ativo) e (opção × tamanho ativo).
- `dev:seed` duas vezes seguidas não duplica nada.

## Fora do escopo

Leitura do catálogo e rotas (T05), CRUD do admin (001b).
