# `admin/aparencia` — Menu Aparência no admin

> Spec [007](../007-aparencia.md): seções 4, 6.1, 9 e 11 (V8) · Decisões 117, 118 e 122 · Depende de: `aparencia/api` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/admin-aparencia` · Commit: `feat(admin): menu Aparência com tema, logo e capa (admin/aparencia)`
> Escrita contra a `feat/catalogo-fotos-api` em `3da4d28`, que vai para a `main` no mesmo PR deste arquivo.

## Objetivo

O dono abre **Aparência** no admin, envia o logo e a capa e escolhe a cor, o fundo, a fonte e o raio. O navegador corta, reduz e recodifica a imagem antes de enviar (decisão 118). O fluxo de envio fica numa pasta comum do admin, porque a `admin/fotos-catalogo` vai reusar o mesmo fluxo nos formulários de produto e de sabor. Nenhuma rota da API muda.

## Arquivos

```
apps/admin/src/images/crop.ts                               novo: cropRect (pura)
apps/admin/src/images/prepare-image.ts                      novo: checkInputFile (pura) e prepareImage (canvas)
apps/admin/src/images/upload.ts                             novo: uploadImage (ticket + envio direto)
apps/admin/src/modules/appearance/routes.ts                 novo
apps/admin/src/modules/appearance/useAppearance.ts          novo
apps/admin/src/modules/appearance/pages/AppearancePage.vue  novo
apps/admin/src/modules/appearance/components/ImageSlot.vue  novo: logo ou capa, com prévia, "Trocar" e "Remover"
apps/admin/src/router/routes.ts                             ...appearanceRoutes
apps/admin/src/layouts/MainLayout.vue                       item "Aparência"
```

O molde é o `catalog-availability`: composable com `load`, `save`, `error` e `notice`, e o `version_conflict` que recarrega e avisa. A pasta `images/` não é um módulo: é código comum do admin, como o `errors.ts`.

## Tela

**Rota** `/aparencia`, com `meta: { permission: 'catalog.read' }`. **Menu:** "Aparência", ícone `palette`, com `session.can('catalog.read')`, depois de "Disponibilidade".

**Sem `catalog.manage`**, a tela mostra tudo e não deixa mudar nada: os campos ficam desabilitados e os botões de imagem somem (decisão 122).

**Tema.** Quatro campos de lista, um para cada token: cor (`PRIMARY_COLORS`), fundo (`BACKGROUNDS`), fonte (`FONTS`) e raio (`RADII`), com o `label` de cada item. A cor e o fundo mostram a amostra do `hex` ao lado do nome. Um botão "Salvar tema" envia `PutThemeInput` com o `version` da última resposta. No `version_conflict`, recarrega e avisa, como o `useAvailability`.

**Prévia (seção 4 da spec).** Um quadro com o fundo escolhido. Dentro dele vão um botão de exemplo na cor primária com texto branco, um texto de link na cor primária e o nome da fonte escrito. Os cantos seguem o raio: `reto` 0, `suave` 8 px e `arredondado` 16 px. A fonte **não** é carregada (decisão 78, 003b): a prévia só escreve o nome dela. As cores saem só do `hex` das listas. Nenhum texto do tenant vai para CSS (decisão 66).

**Logo e capa.** Um `ImageSlot` para cada, com o `kind` (`logo` ou `cover`):

1. Mostra a imagem atual (`logoUrl` ou `coverUrl`) ou "Sem logo" e "Sem capa".
2. "Enviar" (ou "Trocar", se já tem imagem) abre a escolha de arquivo. O `accept` é `image/*`.
3. Com o arquivo escolhido, roda `prepareImage` e mostra a **prévia do corte** (seção 6.1): a imagem já cortada e reduzida, com "Salvar" e "Cancelar".
4. "Salvar" chama `uploadImage` e depois `api.putAppearanceImage(kind, { key })`.
5. "Remover" chama `api.deleteAppearanceImage(kind)`.

**Versão.** A resposta de cada `PUT` e `DELETE` traz o `Appearance` inteiro. O composable troca o estado por ela, e assim o `version` do próximo "Salvar tema" é o da última resposta. Isto evita um `409` falso depois de trocar o logo (`aparencia/api`, "Version").

Libere o object URL da prévia (`URL.revokeObjectURL`) ao cancelar, ao salvar e ao desmontar.

## Preparo da imagem (`images/`)

**`cropRect(width, height, aspect)`** devolve `{ x, y, width, height }`, em inteiros: o maior retângulo com a proporção pedida, no centro (V8). O `aspect` é largura ÷ altura: `1` para o quadrado e `8 / 3` para a capa. Tire a proporção de `IMAGE_SIZES` (`contracts`), sem números soltos. A largura e a altura são arredondadas com `Math.round`; o `x` e o `y`, com `Math.floor`.

**`checkInputFile(file)`** é pura: arquivo acima de 15 MB (`INPUT_MAX_BYTES = 15 * 1024 * 1024`) dá erro com a mensagem "A imagem passa de 15 MB. Envie uma menor.".

**`prepareImage(file, kind)`** devolve um `Blob`:

1. Chama `checkInputFile`.
2. Chama `createImageBitmap(file, { imageOrientation: 'from-image' })`. A foto de celular em pé não pode sair deitada. Se falhar, dá a mensagem da seção 9: "Este formato não abre neste navegador. Envie JPG ou PNG.".
3. Desenha num canvas do tamanho de `IMAGE_SIZES[kind]`, a partir do `cropRect`.
4. Chama `toBlob('image/webp', 0.85)`. Se o blob não sair WebP (`blob.type !== 'image/webp'`), refaz com `image/jpeg` e 0.85 (decisão 118).
5. Se o blob passar de `IMAGE_MAX_BYTES`, refaz uma vez com qualidade 0.7. Se ainda passar, dá erro: "Não foi possível reduzir esta imagem. Tente outra.".

As mensagens viram um erro próprio (por exemplo, `ImagePrepError`, com `message`), que a tela mostra como mostra o `errorMessage`. O canvas não roda no teste do admin (sem DOM): o passo 2 em diante entra no roteiro manual.

**`uploadImage(blob, deps)`** devolve a chave temporária:

1. `api.requestImageUpload({ contentType: blob.type })`.
2. Monta um `FormData` com cada par de `ticket.fields`, **na ordem**, e o arquivo por último, no campo `file`. O S3 exige o arquivo por último, e o `/api/dev/uploads` lê o campo `file`.
3. Faz `POST` em `ticket.url`, sem cabeçalho de `Content-Type`: o navegador põe o `boundary`.
4. Resposta fora de 2xx, ou falha de rede, dá a mensagem "Não foi possível enviar a imagem. Tente de novo.".
5. Devolve `ticket.key`.

Esta é a única chamada do admin que não passa pelo `api-client`. Ela vai para outra origem e não devolve JSON (`aparencia/api`, seção `api-client`). Receba o `fetch` por parâmetro, com o `globalThis.fetch` como padrão, e escreva o motivo num comentário. Em dev, `ticket.url` é `/api/dev/uploads`, que o proxy `/api` do admin já leva à API.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| A1 (V8) | `cropRect(4000, 3000, 1)` · `cropRect(4000, 3000, 8 / 3)` · `cropRect(600, 1600, 8 / 3)` · `cropRect(800, 800, 1)` | `{ x: 500, y: 0, width: 3000, height: 3000 }` · `{ x: 0, y: 750, width: 4000, height: 1500 }` · `{ x: 0, y: 687, width: 600, height: 225 }` · `{ x: 0, y: 0, width: 800, height: 800 }` |
| A2 | `checkInputFile` com 15 MB exatos · com 15 MB + 1 byte | Passa · erro com a mensagem dos 15 MB |
| A3 | `uploadImage` com um `fetch` falso | Pede o ticket com o `contentType` do blob; `POST` na `ticket.url`; os campos na ordem do ticket e o `file` por último; devolve `ticket.key` |
| A4 | `uploadImage` com resposta `403` · com o `fetch` rejeitando | Erro com a mensagem do envio, nos dois; nenhuma chamada de confirmação |
| A5 | `useAppearance`: `load` | Chama `getAppearance`; estado com o tema, as URLs e o `version` |
| A6 | `useAppearance`: salvar o tema · trocar o logo e depois salvar o tema | `putAppearanceTheme` com o `version` carregado · o segundo `putAppearanceTheme` leva o `version` da resposta do `putAppearanceImage`, não o do `load` |
| A7 | `useAppearance`: `version_conflict` ao salvar o tema | Recarrega; `notice` com a mensagem de conflito; sem `error` |
| A8 | `useAppearance`: remover a capa · erro `image_dimensions_invalid` na confirmação | `deleteAppearanceImage('cover')` e o estado com `coverUrl` nulo · `error` com a mensagem do `ERRORS`; o estado não muda |
| A9 | `useAppearance` com um papel sem `catalog.manage` | `canManage` falso. Tire o papel da `ROLE_PERMISSIONS`, sem fixar o nome no teste |
| A10 | Rota e menu | `/aparencia` com `catalog.read` no teste de guardas |

Os testes do admin não montam componentes: cubra a tela pelo composable, como o `availability.test.ts`. Use o `api-mock` e o `meAs` das fixtures.

### Testes que mudam

| Arquivo | Mudança |
|---|---|
| `apps/admin/src/__tests__/api-mock.ts` | `names` ganha `getAppearance`, `putAppearanceTheme`, `putAppearanceImage`, `deleteAppearanceImage` e `requestImageUpload` |
| `apps/admin/src/__tests__/fixtures.ts` | Ganha uma fixture de `Appearance` (`DEFAULT_THEME`, URLs nulas, `version` 0) |
| `apps/admin/src/__tests__/guards.test.ts` | O mapa de permissões (linha ~86) ganha `aparencia: 'catalog.read'` |

Testes novos: `image-crop.test.ts` (A1, A2), `image-upload.test.ts` (A3, A4) e `appearance.test.ts` (A5 a A9), em `apps/admin/src/__tests__/`. Se outro teste precisar mudar de asserção, pare e relate. Nenhum e2e muda: o e2e do envio é a `aparencia/aceite` (V10).

## Roteiro manual

Faça-o com `npm run dev`, no admin, com o usuário dono. Ele vai no relatório e fica com o usuário para repetir no iPhone.

1. Envie uma foto de celular em pé (JPEG com EXIF) como logo. A prévia sai quadrada, do centro e em pé. Depois de salvar, o logo aparece.
2. Envie uma foto larga como capa. A prévia sai em 8:3, do centro.
3. Envie um PNG grande (vários MB) como logo. Ele é aceito, porque o navegador recodifica para WebP.
4. Envie um arquivo de mais de 15 MB. A tela mostra a mensagem dos 15 MB, sem chamar a API.
5. Envie um HEIC no Chrome, se tiver um. A tela mostra a mensagem do formato.
6. Troque o logo, e depois troque o tema. Os dois salvam sem conflito.
7. Remova a capa. A tela volta a "Sem capa".
8. Entre como atendente, que tem `catalog.read` e não tem `catalog.manage`. O menu mostra Aparência, e a tela mostra tudo sem deixar mudar nada.
9. No Safari do iPhone (fica com o usuário): o envio funciona, em WebP ou JPEG.

## Fora do escopo

- A foto no formulário de produto e de sabor (`admin/fotos-catalogo`).
- Recorte manual, zoom e girar (seção 12 da spec).
- Carregar as fontes e aplicar o tema na loja (003b).
- O CORS do bucket para o envio direto em stage: é do deploy de stage, com o roteiro do armazenamento.

## Ao terminar

Relatório da etapa 5: A1 a A10, um a um, e o resultado do roteiro manual, passo a passo (o 9 fica com o usuário). Rode `npm run e2e` se as portas 3000, 9000 e 9002 estiverem livres. Senão, diga quais estavam ocupadas. Commit local, sem push.
