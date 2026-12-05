# `catalogo/fotos-api` — Foto do produto e do sabor pela API

> Spec [007](../007-aparencia.md): seções 5, 6.2 (I7, I8), 7, 8 e 11 (V5) · Decisões 120, 121 e 122 · Depende de: `aparencia/api` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/catalogo-fotos-api` · Commit: `feat(api): foto do produto e do sabor (catalogo/fotos-api)`
> Escrita contra a `feat/aparencia-api` em `7edc421`, que vai para a `main` no mesmo PR deste arquivo.

## Objetivo

Confirmar e remover a foto de um produto e de um sabor de pizza, e devolver `photoUrl` nos catálogos público e do admin. O fluxo é o mesmo do logo, na `aparencia/api`. O `api-client` ganha as quatro funções. Nenhuma tela muda: o admin é da `admin/fotos-catalogo` e a loja, da `loja/imagens`.

## Arquivos

```
packages/contracts/src/product.ts                         photoUrl em Product e PublicProduct
packages/contracts/src/pizza.ts                           photoUrl em PizzaFlavor e no sabor do PublicPizzaCatalog
apps/api/src/modules/product-catalog/                     rotas, service, repository e mapper da foto
apps/api/src/modules/pizza-catalog/                       idem, para o sabor
packages/api-client/src/products-staff.ts                 putProductPhoto, deleteProductPhoto
packages/api-client/src/pizza-staff.ts                    putFlavorPhoto, deleteFlavorPhoto
```

Nenhuma migration: a `photo_key` já existe (`aparencia/migration`).

## Contratos

`photoUrl: z.string().nullable()` entra, depois de `featured`, em:

- `Product` e `PublicProduct` (`product.ts`);
- `PizzaFlavor` e o objeto do sabor em `PublicPizzaCatalog.flavors` (`pizza.ts`).

O mapper monta com `imageUrl(key)` de `platform/images`, ou `null`. O banco nunca guarda URL. Nenhum input muda: a foto não entra no `POST` nem no `PATCH` do produto e do sabor.

## Rotas

| Rota | Permissão | Entrada | Saída |
|---|---|---|---|
| `PUT /staff/products/products/:productId/photo` | `catalog.manage` | `ProductIdParams`, `ConfirmImageInput` | `200` `Product` |
| `DELETE /staff/products/products/:productId/photo` | `catalog.manage` | `ProductIdParams` | `200` `Product` |
| `PUT /staff/pizza/flavors/:flavorId/photo` | `catalog.manage` | `FlavorIdParams`, `ConfirmImageInput` | `200` `PizzaFlavor` |
| `DELETE /staff/pizza/flavors/:flavorId/photo` | `catalog.manage` | `FlavorIdParams` | `200` `PizzaFlavor` |

## Regras

**Confirmar.** Siga a ordem abaixo. A diferença para o logo é o passo 1.

1. **Existe? (I8, V5)** Numa transação curta, procure o produto (ou o sabor) pelo id. Não achou: `not_found`, **antes** de tocar no storage. Assim, a foto em produto de outro tenant não copia nada.
2. **Fora da transação:** `confirmUpload(c.get('imageStorage'), { tenantId, key, kind: 'photo' })`.
3. **Na transação:**
   - Lê a linha com `for update`. Se ela sumiu entre os passos 1 e 3, `not_found` (a cópia vira órfã, como em I7).
   - Grava `photo_key`, soma 1 no `version` e atualiza o `updated_at`. A soma no `version` segue a mesma regra das imagens da aparência, aprovada em 05/12/2026.
   - Se havia chave antiga, chama `appendImageDiscarded` com `aggregateType` `'product'` ou `'pizza_flavor'` e o id como `aggregateId`.
4. Devolve o produto (`productOf`) ou o sabor, como o `PATCH` devolve.

**Remover.** Na transação: `for update`. Sem linha, `not_found`. Com foto, grava nulo, soma 1 no `version`, atualiza o `updated_at` e chama `appendImageDiscarded` com a chave antiga. Sem foto, nada muda e não há evento. Devolve sempre o produto ou o sabor.

**Sem trava do catálogo.** A foto não mexe em nenhuma regra que a `lockProductCatalog` protege (limite, ativo, ordem). Não chame a trava.

**Sem `version` na entrada.** Como na seção 8 da spec: a última vence. A tela guarda o `version` que a resposta traz.

**Produto ou sabor inativo** aceita foto normalmente.

**Catálogo público.** O produto e o sabor visíveis levam `photoUrl`. Confira se o repository público seleciona as colunas por nome. Se sim, acrescente `photo_key`.

## `api-client`

```ts
// products-staff.ts
putProductPhoto: (productId: string, input: ConfirmImageInput) => …   // PUT  …/products/:productId/photo → Product
deleteProductPhoto: (productId: string) => …                          // DELETE …/products/:productId/photo → Product
// pizza-staff.ts
putFlavorPhoto: (flavorId: string, input: ConfirmImageInput) => …     // PUT  /staff/pizza/flavors/:flavorId/photo → PizzaFlavor
deleteFlavorPhoto: (flavorId: string) => …                            // DELETE … → PizzaFlavor
```

## Critérios

| # | Caso | Esperado |
|---|---|---|
| F1 | `PUT photo` com uma temporária válida de 800 × 800, num produto sem foto | `200`; `photoUrl` `/img/t/<tenant>/photo/<uuid>.webp`; `version` +1; a final existe no storage e a temporária não; nenhum `image.discarded` |
| F2 | Trocar a foto do produto · depois `DELETE photo` · `DELETE photo` de novo | Um `image.discarded` com a chave da primeira · outro, com a da segunda, `photoUrl` nulo · `200` sem mudança e sem evento. Depois da varredura do worker, o storage não tem nenhuma das finais |
| F3 | F1 e F2 no sabor | Idem |
| F4 (V5) | `PUT photo` num produto de outro tenant e num sabor de outro tenant, com uma temporária válida do próprio tenant | `404`; a temporária continua lá e nenhuma final foi criada. Confira o diretório do storage |
| F5 | `PUT photo` com WebP de 512 × 512 (medida do logo) · com PNG | `422 image_dimensions_invalid` · `422 image_format_invalid`; o produto não muda |
| F6 | `PUT photo` com a temporária de outro tenant | `404` (I2, pela `confirmUpload`) |
| F7 | Catálogo público e do admin, depois do F1 | O produto e o sabor com `photoUrl` igual ao da resposta do `PUT`; os outros com `null` |
| F8 | `api-client`: as quatro funções | Método, caminho e corpo certos, no molde do `endpoints.test.ts` |

As temporárias dos testes são postas direto no `DiskImageStorage` do `createTestApp`, com as fixtures de `platform/images/__tests__/fixtures/` (`photo-800.webp`, `logo-512.webp`, `logo-512.png`). Copie o helper que precisar para os testes do módulo: o depcruise não deixa um módulo importar `__tests__` de outro. A permissão (V9) é coberta pelas matrizes Z2 (abaixo).

### Testes que mudam

| Arquivo | Mudança |
|---|---|
| `product-catalog/__tests__/product-catalog.routes.test.ts` | Z2: `ENDPOINTS` ganha as duas rotas de foto do produto. A lista de chaves do produto (linha ~229) ganha `photoUrl` |
| `pizza-catalog/__tests__/pizza-catalog.routes.test.ts` | Z2: idem, com as duas rotas do sabor. A lista de chaves do sabor (linha ~188) ganha `photoUrl` |
| `product-catalog/__tests__/product-catalog.staff-isolation.test.ts` e `pizza-catalog/__tests__/pizza-catalog.staff-isolation.test.ts` | `BY_ID` ganha as duas rotas de cada um (a tabela cobre toda rota com `:id`). O `PUT` leva `{ key: <qualquer chave temporária do tenant que chama> }`; o esperado continua `404` |
| `product-catalog/__tests__/product-catalog.public.test.ts` (linha ~277) e `pizza-catalog/__tests__/pizza-catalog.public.test.ts` (linha ~63) | A lista de chaves do produto e do sabor público ganha `photoUrl` |
| `packages/api-client/__tests__/endpoints.test.ts` | `ENDPOINTS` ganha as quatro funções; fixtures de produto e sabor ganham `photoUrl: null` |
| `apps/admin/src/__tests__/fixtures.ts`, `flavor-form.test.ts` · `packages/store-core/testing/catalog-fixture.ts` · `packages/product-pricing/test/fixture.ts` · `packages/pizza-pricing/test/fixture.ts` · `packages/contracts/test/pizza.test.ts` | Fixtures tipadas com os contratos ganham `photoUrl: null`. Nenhuma asserção muda |

**No Z2, o `PUT photo` espera `404`, e não `200`, para quem tem permissão.** O corpo leva uma chave temporária que não existe no storage. A matriz confere a permissão (`403` para quem não tem) e não o envio, que o F1 cobre. Escreva isso num comentário na linha da tabela.

Antes de fechar, rode `grep -rln "featured:" apps packages e2e --include=*.ts --include=*.vue` e o `typecheck`, para achar fixture que ficou de fora. Testes do banco (`packages/db/__tests__`) usam linhas, não contratos, e não mudam. Se outro teste precisar mudar de asserção, pare e relate. Nenhum e2e muda: a loja ainda não lê `photoUrl`.

## Fora do escopo

- A foto nos formulários do admin (`admin/fotos-catalogo`) e na loja (`loja/imagens`).
- Foto em variação, categoria ou opção: não existe na v1 (seção 12 da spec).
- O `dev:seed` continua sem fotos.

## Ao terminar

Relatório da etapa 5: F1 a F8, um a um, e a lista de fixtures alteradas. Rode `npm run e2e` se as portas 3000, 9000 e 9002 estiverem livres; senão, diga quais estavam ocupadas. Commit local, sem push.
