# Spec 001 — Catálogo de pizzas e montador

> Épico: Catálogo · Status: pronta para quebrar em tarefas
> Mockup de referência: canvas "FoodFlow — Loja e montador de pizza" (artboards Montador)
> Renumere se o repositório já tiver specs.

## Objetivo

O restaurante cadastra tamanhos, sabores, bordas e adicionais uma vez, e o cliente monta a pizza na loja vendo a pizza dividida e o preço calculado por uma regra explícita. O servidor recalcula tudo; o preço mostrado no cliente é só exibição.

## Glossário

| Termo | Significado |
|---|---|
| Tamanho | Pequena, Média... Define quantos sabores cabem e quantas fatias tem |
| Sabor | Calabresa, Margherita... Pertence a uma categoria (salgada, doce) e a uma faixa de preço |
| Faixa de preço | Tradicional, Especial, Doce... Tem um preço por tamanho |
| Fração | Cada parte da pizza. Com k sabores escolhidos, cada fração vale 1/k |
| Grupo de opções | Borda, Adicionais... Tem mínimo e máximo de escolhas |
| Opção | Catupiry, Bacon... Tem um preço por tamanho |

## Modelo de dados

Todas as tabelas têm `tenant_id` e FKs compostas `(tenant_id, id)` (decisão 12). Dinheiro em centavos inteiros (decisão 13).

```
pizza_sizes        id, tenant_id, name, diameter_cm?, slices, max_flavors, sort, active
price_tiers        id, tenant_id, name, sort
price_tier_prices  tenant_id, tier_id, size_id, price_cents          PK (tenant_id, tier_id, size_id)
pizza_flavors      id, tenant_id, name, description, category ('savory'|'sweet'), tier_id, image_url?, sort, active
option_groups      id, tenant_id, name, min_select, max_select, allow_per_fraction, sort, active
option_items       id, tenant_id, group_id, name, sort, active
option_item_prices tenant_id, item_id, size_id, price_cents          PK (tenant_id, item_id, size_id)
pizza_settings     tenant_id (PK), pricing_rule, fraction_option_pricing, allow_mixed_categories
```

Configurações da pizzaria (`pizza_settings`):

| Campo | Valores | Padrão |
|---|---|---|
| `pricing_rule` | `highest` (sabor mais caro) · `average` (média das frações) | `highest` |
| `fraction_option_pricing` | `full` (adicional cobra o preço cheio mesmo em uma fração) · `proportional` (cobra pela parte da pizza que leva o adicional) | `full` |
| `allow_mixed_categories` | salgado e doce na mesma pizza | `true` |

Regras do cadastro:

- `slices` e `max_flavors` são configurados por tamanho (`slices >= 1`, `1 <= max_flavors <= 4`).
- Todo par (faixa × tamanho ativo) precisa de preço. Todo par (opção × tamanho ativo) precisa de preço, que pode ser 0.
- Borda é um grupo com `min_select = 1`, `max_select = 1`, `allow_per_fraction = false` e uma opção "Sem borda recheada" de preço 0.
- Adicionais é um grupo com `min_select = 0`, e `allow_per_fraction` fica a critério da pizzaria.
- "Proporcional" não é uma terceira regra de preço de sabor: como as frações são iguais, ela dá o mesmo resultado que `average`, já que a média conta sabores repetidos.

## Comportamento do montador (loja)

1. **Passo 1 · Tamanho e sabores**
   - O cliente escolhe o tamanho. A quantidade de sabores vai de 1 a `max_flavors`.
   - Salgadas e doces aparecem em abas separadas. Se `allow_mixed_categories = false`, escolher um sabor de uma categoria desabilita a outra aba e explica o motivo.
   - O mesmo sabor pode ocupar mais de uma fração. Calabresa + Calabresa + Margherita aparece como "2/3 Calabresa · 1/3 Margherita".
   - Cada fração é uma posição própria. Duas frações de Calabresa são posições diferentes, então uma pode ter adicional e a outra não.
   - **Trocar para um tamanho menor:** se os sabores escolhidos passam do novo `max_flavors`, o cliente vê "A Média cabe 2 sabores. Qual quer tirar?" e escolhe quais saem. Se cancelar, o tamanho não muda.
   - Só avança para o passo 2 com pelo menos 1 sabor.
2. **Passo 2 · Borda e adicionais**
   - Borda: escolha única, obrigatória, com "Sem borda" pré-selecionada.
   - Adicionais: em grupo com `allow_per_fraction = true`, o cliente escolhe se o adicional vai na pizza inteira ou em frações específicas.
3. A pizza desenhada, o resumo e o total ficam visíveis o tempo todo e são atualizados a cada escolha.
4. O texto da regra de preço aparece para o cliente: "Mais de um sabor: você paga o preço do sabor mais caro" ou "...a média dos preços".

## Cálculo do preço (servidor)

```
k        = número de frações (sabores escolhidos, contando repetições)
p_i      = preço da faixa do sabor da fração i no tamanho escolhido
base     = highest → max(p_i)
           average → round_half_up(soma(p_i) / k)
opção inteira        = preço da opção no tamanho
opção em m frações   = full         → preço da opção no tamanho
                       proportional → round_half_up(preço × m / k)
unitário = base + soma das opções
total    = unitário × quantidade
```

O mesmo adicional na pizza inteira e também numa fração é inválido. O carrinho aceita um ou outro.

## Critérios de aceite (casos de teste)

Dados: Média (max 2), Grande (max 3). Tradicional M = 4990, G = 6490. Especial M = 5790, G = 7490. Catupiry M = 800. Bacon M = 600, G = 800.

| # | Cenário | Esperado |
|---|---|---|
| 1 | M, Calabresa (T) + 4 queijos (E), `highest` | base 5790 |
| 2 | Mesmo do 1, `average` | base 5390 |
| 3 | G, Calabresa + Calabresa + 4 queijos, `average` | base round((6490+6490+7490)/3) = 6823 |
| 4 | G, só Calabresa | k = 1, fração "Inteira", base 6490 |
| 5 | M, 3 sabores | 422 `TOO_MANY_FLAVORS` |
| 6 | 0 sabores | 422 `NO_FLAVORS` |
| 7 | Salgado + doce com `allow_mixed_categories = false` | 422 `MIXED_CATEGORIES_NOT_ALLOWED` |
| 8 | Duas bordas | 422 `OPTION_GROUP_MAX_EXCEEDED` |
| 9 | Nenhuma borda escolhida | 422 `OPTION_GROUP_MIN_NOT_MET` |
| 10 | Borda em uma fração | 422 `OPTION_NOT_ALLOWED_PER_FRACTION` |
| 11 | G, 3 frações, Bacon só na fração 1, `full` | +800 |
| 12 | Mesmo do 11, `proportional` | +round(800 × 1/3) = +267 |
| 13 | Bacon na pizza inteira e também na fração 1 | 422 `OPTION_DUPLICATED` |
| 14 | Sabor inativo ou de outro tenant | 422 `FLAVOR_NOT_FOUND` (nunca revela que o sabor existe em outro tenant) |
| 15 | Preço enviado pelo cliente diferente do calculado | ignorado; vale o do servidor |
| 16 | Tamanho sem preço para a faixa de algum sabor | 422 `PRICE_NOT_CONFIGURED` |
| 17 | Na loja: G com 3 sabores → troca para M | pergunta qual remover; cancelar mantém G |

## Contrato

```ts
// packages/contracts/src/catalog/pizza.ts
export const PizzaFractionInput = z.object({
  position: z.number().int().min(0),        // 0..k-1
  flavorId: z.string().uuid(),
});

export const PizzaOptionInput = z.object({
  itemId: z.string().uuid(),
  fractions: z.array(z.number().int().min(0)).optional(), // ausente = pizza inteira
});

export const PizzaItemInput = z.object({
  sizeId: z.string().uuid(),
  fractions: z.array(PizzaFractionInput).min(1).max(4),
  options: z.array(PizzaOptionInput).default([]),
  quantity: z.number().int().min(1).max(50),
  notes: z.string().max(140).optional(),
});

export const PizzaQuote = z.object({
  unitPriceCents: z.number().int(),
  baseCents: z.number().int(),
  optionsCents: z.number().int(),
  pricingRule: z.enum(['highest', 'average']),
  fractions: z.array(z.object({ position: z.number(), flavorId: z.string(), label: z.string() })), // "2/3 Calabresa"
});
```

Endpoints:

- `GET /storefront/:storeSlug/catalog/pizza`: tamanhos, faixas e preços, sabores, grupos de opções e `pizza_settings` públicos, numa só resposta e com cache.
- `POST /storefront/:storeSlug/pizza/quote`: recebe um `PizzaItemInput` e devolve um `PizzaQuote` ou um erro 422 dos listados acima. O carrinho e a criação do pedido usam a mesma função de cálculo.
- Admin: CRUD de tamanhos, faixas e preços, sabores, grupos e opções, e `PUT /admin/pizza-settings`.

Snapshot no pedido (decisão 14): nome do tamanho, frações com sabor, rótulo e preço da faixa, opções com escopo (inteira ou frações) e preço, regra aplicada, unitário. Um pedido antigo nunca é recalculado.

## Onde mora

- Cálculo e validação: `modules/catalog/domain/pizza-pricing.ts`, uma função pura que recebe o catálogo e a entrada e devolve o preço ou um erro, sem I/O. É ela que os testes 1 a 16 exercitam.
- Loja: o montador consome `catalog/pizza` e mostra o preço calculado no cliente com a mesma função (importada de `packages/`). Antes de adicionar ao carrinho, confirma o valor em `/quote`.

## Fora do escopo

- Preço por sabor sobrescrevendo a faixa
- Disponibilidade e preço por unidade (o catálogo é do tenant)
- Imagens geradas da pizza; o desenho é SVG por fração
- Combos e promoções, cupons
- Produtos que não são pizza (bebidas etc.), que ficam na spec de produtos simples
- Repetição de sabor como configuração; no MVP é sempre permitida

## Em aberto

- Catálogo por unidade: um tenant com duas unidades pode ter cardápios diferentes? Por ora, não.
- Limite de adicionais por fração além do `max_select` do grupo.
