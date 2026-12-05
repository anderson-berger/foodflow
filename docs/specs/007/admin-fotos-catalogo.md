# `admin/fotos-catalogo` — Foto no cadastro de produto e de sabor

> Spec [007](../007-aparencia.md): seções 6.1 e 9 · Decisões 117, 118 e 122 · Depende de: `catalogo/fotos-api` e `admin/aparencia` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/admin-fotos-catalogo` · Commit: `feat(admin): foto do produto e do sabor (admin/fotos-catalogo)`
> Escrita contra a `feat/admin-aparencia` em `7d7d5bb`, que vai para a `main` no mesmo PR deste arquivo.

## Objetivo

No diálogo de produto e no de sabor, o dono envia, troca e remove a foto. O fluxo é o mesmo do logo, na `admin/aparencia`: `prepareImage`, `uploadImage` e a confirmação. O `ImageSlot` sai do módulo de aparência e vai para a pasta comum `images/`. Nenhuma rota da API muda: as quatro funções do `api-client` já existem (`catalogo/fotos-api`).

## Arquivos

```
apps/admin/src/images/ImageSlot.vue                                  movido de modules/appearance/components/, com o kind 'photo'
apps/admin/src/images/photo-lock.ts                                  novo: photoLock (pura)
apps/admin/src/modules/appearance/pages/AppearancePage.vue           só o import do ImageSlot
apps/admin/src/modules/product-catalog/components/ProductDialog.vue  seção Foto
apps/admin/src/modules/pizza-catalog/tabs/FlavorsTab.vue             seção Foto no diálogo do sabor
```

## `ImageSlot`

Mova o arquivo com `git mv`. O `kind` passa a ser `ImageKind` (`logo`, `cover` ou `photo`). A foto usa a prévia quadrada, como o logo, em 160 × 160. Nada mais muda no componente: a `admin/aparencia` continua igual.

## A trava da foto

**O problema.** A foto soma 1 no `version` do produto ou do sabor (`catalogo/fotos-api`).

- O `ProductDialog` recarrega o formulário quando o `version` muda. Trocar a foto com o nome alterado e não salvo apagaria a edição.
- O diálogo do sabor guarda o sabor aberto em `editing`. Depois da foto, o "Salvar" mandaria o `version` velho e daria `409` falso.

**A regra.** A foto só muda com o formulário sem alteração pendente. Depois de gravar a foto, o formulário recarrega do que está gravado, e isso não apaga nada, porque não havia nada pendente.

**`photoLock({ creating, dirty })`** devolve a mensagem ou `null`:

- `creating`: "Salve o produto para enviar a foto." (no sabor, "Salve o sabor para enviar a foto.") Receba o substantivo por parâmetro ou devolva um código, como preferir. O teste confere os dois textos.
- `dirty`: "Salve as alterações antes de trocar a foto."
- Nenhum dos dois: `null`.

Com mensagem, o diálogo mostra o texto no lugar dos botões da foto e passa `busy` ao `ImageSlot`.

## Produto (`ProductDialog`)

- Seção "Foto" depois dos dados do produto, com o `ImageSlot` de `kind="photo"` e `url` igual a `current.photoUrl`.
- O `dirty` vem de `productChanges(current, form) !== null`.
- `confirm`: `(key) => save(() => api.putProductPhoto(current.id, { key }))`. `remove`: `() => save(() => api.deleteProductPhoto(current.id))`.
- O `save` do `useProductCatalog` recarrega o catálogo. O `watch` do `version` que já existe recarrega o formulário. Não mude esse `watch`.
- Criando (`creating`), a seção mostra a mensagem do `photoLock`. Depois de "Criar", o diálogo já passa para a edição (comportamento atual) e a foto fica liberada.

## Sabor (`FlavorsTab`)

- Seção "Foto" no diálogo, igual à do produto, só ao editar.
- A `url` vem do sabor **atual** no catálogo, procurado pelo id de `editing`, e não da cópia em `editing`. Depois de gravar a foto, a cópia fica velha.
- O `dirty` vem de `flavorChanges(editing, form) !== null`.
- `confirm`: `save(() => api.putFlavorPhoto(id, { key }))`. `remove`: `save(() => api.deleteFlavorPhoto(id))`.
- Depois de gravar ou remover, chame `fill(atual)`. O `editing` passa a ter o `version` novo, e o "Salvar" seguinte não dá `409`.
- Não feche o diálogo depois da foto.

## Permissão

Sem `catalog.manage`, o `ImageSlot` já esconde os botões (`canManage`). A foto aparece, mas não muda (decisão 122).

## Critérios

| # | Caso | Esperado |
|---|---|---|
| G1 | `photoLock` criando · com alteração pendente · limpo | A mensagem de criar (produto e sabor) · a de salvar antes · `null` |
| G2 | `photoLock` criando e com alteração ao mesmo tempo | A mensagem de criar |
| G3 | `AppearancePage` depois da mudança | Typecheck sem erro; os testes da `admin/aparencia` sem mudança |

Os testes do admin não montam componentes. O teste novo é `apps/admin/src/__tests__/photo-lock.test.ts` (G1 e G2). O resto vai no roteiro manual.

### Testes que mudam

Nenhum. O `api-mock` só ganha nomes se algum teste novo chamar as funções de foto. Se outro teste precisar mudar de asserção, pare e relate. Nenhum e2e muda: o e2e com foto é a `aparencia/aceite` (V10).

## Roteiro manual

Faça-o com `npm run dev`, no admin, com o usuário dono. Confira na loja, se a `loja/imagens` já estiver na `main`.

1. Abra um produto, envie uma foto e salve. A foto aparece no diálogo e o formulário continua aberto.
2. Mude o nome sem salvar. Os botões da foto somem e a mensagem de salvar antes aparece. Salve: a foto volta a ficar liberada.
3. Troque a foto e depois mude o nome e salve. Não aparece aviso de conflito.
4. Repita 1 a 3 num sabor de pizza.
5. Crie um produto novo. Antes de "Criar", a seção mostra a mensagem de criar. Depois, a foto fica liberada.
6. Remova a foto do produto e a do sabor. O diálogo volta a "Sem foto".
7. Entre como atendente. A foto aparece no diálogo, sem os botões.
8. Abra a Aparência e troque o logo. Ele continua funcionando depois da mudança do `ImageSlot`.

## Fora do escopo

- Foto na lista de produtos e de sabores do admin (só no diálogo).
- Foto em variação, categoria ou adicional (seção 12 da spec).
- O `dev:seed` continua sem fotos.

## Ao terminar

Relatório da etapa 5: G1 a G3, um a um, e o roteiro manual, passo a passo. Rode `npm run e2e` se as portas 3000, 9000 e 9002 estiverem livres. Senão, diga quais estavam ocupadas. Commit local, sem push.
