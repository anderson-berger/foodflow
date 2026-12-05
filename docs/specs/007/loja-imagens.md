# `loja/imagens` — Logo, capa e fotos na loja de hoje

> Spec [007](../007-aparencia.md): seções 2 (itens 5 e 7), 4 e 6.1 · Decisão 120 · Depende de: `catalogo/fotos-api` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-imagens` · Commit: `feat(loja): logo, capa e fotos na loja (loja/imagens)`
> Escrita contra a `feat/catalogo-fotos-api` em `3da4d28`, que vai para a `main` no mesmo PR deste arquivo.

## Objetivo

A loja de hoje mostra o logo e a capa no topo, e a foto no cartão do produto e do sabor (seção 4 da spec). O desenho é o mínimo, porque a 003b refaz as telas. Sem imagem, a loja fica como está hoje: a sigla no lugar do logo e o desenho do sabor no lugar da foto (seção 2, item 7). O tema **não** é aplicado (003b). Nenhum contrato e nenhuma rota mudam: `appearance` já vem no `PublicStore` (`aparencia/api`) e `photoUrl` já vem nos catálogos públicos (`catalogo/fotos-api`).

## Arquivos

```
apps/loja/src/modules/pizza-builder/components/StoreHeader.vue    logoUrl e coverUrl
apps/loja/src/pages/StorePage.vue                                  passa a appearance ao StoreHeader
apps/loja/src/modules/products/components/ProductCard.vue          foto do produto
apps/loja/src/modules/pizza-builder/components/FlavorMenuList.vue  foto do sabor
apps/loja/src/modules/products/components/FeaturedList.vue         foto do sabor em destaque
```

O produto em destaque já usa o `ProductCard`, então ganha a foto sem mudança no `FeaturedList`.

## Regras

**Endereço.** O `src` é a URL que a API manda (`/img/t/...`), sem montar nada. Em dev, o proxy `/img` da loja já leva à API (decisão 120).

**Capa.** No topo do `StoreHeader`, acima da sigla e do nome. A largura é a da página, com `aspect-ratio: 8 / 3` e `object-fit: cover`. Sem `coverUrl`, nada aparece e o topo fica como hoje.

**Logo.** Ocupa o lugar da sigla, com a mesma medida (56 × 56) e o mesmo raio. Sem `logoUrl`, a sigla continua. O `StoreHeader` recebe `logoUrl` e `coverUrl` como props. A `StorePage` passa `storefront.store.appearance.logoUrl` e `.coverUrl`.

**Foto do produto.** No `ProductCard`, à direita do texto, 80 × 80, com `object-fit: cover` e cantos arredondados. Sem `photoUrl`, o cartão fica como hoje, sem espaço reservado. O produto esgotado mantém a foto, com a mesma opacidade do cartão.

**Foto do sabor no cardápio.** No `FlavorMenuList`, a foto ocupa o lugar da bolinha de cor (`flavor__dot`), em 56 × 56 e redonda. Sem `photoUrl`, a bolinha continua. O `rows` ganha `photoUrl: flavor.photoUrl`.

**Foto do sabor em destaque.** O item de sabor do `FeaturedList` não tem bolinha. Com `photoUrl`, a foto entra à direita do texto, como no `ProductCard` (80 × 80). Sem `photoUrl`, o item fica como hoje.

**Todas as imagens:**

- `alt=""`: o nome está ao lado, e a imagem é decorativa. Não ponha `aria-hidden` no logo: o teste da sigla procura `header [aria-hidden="true"]`.
- `width` e `height` no elemento, com a medida exibida, para a página não pular ao carregar.
- `loading="lazy"` nas fotos de produto e de sabor. Não use no logo nem na capa, que estão no topo.
- Nenhuma cor nova. Se precisar de cor, ela vai em `tokens.css` (o `npm run lint` reprova cor fora dele).

## Critérios

| # | Caso | Esperado |
|---|---|---|
| L1 | Loja com `logoUrl` e `coverUrl` nulos | O topo como hoje: a sigla e nenhum `img` no `header` |
| L2 | Com `logoUrl` | Um `img` com esse `src` no lugar da sigla; a sigla não aparece |
| L3 | Com `coverUrl` | Um `img` de capa com esse `src`, antes do nome; o nome e o estado continuam |
| L4 | Produto com `photoUrl` · produto sem | `img` com o `src`, `alt=""` e `loading="lazy"` no cartão · nenhum `img` no cartão |
| L5 | Sabor com `photoUrl` no cardápio · sabor sem | `img` com o `src` no lugar da bolinha · a bolinha, como hoje |
| L6 | Sabor em destaque com `photoUrl` · sem | `img` com o `src` no item do destaque · nenhum `img` no item |
| L7 | Produto em destaque com `photoUrl` | A foto aparece, pelo `ProductCard` |

Teste novo: `apps/loja/src/__tests__/StorePage.images.test.ts`, no molde do `StorePage.products.test.ts`. Use o `FORNO_ALTO_STORE`, o `DEMO_CATALOG` e o `DEMO_PRODUCT_CATALOG` de `@foodflow/store-core/testing`, com cópias que trocam só a `appearance` ou a `photoUrl` de um item. Não mude as fixtures comuns.

### Testes que mudam

Nenhum. Os testes atuais usam imagens nulas e o topo segue igual. Se algum teste mudar de asserção, pare e relate. Nenhum e2e muda: o e2e com imagem é a `aparencia/aceite` (V10).

## Roteiro manual

Faça-o com `npm run dev`. Ponha as imagens pela API, com o fluxo das tarefas anteriores, ou pela tela da `admin/aparencia` se ela já estiver na `main`. Relate qual dos dois usou.

1. Abra a loja sem nenhuma imagem: ela fica igual à de hoje.
2. Ponha logo e capa: o topo mostra os dois. Confira num celular estreito (360 px) e no computador.
3. Ponha a foto de um produto e de um sabor: aparecem no cartão e no destaque, e os outros itens ficam como estão.
4. Remova o logo: a sigla volta.

## Fora do escopo

- A foto no diálogo do produto (`ProductDialog`) e no montador (`FlavorPicker`): a 003b refaz as duas telas.
- Aplicar o tema (cor, fundo, fonte, raio) e carregar as fontes (003b).
- Favicon com o logo (Fase 3 da 003).
- Imagem de reserva quando o arquivo falha ao carregar.

## Ao terminar

Relatório da etapa 5: L1 a L7, um a um, e o roteiro manual, passo a passo. Rode `npm run e2e` se as portas 3000, 9000 e 9002 estiverem livres. A tarefa mexe na página da loja. Se as portas estiverem ocupadas, diga quais. Commit local, sem push.
