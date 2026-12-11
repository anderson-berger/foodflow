# `cardapio/disponibilidade`: o esgotado no cardápio novo

> Spec [013](../013-cardapio-unificado.md): seções 4.5 ("Esgotado no combo"), 5, 7 e 8, e as decisões 88, 89 e 173. Critérios: C5 (esgotar pelo admin) e C11 (esta tela).
> Depende de: `cardapio/api-admin-opcoes` e `loja/cardapio-telas` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/cardapio-disponibilidade` · Commit: `feat(catalogo): esgotado no cardápio novo (cardapio/disponibilidade)`

## Objetivo

A **Disponibilidade hoje** passa a ler e a esgotar o cardápio novo, que é o que a loja vende desde a 9b.

As tabelas `menu_products`, `menu_variants` e `menu_option_items` já têm `sold_out` e `sold_out_until` (migration da 013). O `StaffMenu` e o `PublicMenu` já calculam o esgotado efetivo. Falta:
- o alvo novo no `PUT /staff/catalog/availability`;
- a tela do admin lendo o `StaffMenu`.

## API

**Contrato** (`packages/contracts/src/catalog.ts`): o `AvailabilityTarget` ganha `menu_product`, `menu_variant` e `menu_option`. Os alvos antigos ficam até a tarefa 11.

**Módulo `menu`:** três funções de gravação, exportadas pelo `index.ts`, com a mesma assinatura das do `product-catalog`:
- `setMenuProductSoldOut(tx, id, soldOut, until)`;
- `setMenuVariantSoldOut(tx, id, soldOut, until)`;
- `setMenuOptionItemSoldOut(tx, id, soldOut, until)`.

Elas gravam só `sold_out` e `sold_out_until`, sem mexer na `version`, como as do molde. Cada uma devolve `true` se achou a linha.

**`catalog-availability`:** o mapa `TARGETS` ganha os três alvos, com os códigos de não achado: `product_not_found`, `variant_not_found` e `option_not_found`.

**Opção de combo:** a opção que aponta para uma variação (`variant_id` preenchido) não se esgota sozinha. Ela segue a variação e o produto (4.5). Esgotar uma opção de combo pelo `menu_option` dá `422 option_not_found`, como se ela não existisse para este alvo. A gravação filtra por `variant_id is null`.

**A permissão não muda:** `catalog.toggle_availability`. O atendente esgota.

**O modo "até amanhã ou até reativar"** (`catalog_settings`) vale igual para os alvos novos, pelo `soldOutUntil` que já existe.

## Admin (`/cardapio/disponibilidade`)

- `modules/catalog-availability/availability.ts`: o `availabilityRows` passa a receber o `StaffMenu`. Saem a pizza e o produto antigos, e entra o cardápio novo:
  - uma seção por categoria ativa, na ordem dela, com os produtos ativos na ordem da 4.3 (destaques, depois o nome em pt-BR);
  - cada produto numa linha (`menu_product`). Logo abaixo, as variações ativas, com o produto como `parent` (`menu_variant`). Se o produto tem uma variação só, essa linha não aparece: o produto já basta;
  - uma seção "Adicionais", com as opções ativas de grupos ativos que não são combo (`menu_option`), e o grupo como `parent`.
- A página lê `api.getStaffMenu()` no lugar dos dois catálogos antigos. O resto da tela não muda: busca, filtro, "Volta às 05:00" e o modo do esgotado.
- O produto esgotado deixa as variações dele esgotadas na loja. Na tela, cada linha mostra só o próprio esgotado.

## Loja

Nada muda no código. A 9b já mostra o esgotado do `PublicMenu`. O e2e confere que esgotar pelo admin aparece na loja.

## Fora do escopo

- Apagar os alvos antigos, o `setFlavorSoldOut` e as funções do `product-catalog`. Isso é da tarefa 11.
- O esgotado por ingrediente (decisão 164).

## Testes

- **API** (`apps/api/src/modules/catalog-availability/__tests__/`, no molde dos atuais):
  - cada alvo novo esgota e reativa, com o `until` do modo;
  - os ids inexistentes e os de outro tenant dão `422` com o código do alvo;
  - a opção de combo dá `option_not_found`;
  - o atendente esgota, e a falta de permissão dá `403`;
  - o `StaffMenu` e o `PublicMenu` refletem o esgotado. No `PublicMenu`, a opção de combo da variação esgotada aparece esgotada (C5).
- **Admin:** o `availabilityRows` com o `StaffMenu` (ordem, variação única escondida, combo fora, inativos fora). Liste na entrega os testes existentes que mudaram.
- **e2e:** o spec que hoje passa pela Disponibilidade, se houver (faça um `grep`), passa a usar o cardápio novo. Um teste novo esgota a Coca-Cola 2 L no admin e confere:
  - a variação esgotada na loja;
  - a opção "Coca-Cola 2 L" do Combo Calabresa esgotada.

  Ao reativar, as duas voltam. Rode o e2e só com as portas 3000, 9000, 9002 e 9100 livres. Veja o dono de cada porta com `ss -ltnp` e `readlink /proc/<pid>/cwd`. Não mate nada: espere, por até ~25 min.

## Capturas (C11)

A tela a 1440 e a 390 px, com um produto e uma variação esgotados, olhada. Suba o dev só com as portas livres. Pare o dev no fim, e confira com `ss`.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test && npm run e2e
```

## Entrega

- Um commit, sem push.
- Na entrega:
  - os arquivos;
  - os testes existentes que mudaram;
  - as capturas;
  - o resultado do e2e;
  - toda decisão que esta tarefa não fixava.
