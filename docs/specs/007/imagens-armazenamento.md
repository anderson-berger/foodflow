# `imagens/armazenamento` — Onde a imagem mora e como ela entra

> Spec [007](../007-aparencia.md): seções 6, 8 e 10, critérios V1 e V3 · [ADR-003](../../decisions/ADR-003-armazenamento-de-imagens.md) · Decisões 117 a 121 · Depende de: `aparencia/listas-tema` · Modelo: Sonnet · Revisão Opus: sim (assinatura e leitura de bytes do cliente)
> Branch: `feat/imagens-armazenamento` · Commit: `feat(api): armazenamento de imagens e envio por URL assinada (imagens/armazenamento)`
> Escrita contra a `main` em `ab1f432`. Pode correr junto com a `aparencia/migration`: não mexem nos mesmos arquivos.

## Objetivo

Dar à API um lugar para guardar imagens, atrás da interface `ImageStorage`: disco local em dev, teste e e2e; S3 em stage e prod. Junto vêm o pedido de envio (`POST /staff/images/uploads`), as rotas de dev que fazem o papel do S3, a conferência dos bytes na confirmação e o handler do `image.discarded`. Nenhuma tabela muda. Ninguém confirma imagem ainda: quem chama a confirmação é a `aparencia/api` e a `catalogo/fotos-api`.

## Onde fica

Em `apps/api/src/platform/images/`, e **não** em `modules/`: como o outbox, o armazenamento é infraestrutura usada por vários módulos (aparência, catálogo de produtos, catálogo de pizza). Os módulos importam de `platform/images/index.ts`.

## Arquivos

```
apps/api/src/platform/images/index.ts                 novo: a API pública da pasta
apps/api/src/platform/images/image-storage.ts         novo: interface ImageStorage
apps/api/src/platform/images/keys.ts                  novo: formato e montagem das chaves
apps/api/src/platform/images/image-header.ts          novo: formato e medidas pelos bytes
apps/api/src/platform/images/confirm-upload.ts        novo: I2 a I6
apps/api/src/platform/images/disk-storage.ts          novo: adaptador de disco
apps/api/src/platform/images/s3-storage.ts            novo: adaptador S3
apps/api/src/platform/images/images.routes.ts         novo: POST /staff/images/uploads
apps/api/src/platform/images/dev-images.routes.ts     novo: POST /dev/uploads e GET /dev/img/*
apps/api/src/platform/images/image-discarded.ts       novo: evento e handler
apps/api/src/platform/images/__tests__/               novo: testes e fixtures (abaixo)
apps/api/src/platform/http/context.ts                 imageStorage nas Variables
apps/api/src/platform/config.ts                       IMAGE_BUCKET e IMAGE_DISK_DIR (opcionais)
apps/api/src/platform/outbox/handlers.ts              createHandlers recebe o storage; registra image.discarded
apps/api/src/app.ts                                   imageStorage em AppDeps; registra as rotas
apps/api/src/local.ts · lambda.ts · worker.ts         montam o adaptador
apps/api/src/cli/dev-seed.ts                          apaga as temporárias do disco (I5)
apps/api/test/http.ts                                 createTestApp com DiskImageStorage num diretório temporário
apps/api/package.json e package-lock.json             @aws-sdk/client-s3 e @aws-sdk/s3-presigned-post
packages/contracts/src/errors.ts                      image_format_invalid e image_dimensions_invalid
apps/admin/quasar.config.ts · apps/loja/quasar.config.ts · e2e/serve.ts    proxy de /img
.gitignore                                            apps/api/.uploads/
```

Os contratos `ImageUploadRequest`, `ImageUploadTicket`, `IMAGE_*` e `ImageKind` já estão em `packages/contracts/src/appearance.ts`. Não mude nenhum deles.

## A interface

```ts
// image-storage.ts
export interface ImageStorage {
  /** I1: só a chave, o Content-Type, de 1 a maxBytes bytes, por expiresInSeconds. */
  signUpload(input: {
    key: string;
    contentType: ImageContentType;
    maxBytes: number;
    expiresInSeconds: number;
  }): Promise<ImageUploadTicket>;
  /** Os primeiros `bytes` bytes do objeto; null se ele não existe. */
  readHead(key: string, bytes: number): Promise<Uint8Array | null>;
  /** I6: a cópia leva o Content-Type e o Cache-Control dados. */
  copy(from: string, to: string, meta: { contentType: string; cacheControl: string }): Promise<void>;
  /** Apagar o que não existe não é erro (o handler é idempotente). */
  delete(key: string): Promise<void>;
}
```

`ImageContentType` é `(typeof IMAGE_CONTENT_TYPES)[number]`, dos contratos.

## Chaves (`keys.ts`)

- `IMAGE_KEY = /^t\/[0-9a-f-]{36}\/(incoming|logo|cover|photo)\/[0-9a-f-]{36}\.(webp|jpg)$/`: a mesma forma dos `check` da `aparencia/migration`.
- `incomingKey(tenantId, contentType)` → `t/<tenantId>/incoming/<newId()>.<webp|jpg>`.
- `finalKey(tenantId, kind, format)` → `t/<tenantId>/<kind>/<newId()>.<webp|jpg>`.
- `imageUrl(key)` → `/img/<key>` (decisão 120). A `aparencia/api` e a `catalogo/fotos-api` montam as URLs com ela.
- **Os dois adaptadores recusam, com erro, qualquer chave fora de `IMAGE_KEY` antes de tocar no disco ou no S3.** No disco, é isso que impede `../` (path traversal).

## Leitura do cabeçalho (`image-header.ts`)

`readImageHeader(bytes: Uint8Array): { format: 'webp' | 'jpeg'; width: number; height: number } | null`. É uma função pura: não confia em extensão nem em `Content-Type` (I3).

- **WebP:** `RIFF` em 0, `WEBP` em 8 e o chunk em 12:
  - `VP8 ` (com perda): código `9d 01 2a` em 23; largura e altura em 26 e 28, 16 bits little-endian, só os 14 bits baixos.
  - `VP8L` (sem perda): byte `0x2f` em 20; depois, 4 bytes little-endian em 21: largura − 1 nos bits 0–13 e altura − 1 nos bits 14–27.
  - `VP8X` (estendido): largura − 1 em 24 e altura − 1 em 27, 24 bits little-endian cada.
- **JPEG:** `FF D8` no começo. Percorra os segmentos (`FF xx`, tamanho de 2 bytes big-endian) até o primeiro SOF (`C0`–`CF`, menos `C4`, `C8` e `CC`). Nele, a altura fica em +5 e a largura em +7, 16 bits big-endian.
- Qualquer outra coisa (PNG, GIF, texto, arquivo cortado antes das medidas): `null`. O parser nunca lê fora do buffer: os índices são conferidos antes, e nenhum `RangeError` escapa.

## Confirmação (`confirm-upload.ts`)

```ts
export async function confirmUpload(
  storage: ImageStorage,
  input: { tenantId: string; key: string; kind: ImageKind },
): Promise<string>; // a chave final
```

1. **I2:** a `key` precisa casar com `IMAGE_KEY`, ter a pasta `incoming` e o prefixo `t/<tenantId>/`. Se não casar, `AppError('not_found')`. A regra foi para cá, e não para a `aparencia/api`, porque as três confirmações (logo, capa e foto) a repetiriam. A `aparencia/api` continua testando o V3b pela rota.
2. `readHead(key, 65_536)`. Com `null`, `not_found`.
3. **I3:** `readImageHeader`. Com `null`, apaga a temporária e lança `image_format_invalid`.
4. **I4:** as medidas precisam ser iguais a `IMAGE_SIZES[kind]`. Se forem diferentes, apaga a temporária e lança `image_dimensions_invalid`.
5. **I6:** copia para `finalKey(tenantId, kind, formato detectado)`, com `Content-Type` `image/webp` ou `image/jpeg` pelo **formato detectado** e `Cache-Control: public, max-age=31536000, immutable`. Depois apaga a temporária e devolve a chave final.

A extensão da final segue os bytes, não a temporária: um JPEG enviado com o ticket de `image/webp` vira `.jpg`. Gravar no banco e o `image.discarded` da antiga (I7) ficam com quem chama.

Os códigos novos em `packages/contracts/src/errors.ts`, num bloco `// Imagens (spec 007, 6.2).`:

```ts
image_format_invalid: { status: 422, message: 'Envie uma imagem WebP ou JPEG' },
image_dimensions_invalid: { status: 422, message: 'A imagem não tem o tamanho esperado. Envie de novo' },
```

## Adaptador de disco (`disk-storage.ts`)

`new DiskImageStorage({ dir, secret, clock })`.

- `signUpload` devolve `{ key, url: '/api/dev/uploads', fields: { key, 'Content-Type', expires, signature } }`. `expires` é o instante em ms (pelo `clock`) mais a validade. `signature` é o HMAC-SHA256 em hex, com `secret`, de `${key}\n${contentType}\n${maxBytes}\n${expires}`. `maxBytes` não vai nos campos: o adaptador guarda o valor que assinou (sempre `IMAGE_MAX_BYTES`) e confere com ele.
- `acceptUpload(fields, file)` faz o papel do S3. Assinatura errada (compare com `timingSafeEqual`), ticket vencido, campo faltando ou `file.type` diferente do `Content-Type` assinado: recusa com `forbidden`. Tamanho 0 ou acima de `maxBytes`: recusa com `validation_failed`. **Confira tudo antes de gravar:** recusado, nada vai para o disco (V3).
- `readHead`: abre o arquivo e lê até `bytes`. `ENOENT` devolve `null`.
- `copy`: `mkdir -p` e `copyFile`. O disco não guarda metadados: o `GET /dev/img/*` deduz o `Content-Type` pela extensão e manda o `Cache-Control` de I6.
- `delete`: `rm` com `force: true`.
- `readFinal(key)`: os bytes, ou `null`, só para chave final (`logo`, `cover` ou `photo`). Uma temporária nunca é servida.
- O diretório padrão é `apps/api/.uploads`, resolvido pelo `import.meta.url` do arquivo e não pelo `cwd`: o e2e sobe a API da raiz. `IMAGE_DISK_DIR` troca o diretório.

## Adaptador S3 (`s3-storage.ts`)

`new S3ImageStorage({ bucket, client })`, com `client: Pick<S3Client, 'send'>`, no molde do `LambdaWorkerTrigger` (`platform/outbox/trigger.ts`). O `createPresignedPost` recebe um `S3Client` completo, então a classe recebe os dois (`client` e `presignClient`), ou um `S3Client` e um `send` de teste. Escolha a forma mais simples que deixe testar sem rede.

- `signUpload`: `createPresignedPost` com `Key`, `Fields: { 'Content-Type': contentType }`, `Conditions: [['content-length-range', 1, maxBytes], ['eq', '$Content-Type', contentType]]` e `Expires: expiresInSeconds`.
- `readHead`: `GetObjectCommand` com `Range: bytes=0-<bytes-1>`. `NoSuchKey` devolve `null`.
- `copy`: `CopyObjectCommand` com `MetadataDirective: 'REPLACE'`, `ContentType` e `CacheControl`.
- `delete`: `DeleteObjectCommand`.

Pacotes: `@aws-sdk/client-s3` e `@aws-sdk/s3-presigned-post`, na mesma linha 3.x do `@aws-sdk/client-lambda` que já está lá. O S3 de verdade só roda no stage (Riscos do README): o teste confere os comandos e a política, não a AWS.

## Rotas

| Rota | Declaração | O que faz |
|---|---|---|
| `POST /staff/images/uploads` | `permission: 'catalog.manage'` | Body `ImageUploadRequest`. Monta `incomingKey(auth.tenantId, contentType)` e devolve `200` com o `ImageUploadTicket` de `signUpload` (`maxBytes: IMAGE_MAX_BYTES`, `expiresInSeconds: 300`) |
| `POST /dev/uploads` | `public: true` | Lê o `multipart/form-data` (`c.req.parseBody()`) e chama `acceptUpload`. `204` |
| `GET /dev/img/*` | `public: true` | `readFinal` da chave depois de `/dev/img/`. Responde `200` com `Content-Type` pela extensão e o `Cache-Control` de I6. Sem chave final válida ou sem arquivo, `404` |

- As rotas de dev só são registradas quando `deps.imageStorage` é um `DiskImageStorage`. O `lambda.ts` sempre monta o S3, então elas não existem no Lambda (seção 8 da spec).
- Todas passam pelo `route()`. **Não acrescente middleware** (`app.use`): o teste Z1 (`apps/api/test/routes.test.ts`) confere a lista exata.
- A spec fala em `GET /img/*` "pela API, com o proxy do Vite". Como a API vive sob `/api`, a rota fica em `/api/dev/img/*`, e o proxy reescreve o caminho. A URL que a loja e o admin veem continua `/img/<chave>`, igual à do CloudFront:
  - `apps/admin/quasar.config.ts` e `apps/loja/quasar.config.ts`: `'/img': { target: 'http://localhost:3000', rewrite: (path) => '/api/dev' + path }`, ao lado do `/api`.
  - `e2e/serve.ts`: o mesmo, encaminhando `/img/*` para `/api/dev/img/*`.

## Injeção

- `AppDeps.imageStorage: ImageStorage` (obrigatório), posto no contexto como `c.set('imageStorage', …)`, ao lado do `clock`.
- `createHandlers(logger, clock, imageStorage)` registra `['image.discarded', [imageDiscarded(imageStorage)]]`.
- `config.ts` ganha `IMAGE_BUCKET` e `IMAGE_DISK_DIR`, os dois opcionais e no `AppConfig` só quando presentes (como o `originSecret`). **Não use `refine` para exigir o bucket:** isso quebraria o teste "exige ORIGIN_SECRET" do `config-log.test.ts`. A cobrança fica no `lambda.ts` e no `worker.ts`, no molde do `WORKER_FUNCTION_NAME`: `IMAGE_BUCKET: obrigatório no Lambda`.
- `local.ts`: `DiskImageStorage` com `IMAGE_DISK_DIR` ou o diretório padrão, `secret` de `randomBytes(32)` a cada partida (ticket vale 5 min; reiniciar a API invalida os pendentes, o que é aceito em dev) e `systemClock`.
- `test/http.ts`: `TestAppOptions.imageStorage?`. Sem ele, `createTestApp` monta um `DiskImageStorage` num `mkdtemp` do `os.tmpdir()`, com o `fakeClock` do teste, e devolve o storage junto: `{ app, clock, imageStorage }`.

## Evento `image.discarded` (`image-discarded.ts`)

- O payload é `{ key: string }`, validado com Zod no handler. Payload inválido lança erro, e o worker segue a política de tentativas que já existe.
- `imageDiscarded(storage): OutboxHandler` chama `storage.delete(key)`.
- Exporte também `appendImageDiscarded(tx, { aggregateType, aggregateId, key }, clock)`, que chama `outbox.append` com `type: 'image.discarded'`. Quem usa é a `aparencia/api`. Nesta tarefa, só o teste chama.

## `dev:seed`

Apaga `<diretório>/t/*/incoming/` do disco (I5: "no disco, o `dev:seed` limpa"). As finais ficam. Se o diretório não existir, nada acontece.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| H1 | `readImageHeader` nas fixtures reais: WebP com perda 512 × 512, WebP sem perda 16 × 16, JPEG 1600 × 600 | Formato e medidas certos |
| H2 | WebP VP8X montado à mão, 800 × 800 | `webp`, 800 × 800 |
| H3 | PNG real · `GIF89a` · texto · os 10 primeiros bytes de cada fixture · buffer vazio | `null` em todos, sem exceção |
| H4 | JPEG com um APP1 de 2 KB antes do SOF | Acha as medidas depois do APP1 |
| C1 (V1) | Temporária PNG enviada como `image/webp`, confirmada como `logo` | `image_format_invalid`; a temporária some |
| C2 | WebP 513 × 512 como `logo` | `image_dimensions_invalid`; a temporária some |
| C3 | WebP 512 × 512 como `logo` · JPEG 1600 × 600 com chave `.webp` como `cover` | Chave final `t/<tenant>/logo/<uuid>.webp` · `…/cover/<uuid>.jpg`; a final existe com os mesmos bytes; a temporária some |
| C4 (I2) | Chave de outro tenant · chave final (`logo/`) · `../` na chave · temporária que não existe | `not_found` nos quatro; nada apagado |
| D1 (I1) | `POST /staff/images/uploads` com `image/png` · `image/webp` | `400` · `200`, chave `t/<tenant>/incoming/<uuid>.webp`, `url` `/api/dev/uploads`, os quatro campos |
| D2 | Atendente, cozinha e courier no `POST /staff/images/uploads` | `403` |
| D3 (V3) | `POST /dev/uploads` com 1 048 577 bytes · 0 bytes | `400`; nada no disco |
| D4 | Assinatura trocada · ticket vencido (avance o `fakeClock` 301 s) · `file.type` diferente do assinado | `403`; nada no disco |
| D5 | Envio válido, `confirmUpload` e `GET /api/dev/img/<final>` | `204`; depois `200` com os mesmos bytes, `Content-Type` certo e `Cache-Control: public, max-age=31536000, immutable` |
| D6 | `GET /api/dev/img/` com uma temporária · com `..` · com chave que não existe | `404` |
| D7 | App montado com um `S3ImageStorage` falso | Nenhuma rota `/dev/` registrada nesse app (confira pelo `app.request`, que devolve `404`) |
| S1 | `S3ImageStorage.signUpload` com credenciais falsas | A `Policy` decodificada (base64 → JSON) traz o `content-length-range` 1 a 1 048 576, o `eq $Content-Type` e uma expiração de 5 min; os campos têm `key` e `Content-Type` |
| S2 | `readHead`, `copy` e `delete` com um `send` falso | Os comandos e os `input` esperados (`Range`, `MetadataDirective: 'REPLACE'`, `CacheControl`); `NoSuchKey` vira `null` |
| S3 | Chave fora de `IMAGE_KEY` em qualquer método dos dois adaptadores | Erro, sem chamar o `send` nem tocar no disco |
| E1 | `appendImageDiscarded` e a varredura do worker, com o arquivo no disco | O arquivo some; rodar o handler de novo com o mesmo evento não falha |
| E2 | Handler com payload sem `key` | Lança erro |
| K1 | `loadConfig` com `IMAGE_BUCKET` e `IMAGE_DISK_DIR` | Os dois no `AppConfig` |

**Fixtures:** gere com o ImageMagick do devcontainer (`convert -size 512x512 xc:'#1E6B47' logo-512.webp`; `-define webp:lossless=true` para o sem perda; `.jpg` e `.png` do mesmo jeito; 513 × 512 para o C2). Guarde em `platform/images/__tests__/fixtures/`, todas com menos de 5 KB. O VP8X (H2) e o APP1 (H4) são montados no teste, a partir das fixtures. Para os 1 048 577 bytes do D3, use um `Uint8Array` gerado no teste, e não um arquivo.

### Testes que mudam

| Arquivo | Mudança |
|---|---|
| `apps/api/test/http.ts` | Helper: `imageStorage` opcional e devolvido por `createTestApp` (não é asserção) |
| `platform/outbox/__tests__/sweep.test.ts`, `worker-loop.test.ts` e `modules/orders/__tests__/orders.auto-cancel.test.ts` | A chamada a `createHandlers` ganha o terceiro argumento. Nenhuma asserção muda |
| `platform/__tests__/config-log.test.ts` | Ganha o caso K1. Os casos que existem não mudam |

O Z1 e as matrizes de rota filtram por prefixo (`/staff/orders`, `/staff/pizza`, `/staff/products`, `/staff/catalog`, `/staff/units`, `:unitId`), e nenhuma pega `/staff/images` nem `/dev/`. Nenhum e2e muda: o proxy novo não toca em `/api`. Se outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- As rotas que confirmam e removem (logo, capa e foto), gravar a chave no banco e gerar o `image.discarded` de verdade (`aparencia/api` e `catalogo/fotos-api`).
- O bucket, o CORS, o OAC, a regra de ciclo de vida de 1 dia e as permissões IAM: vão para o runbook do deploy de stage (ADR-003, Consequências).
- O admin e a loja, além da linha do proxy.

## Ao terminar

Relatório da etapa 5: H1 a H4, C1 a C4, D1 a D7, S1 a S3, E1, E2 e K1, um a um. Roteiro manual, para o que os testes não cobrem (a reescrita do proxy): suba a API local e o admin, copie uma fixture para `apps/api/.uploads/t/<uuid>/logo/<uuid>.webp`, e `curl -I http://localhost:9000/img/<essa chave>` precisa dar `200`, `image/webp` e o `Cache-Control` de I6. Faça o mesmo pela loja (porta 9002) e apague o arquivo depois. Não mate processos que já estejam nas portas 3000, 9000 e 9002: se estiverem ocupadas, use os servidores que já estão rodando e diga isso no relatório. Commit local, sem push.
