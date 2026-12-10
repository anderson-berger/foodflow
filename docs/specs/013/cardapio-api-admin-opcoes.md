# `cardapio/api-admin-opcoes`: grupos, opções, ligações, combo e modelo de pizzaria

> Spec [013](../013-cardapio-unificado.md): seções 4.5, 5 (regras da API), 6 (admin) e 7, e as decisões 163, 171, 172, 173 e 174. Critérios: C4, e C8 na parte da API.
> Depende de: `cardapio/api-admin-produtos` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/cardapio-api-admin-opcoes` · Commit: `feat(menu): grupos, opções, combo e modelo de pizzaria (cardapio/api-admin-opcoes)`
> Escrita junto com a `cardapio/api-admin-produtos`.

## Objetivo

A última parte da API do admin do cardápio novo:
- grupos de opções, opções e preços por tamanho;
- ligações de grupo com categoria e com produto;
- o combo;
- o "mínimo atendível";
- o modelo de pizzaria (`POST /staff/menu/starter/pizzeria`).

O `StaffMenu` passa a trazer `optionGroups`, e as categorias e os produtos passam a trazer `optionGroupIds`.

## Moldes

- `apps/api/src/modules/product-catalog/` (grupos, opções, ligações, `product-catalog.groups.ts` e testes) e `apps/api/src/modules/pizza-catalog/` (opção com preço por tamanho, `allowPerFraction`).
- O módulo `menu` (tarefas anteriores): estenda os arquivos. Se o `menu.service.ts` passar de ~800 linhas, divida por assunto (`menu.options.service.ts`, `menu.starter.ts`) e conte na entrega.
- Não crie arquivos `menu.public.*` nem `menu.seed.ts`, que são de outra tarefa.

## Contratos (seção "Admin" de `menu.ts`)

```ts
export const MenuOptionItem = z.object({
  id, groupId,
  name: z.string().nullable(),            // null no combo
  priceCents: cents.nullable(),           // sem grade: o preço (no combo, o acréscimo); com grade: null
  prices: z.array(SizePrice),             // com grade: por tamanho; sem grade: []
  variantId: z.uuid().nullable(),         // só no combo
  sort, active, availability: Availability, version, ...timestamps,
});
export const MenuOptionGroup = z.object({
  id, name, minSelect, maxSelect, gridId: z.uuid().nullable(), allowPerPart,
  sort, active, items: z.array(MenuOptionItem) /* por (sort, name) */, version, ...timestamps,
});
// StaffMenu ganha: optionGroups (por (sort, name)).
// MenuCategory e MenuProduct ganham: optionGroupIds (na ordem da ligação).
```

**Entradas:**
- `CreateMenuOptionGroupInput`: `name`, `minSelect`, `maxSelect`, `gridId?` e `allowPerPart` (default `false`).
- `UpdateMenuOptionGroupInput`: `name`, `minSelect`, `maxSelect`, `allowPerPart` e `active`, parciais, mais `version`. O `gridId` não muda depois de criado.
- `CreateMenuOptionItemInput`, numa destas três formas:
  - `{ name, prices }` para grupo de grade;
  - `{ name, priceCents }` para grupo sem grade;
  - `{ variantId, priceCents }` para o combo.
  - Molde da validação: o `price_mode_invalid` da tarefa anterior.
- `UpdateMenuOptionItemInput`: `name`, `priceCents`, `prices` e `active`, parciais, mais `version`. O `variantId` não muda.
- `SetOptionGroupLinksInput`: `groupIds`, de 0 a 20, sem repetir, na ordem.

## Códigos novos em `errors.ts`

| Código | Status | Mensagem |
|---|---|---|
| `option_group_grid_mismatch` | 422 | Este grupo não serve para essa categoria ou produto |
| `combo_nesting_not_allowed` | 422 | Um combo não pode ter outro combo |
| `menu_not_empty` | 409 | O cardápio já tem itens: o modelo só entra num cardápio vazio |

`option_group_not_found`, `option_not_found`, `option_group_unsatisfiable`, `variant_not_found`, `price_mode_invalid` e `prices_incomplete` já existem.

## Rotas

Todas com `catalog.manage`.

| Rota | O que faz |
|---|---|
| `POST /staff/menu/option-groups` · `PATCH /staff/menu/option-groups/:groupId` · `PUT /staff/menu/option-groups/order` | Grupo |
| `POST /staff/menu/option-groups/:groupId/items` · `PATCH /staff/menu/option-items/:itemId` · `PUT /staff/menu/option-groups/:groupId/items/order` | Opção |
| `PUT /staff/menu/categories/:categoryId/option-groups` · `PUT /staff/menu/products/:productId/option-groups` | Ligações (a lista inteira, na ordem) |
| `POST /staff/menu/starter/pizzeria` | Modelo de pizzaria. Responde `201` com o `StaffMenu` |

## Regras do serviço

**Grupo:**
- `gridId` inexistente: `grid_not_found`.
- `allowPerPart` sem grade: `price_mode_invalid` (o banco também recusa).

**Opção:**
- **Forma pelo grupo:**
  - grupo de grade só aceita `{ name, prices }`;
  - grupo sem grade aceita `{ name, priceCents }` ou `{ variantId, priceCents }`;
  - fora disso, `price_mode_invalid`.
- **Preços da opção de grade:** passam pelo `assertCoversActiveSizes` da grade do grupo. O ativar tamanho da `api-admin-base` já conta essas opções.
- **Combo** (decisão 173):
  - variação inexistente: `variant_not_found`;
  - se o produto da variação tem algum grupo ligado com opção de combo (ele próprio é combo), `combo_nesting_not_allowed`;
  - se o grupo já está ligado a um produto que é ele mesmo alvo de uma opção de combo, também `combo_nesting_not_allowed`.

**Ligações (4.5, C4):**
- **Grupo de grade:** só em categoria com a mesma grade, ou em produto de categoria com a mesma grade.
- **Grupo sem grade:** em qualquer categoria ou produto, menos quando tem opção de combo. Nesse caso, só em categoria sem grade ou em produto de categoria sem grade.
- **Criar uma opção de combo** num grupo já ligado a algo de grade: `option_group_grid_mismatch`.
- Fora disso, `option_group_grid_mismatch`.
- Grupo inexistente na lista: `option_group_not_found`. Repetido: `400` pelo Zod.

**Mínimo atendível:** a regra de `product-catalog.groups.ts`, copiada para o módulo (os módulos não se importam). Vale ao:
- editar `minSelect` e `active` do grupo;
- criar, ativar e desativar opção.

**Trava:** em toda gravação desta tarefa, menos nos reordenamentos.

**Ordem:**
- grupos e opções por `sort` (decisão 171);
- criar põe no fim;
- a ligação guarda a ordem enviada em `sort`.

**Mover um produto de categoria** (tarefa anterior): continua permitido só entre categorias com a mesma grade, então as ligações de grade do produto continuam válidas. Não há regra nova.

## Modelo de pizzaria (decisão 174, C8)

- **Recusa:** se o tenant já tem alguma grade ou categoria, `409 menu_not_empty`.
- **Cria, numa transação só, com a trava:**
  - **Grade "Pizza":** sabor e sabores, `highest`, `full`, misturar categorias. Os tamanhos, todos **ativos**:
    - Broto: 25 cm, 4 fatias, 1 parte;
    - Média: 30 cm, 6 fatias, 2 partes;
    - Grande: 35 cm, 8 fatias, 3 partes.
  - **Categorias:** "Pizzas salgadas" e "Pizzas doces", com a grade, nessa ordem.
  - **Grupo de grade "Borda":** mín. 0, máx. 1, ligado às duas categorias, com as opções:
    - "Catupiry" a 800, 1000 e 1200;
    - "Cheddar" a 800, 1000 e 1200;
    - "Chocolate" a 800, 1000 e 1200.
  - **Ingredientes comuns** (lista abaixo).
- **Não cria** faixa, produto, nem categoria sem grade. O dono cadastra os sabores com preço próprio ou cria faixas.

**Lista de ingredientes comuns (para aprovação do usuário no PR):**

Mussarela, Calabresa, Cebola, Tomate, Manjericão, Orégano, Azeitona, Presunto, Ovo, Ervilha, Milho, Palmito, Catupiry, Cheddar, Provolone, Parmesão, Gorgonzola, Frango desfiado, Bacon, Pepperoni, Lombo canadense, Atum, Champignon, Pimentão, Rúcula, Tomate seco, Alho, Brócolis, Chocolate, Morango, Banana, Canela, Goiabada, Leite condensado.

O texto da lista fica numa constante exportada (`PIZZERIA_STARTER`), para a revisão e para o teste.

## Testes

- **Grupos e opções:**
  - criar nas três formas;
  - `price_mode_invalid` em cada forma errada;
  - opção de grade sem um tamanho ativo: `prices_incomplete`;
  - `allowPerPart` sem grade recusado.
- **Combo:**
  - criar uma opção que aponta para a variação da Coca;
  - `variant_not_found`;
  - combo de combo: `combo_nesting_not_allowed` (nos dois sentidos).
- **Ligações** (C4):
  - grupo de grade em categoria de grade: ok;
  - em categoria sem grade e em produto sem grade: `option_group_grid_mismatch`;
  - grupo com combo em produto de grade: `option_group_grid_mismatch`;
  - ordem guardada;
  - `optionGroupIds` no `StaffMenu`.
- **Mínimo atendível:** os casos do molde.
- **Ativar tamanho:** uma opção de grade sem preço no tamanho aparece nas pendências. O teste já existe com SQL; troque a fixture pela rota.
- **Modelo de pizzaria** (C8, API):
  - num cardápio vazio, cria a grade, as categorias, a borda e os ingredientes da lista;
  - de novo: `409 menu_not_empty`;
  - com uma categoria qualquer já criada: `409`;
  - depois do modelo, criar um sabor com preço próprio pelo `POST /staff/menu/products` funciona.
- **Permissão, `version`, isolamento e concorrência:** como nas tarefas anteriores, incluindo as rotas novas nas matrizes.

## Não fazer

- Rotas públicas, seed de demonstração e pedido.
- Esgotado: fica na `cardapio/disponibilidade`.
- Cardápio antigo, admin e loja.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

## Pronto quando

- As rotas respondem com os contratos novos, e os testes acima passam.
- O C4 e o C8 (API) estão cobertos.
- O `api-client` expõe as chamadas novas.
- Nenhum arquivo do cardápio antigo mudou.
