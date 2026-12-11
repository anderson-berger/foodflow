# Domínio: aparência e imagens

O que existe **hoje** no código: o tema gravado, o logo e a capa da loja, a foto do produto e do sabor, e o envio de imagem por URL assinada (spec 007). O comportamento pedido está na [spec 007](../specs/007-aparencia.md), e as decisões, no [`decisoes.md`](../decisoes.md) (117 a 123). O armazenamento está no [ADR-003](../decisions/ADR-003-armazenamento-de-imagens.md).

## Conceitos

| Termo | No código | O que é |
|---|---|---|
| Aparência | `tenant_appearance` | Uma linha por tenant: `primary_color`, `background`, `font`, `radius`, `logo_key`, `cover_key` e `version`. Sem linha, vale o tema padrão e não há imagem |
| Foto | `photo_key` em `products` e em `pizza_flavors` | A foto do produto e a do sabor |
| Chave | `t/<tenantId>/<tipo>/<uuid>.<webp\|jpg>` | O que o banco guarda. **Nunca a URL**: ela sai da chave, com `imageUrl` (`/img/<chave>`) |
| Temporária | tipo `incoming` | O arquivo enviado e ainda não confirmado |
| Tema | `ThemeTokens` | Cor, fundo, fonte e raio, cada um um `id` de uma lista fechada |

As colunas de chave têm `CHECK` com o mesmo formato de `IMAGE_KEY`. A tabela tem RLS.

## Onde está

| Parte | Caminho |
|---|---|
| Contratos e listas do tema | [`appearance.ts`](../../packages/contracts/src/appearance.ts) |
| Aparência na API | [`modules/appearance`](../../apps/api/src/modules/appearance/index.ts) |
| Envio e armazenamento | [`platform/images`](../../apps/api/src/platform/images/index.ts) |
| Foto do produto e do sabor | `putProductPhoto` em [`product-catalog.service.ts`](../../apps/api/src/modules/product-catalog/product-catalog.service.ts) e `putFlavorPhoto` em [`pizza-catalog`](../../apps/api/src/modules/pizza-catalog/index.ts) |
| Cliente HTTP | [`appearance-staff.ts`](../../packages/api-client/src/appearance-staff.ts) |
| Admin | [`images/`](../../apps/admin/src/images/upload.ts) e [`modules/appearance`](../../apps/admin/src/modules/appearance/useAppearance.ts) |
| Loja | [`StoreHeader.vue`](../../apps/loja/src/modules/pizza-builder/components/StoreHeader.vue) |

## O tema

- **As listas** (`PRIMARY_COLORS`, `BACKGROUNDS`, `FONTS` e `RADII`) ficam em `packages/contracts`. Cada item tem `id`, nome e, nas cores, o `hex`. Os `id`s são gravados no banco e não mudam; os nomes podem mudar. O banco confere os `id`s por `CHECK`.
- **`DEFAULT_THEME`:** `manjericao`, `farinha`, `bricolage-grotesque` e `arredondado`. É o que vale sem linha de aparência.
- **Contraste:** o teste confere, para toda cor, texto branco sobre ela e ela sobre cada fundo, com no mínimo 4,5:1.
- **O tema é gravado e não é aplicado na loja.** A loja ainda usa um tema único. A aplicação vem com o visual novo (003b).
- **Gravar:** `PUT /staff/appearance/theme` com o `version`. `0` cria a linha, e qualquer outro valor precisa bater, senão `409 version_conflict`. Cor fora da lista é `400`.

## O envio da imagem

Em três passos (decisão 117). O servidor não processa imagem (decisão 118): o navegador corta, reduz e recodifica.

1. **Ticket:** `POST /staff/images/uploads` com `{ contentType }`, que só aceita `image/webp` e `image/jpeg` (I1; PNG dá `400`). A resposta traz `key` (a temporária do tenant), `url` e `fields`. O ticket vale 300 s, para uma chave, um `Content-Type` e de 1 byte a `IMAGE_MAX_BYTES` (1 MiB).
2. **Envio direto:** o navegador faz `POST` multipart em `url`, com os `fields` na ordem e o `file` por último. Não passa pela API em produção.
3. **Confirmação:** `PUT` da rota do alvo com `{ key }`. O `confirmUpload` faz, nesta ordem:
   - **I2:** a chave tem de ser uma temporária do próprio tenant; senão `404 not_found`, sem apagar nada. Chave final, chave de outro tenant e temporária que não existe dão o mesmo `404`.
   - **I3:** lê o início do arquivo (64 KiB) e detecta WebP ou JPEG pelos bytes. Outro formato é `422 image_format_invalid`.
   - **I4:** confere as medidas. Diferente da tabela abaixo, `422 image_dimensions_invalid`.
   - **I5:** em qualquer falha de I3 ou I4, a temporária é apagada.
   - **I6:** copia para a chave final, com o `Content-Type` do formato detectado e `Cache-Control: public, max-age=31536000, immutable`, e apaga a temporária. A extensão segue os bytes.
   - **I7:** a cópia é feita **fora** da transação. Depois, a transação grava a chave nova e o `image.discarded` da antiga. A última confirmação vence.
   - **I8:** quem confirma uma foto confere o produto ou o sabor **antes** de tocar no armazenamento. De outro tenant é `404`, e a temporária continua lá.

| Tipo | Medida (px) | Onde |
|---|---|---|
| `logo` | 512 × 512 | Logo da loja |
| `cover` | 1600 × 600 | Capa da loja |
| `photo` | 800 × 800 | Produto e sabor |

Cada envio gera uma chave nova (decisão 120), então o cache `immutable` nunca serve uma imagem velha.

## O armazenamento

`ImageStorage` (`signUpload`, `readHead`, `copy` e `delete`; apagar o que não existe não é erro). Os dois adaptadores recusam chave fora do formato de `IMAGE_KEY`, o que impede `../`.

| Ambiente | Adaptador | Detalhe |
|---|---|---|
| Dev, teste e e2e | `DiskImageStorage` | Grava em `IMAGE_DISK_DIR`. Sem ela, em `apps/api/.uploads`. O e2e usa `e2e/.uploads` e a apaga antes de cada execução |
| Stage e prod | `S3ImageStorage` | Bucket em `IMAGE_BUCKET`. O envio é um `createPresignedPost` com limite de tamanho. O S3 de verdade só roda no stage |

- **Rotas só de dev** (registradas só quando o adaptador é o de disco; no Lambda dão `404`): `POST /api/dev/uploads` faz o papel do S3 e confere assinatura, validade (300 s), `Content-Type` e tamanho (V3), e `GET /api/dev/img/*` serve só chave final, com o cache eterno. Temporária e chave inexistente dão `404`.
- **`/img/<chave>`:** a URL pública. Em dev, o `quasar dev` das duas apps e o `e2e/serve.ts` reescrevem `/img/*` para `/api/dev/img/*`; na AWS, o CloudFront lê direto do S3.

## `image.discarded`

Trocar ou remover uma imagem grava, na mesma transação, o evento `image.discarded` com a chave antiga (decisão 121). O handler (`imageDiscarded`) apaga o objeto.

- **Idempotente:** apagar o que não existe não falha, e a entrega do outbox é "pelo menos uma vez".
- **Confere o tenant:** se a chave não começa com `t/<tenantId do evento>/`, lança erro e não apaga. Payload inválido também lança, e vale a política de tentativas do worker.
- **Sem troca, sem evento:** remover o que não existe não faz nada.

## Rotas e permissão

Aparência e fotos pedem `catalog.manage` (dono e gerente), sem permissão nova (decisão 122). Ler a aparência pede `catalog.read`. Atendente, cozinha e entregador recebem `403` nas gravações.

| Rota | Faz |
|---|---|
| `GET /staff/appearance` | `Appearance`: tema, `logoUrl`, `coverUrl` e `version`. Sem linha, o padrão com `version: 0` |
| `PUT /staff/appearance/theme` | Grava o tema, com `version` |
| `PUT /staff/appearance/logo` e `/cover` | Confirma `{ key }` e troca a imagem. Sem linha, cria a linha com o tema padrão |
| `DELETE /staff/appearance/logo` e `/cover` | Remove a imagem. Sem linha ou sem imagem, nada muda |
| `PUT` e `DELETE /staff/products/products/:productId/photo` | Foto do produto |
| `PUT` e `DELETE /staff/pizza/flavors/:flavorId/photo` | Foto do sabor |
| `POST /staff/images/uploads` | O ticket |

- **Loja:** o `PublicStore` traz `appearance` com `theme`, `logoUrl` e `coverUrl`, sem o `version`. Sem linha, o tema padrão e as duas URLs nulas. Os produtos e os sabores públicos trazem `photoUrl`.
- **Foto e `version`:** trocar a foto muda o `version` do produto ou do sabor. Por isso o admin só deixa trocar a foto sem alteração pendente.

## Admin

- **`apps/admin/src/images/`:** `ImageSlot.vue` é a seção de uma imagem (prévia, Enviar ou Trocar, Salvar, Remover). `prepare-image.ts` corta pelo centro (`crop.ts`), reduz para a medida do tipo e recodifica em WebP (JPEG onde o navegador não sabe WebP), com qualidade 0,85 e depois 0,7 se passar de 1 MiB. Endireita a foto de celular em pé. Arquivo de mais de 15 MB é recusado no navegador, sem chamar a API. `upload.ts` pede o ticket e envia direto, e é a única chamada do admin que não passa pelo `api-client`.
- **Aparência** (`/aparencia`): logo, capa e o tema, com quatro listas e uma prévia. "Salvar tema" manda o `version` lido. Trocar o logo e depois salvar o tema não conflita, porque o `PUT` da imagem devolve a aparência nova.
- **Foto do produto:** o quadro no topo do formulário ([`ProductPhoto.vue`](../../apps/admin/src/modules/menu/components/ProductPhoto.vue), spec 015). Ao criar, a foto escolhida fica só na tela e sobe depois de o produto existir (decisão 185). No produto gravado, "Salvar foto" envia na hora; com o formulário alterado, a foto fica travada com o aviso "Salve as alterações antes de trocar a foto." (`photo-lock.ts`). Sem `catalog.manage`, a imagem aparece e não há botões.

## Loja

- **Topo:** a capa (se houver) e o logo no `header`. Sem logo, a sigla do nome.
- **Produto:** a foto no cartão e nos destaques. Sem foto, só o texto.
- **Parte do montador:** a foto na lista e no resumo. Sem foto, a inicial no fundo de reserva (decisão 182).

## Testes

| Arquivo | Cobre |
|---|---|
| [`confirm-upload.test.ts`](../../apps/api/src/platform/images/__tests__/confirm-upload.test.ts) | Formato, medidas, chave final e chave de outro tenant (C1 a C4) |
| [`images.routes.test.ts`](../../apps/api/src/platform/images/__tests__/images.routes.test.ts) | Ticket, rotas de dev, tamanho e validade (D1 a D7) |
| [`image-discarded.test.ts`](../../apps/api/src/platform/images/__tests__/image-discarded.test.ts) | O handler |
| [`appearance.test.ts`](../../apps/api/src/modules/appearance/__tests__/appearance.test.ts) | Tema, troca e remoção do logo, medidas, isolamento (P1 a P12) |
| [`appearance.routes.test.ts`](../../apps/api/src/modules/appearance/__tests__/appearance.routes.test.ts) | Matriz papel × rota (P10) |
| [`product-catalog.photos.test.ts`](../../apps/api/src/modules/product-catalog/__tests__/product-catalog.photos.test.ts) e [`pizza-catalog.photos.test.ts`](../../apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.photos.test.ts) | A foto (F1 a F7) |
| [`appearance.test.ts`](../../packages/contracts/test/appearance.test.ts) | As listas e o contraste (V7) |
| [`image-crop.test.ts`](../../apps/admin/src/__tests__/image-crop.test.ts) | Corte e limite de 15 MB (V8) |
| [`aparencia.spec.ts`](../../e2e/tests/aparencia.spec.ts) | Logo e foto enviados no admin aparecem na loja (V10) |

As telas do admin são conferidas à mão.
