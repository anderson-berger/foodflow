# `aparencia/api` — Tema, logo e capa pela API

> Spec [007](../007-aparencia.md): seções 5, 6.2 (I2 e I7), 7, 8 e 11 (V2, V3b, V4, V6, V9) · Decisões 117, 120, 121 e 122 · Depende de: `aparencia/migration` e `imagens/armazenamento` · Modelo: Sonnet · Revisão Opus: sim (confirmação de chave de outro tenant)
> Branch: `feat/aparencia-api` · Commit: `feat(api): tema, logo e capa da loja (aparencia/api)`
> Escrita contra a `feat/imagens-armazenamento` em `7c261b6`, que vai para a `main` no mesmo PR deste arquivo. A `aparencia/migration` vai antes, no PR dela.

## Objetivo

Criar o módulo `appearance` na API: ler e gravar o tema, confirmar e remover o logo e a capa, e pôr a aparência no `PublicStore`. O `api-client` ganha as funções das rotas novas. Nenhuma tela muda: a tela é da `admin/aparencia`, e a loja só mostra as imagens na `loja/imagens`.

## Arquivos

```
apps/api/src/modules/appearance/index.ts                       novo
apps/api/src/modules/appearance/appearance.repository.ts       novo
apps/api/src/modules/appearance/appearance.service.ts          novo
apps/api/src/modules/appearance/appearance.mapper.ts           novo
apps/api/src/modules/appearance/appearance.routes.ts           novo
apps/api/src/modules/appearance/__tests__/                     novo
apps/api/src/app.ts                                            registerAppearanceRoutes
apps/api/src/modules/units/units.service.ts                    appearance no getPublicStore
apps/api/src/platform/images/image-discarded.ts                o handler confere o tenant da chave
packages/contracts/src/appearance.ts                           PublicAppearance
packages/contracts/src/units.ts                                PublicStore ganha appearance
packages/api-client/src/appearance-staff.ts                    novo
packages/api-client/src/index.ts                               ...appearanceStaffApi(request) e requestImageUpload
```

O molde do módulo é o `catalog-availability`: uma linha opcional por tenant, `version` 0 cria, e `409` com versão velha. Siga também o `docs/guides/novo-modulo.md`, seção 4 (API).

## Contratos

Em `appearance.ts`:

```ts
/** O que a loja recebe: sem o version (spec 007, seção 7). */
export const PublicAppearance = Appearance.omit({ version: true });
export type PublicAppearance = z.infer<typeof PublicAppearance>;
```

Em `units.ts`: `PublicStore` ganha `appearance: PublicAppearance`. Nenhum outro contrato muda.

## Rotas

| Rota | Permissão | Entrada | Saída |
|---|---|---|---|
| `GET /staff/appearance` | `catalog.read` | — | `200` `Appearance` |
| `PUT /staff/appearance/theme` | `catalog.manage` | `PutThemeInput` | `200` `Appearance`; `409 version_conflict` |
| `PUT /staff/appearance/logo` · `/cover` | `catalog.manage` | `ConfirmImageInput` | `200` `Appearance` |
| `DELETE /staff/appearance/logo` · `/cover` | `catalog.manage` | — | `200` `Appearance` |

O `POST /staff/images/uploads` já existe (`imagens/armazenamento`).

## Regras

**Sem linha.** O `GET` e o `PublicStore` devolvem `DEFAULT_THEME`, as URLs nulas e `version: 0` (V6). Quem cria a linha é o primeiro `PUT`.

**Tema.** Como o `putCatalogSettings`: com `version` 0, `insert … on conflict (tenant_id) do nothing returning`; senão, `update … where version = $v`, somando 1 e com `updated_at = now()`. Sem linha devolvida, `version_conflict`.

**Logo e capa.** O fluxo, na ordem (I7):

1. **Fora da transação:** `confirmUpload(c.get('imageStorage'), { tenantId, key, kind: 'logo' | 'cover' })`. Ela cobre I2 a I6 e lança `not_found`, `image_format_invalid` ou `image_dimensions_invalid`. Nada de rede dentro do `withTenant`.
2. **Na transação:**
   - Lê a linha com `for update`.
   - Grava a chave nova com `insert … on conflict (tenant_id) do update set <coluna> = excluded.<coluna>, version = tenant_appearance.version + 1, updated_at = now()`. Sem linha, a linha nasce com o tema padrão e `version` 1.
   - Se havia chave antiga, chama `appendImageDiscarded(tx, { aggregateType: 'tenant_appearance', aggregateId: tenantId, key: antiga }, clock)`.
3. Devolve o `Appearance` da linha gravada.

Se a transação falhar, a cópia vira órfã: é aceito (I7).

**Remover.** Na transação: `for update`. Se a chave não é nula, grava nulo, soma 1 no `version`, atualiza o `updated_at` e chama `appendImageDiscarded` com a chave antiga. Sem linha ou com a chave já nula, nada muda e não há evento. Devolve sempre `200` com o `Appearance`: remover é idempotente.

**Version.** As imagens não recebem `version` (seção 8 da spec: a última vence), mas toda gravação na linha soma 1, como no resto do sistema. A tela da `admin/aparencia` guarda o `version` que cada resposta traz. Isso vai escrito na tarefa dela.

**URLs.** `logoUrl` e `coverUrl` saem de `imageUrl(key)` (de `platform/images`). Com chave nula, a URL é `null`. O banco nunca guarda URL (seção 5).

**`PublicStore`.** O `getPublicStore` chama, dentro da transação que já abre, uma função exportada pelo `index.ts` do módulo, por exemplo `findPublicAppearance(tx)`, que devolve o `PublicAppearance`. A regra `module-internals-are-private` só deixa o `units` importar pelo `index.ts`.

**Handler do `image.discarded`.** A defesa a mais da revisão da `imagens/armazenamento`: se a `key` do payload não começar com `t/<event.tenantId>/`, o handler lança erro e não apaga nada. É a mesma política do payload inválido.

## `api-client`

`appearance-staff.ts`, no molde do `catalog-staff.ts`:

```ts
getAppearance: () => request('/staff/appearance', Appearance),
putAppearanceTheme: (input: PutThemeInput) => request('/staff/appearance/theme', Appearance, { method: 'PUT', body: input }),
putAppearanceImage: (slot: 'logo' | 'cover', input: ConfirmImageInput) => …  // PUT /staff/appearance/<slot>
deleteAppearanceImage: (slot: 'logo' | 'cover') => …                         // DELETE /staff/appearance/<slot>
requestImageUpload: (input: ImageUploadRequest) => request('/staff/images/uploads', ImageUploadTicket, { method: 'POST', body: input }),
```

O envio do arquivo para a `url` do ticket (o `POST` multipart, direto ao S3 ou ao `/api/dev/uploads`) **não** entra no `api-client`: ele vai para outra origem e não devolve JSON. Isso é da `admin/aparencia`.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| P1 (V6) | `GET /staff/appearance` e `PublicStore` de um tenant sem linha | `DEFAULT_THEME`, `logoUrl` e `coverUrl` nulos; no `GET`, `version: 0` |
| P2 | `PUT theme` com `version` 0 · de novo com 0 · com 1 · com 1 de novo | `200`, `version` 1 · `409` · `200`, `version` 2 · `409` |
| P3 | `PUT theme` com uma cor fora da lista | `400` |
| P4 | `PUT logo` com uma temporária válida (512 × 512), sem linha antes | `200`; `logoUrl` `/img/t/<tenant>/logo/<uuid>.webp`; linha criada com o tema padrão e `version` 1; a final existe no storage, a temporária não; nenhum `image.discarded` |
| P5 (V4) | Três `PUT logo` seguidos, cada um com uma temporária nova | Três chaves finais diferentes; dois `image.discarded`, com a primeira e a segunda chave; depois da varredura do worker, só a terceira existe no storage; rodar o handler de novo não falha |
| P6 (V2) | `PUT logo` com WebP 513 × 512 · `PUT cover` com o logo de 512 × 512 | `422 image_dimensions_invalid` nos dois; a temporária some; a linha não muda |
| P7 (V3b) | `PUT logo` com a temporária de outro tenant · com uma chave final do próprio tenant · com chave inexistente | `404` nos três; nada apagado no storage; a linha não muda |
| P8 | `DELETE cover` com capa · `DELETE cover` de novo · `DELETE logo` sem linha | `200`, `coverUrl` nulo, `version` +1, um `image.discarded` · `200`, nada muda, sem evento · `200` com o padrão, sem linha criada |
| P9 | `PublicStore` depois de P4 | `appearance.logoUrl` igual ao do `GET`; sem `version` |
| P10 (V9) | Atendente, cozinha e courier no `PUT theme`, `PUT logo`, `PUT cover`, `DELETE logo` e `DELETE cover` | `403` em todos. O `GET` segue `catalog.read`: tire da `ROLE_PERMISSIONS` quem tem e quem não tem, sem fixar papéis no teste |
| P11 | Isolamento: tenant A grava o tema; tenant B lê | B vê o padrão |
| P12 | Handler com `key` de outro tenant que não o do evento | Lança erro; o arquivo continua no storage |
| P13 | `api-client`: as cinco funções novas | Método, caminho e corpo certos, no molde do `endpoints.test.ts` |

As temporárias dos testes são postas direto no `DiskImageStorage` do `createTestApp` (com as fixtures de `platform/images/__tests__/fixtures/`), sem passar pelo `/api/dev/uploads`: o envio já tem teste próprio. Copie o helper que precisar para os testes do módulo, porque o depcruise não deixa um módulo importar `__tests__` de outro. Use o `fakeClock` para o worker.

### Testes que mudam

| Arquivo | Mudança |
|---|---|
| `apps/api/src/modules/units/__tests__/units.public.test.ts` | A resposta inteira ganha `appearance` com o padrão; a lista de chaves passa a ser `['appearance', 'storeName', 'units']` |
| `packages/api-client/__tests__/endpoints.test.ts` | `ENDPOINTS` ganha as cinco funções novas; a fixture de `PublicStore` ganha `appearance` |
| `packages/api-client/__tests__/http.test.ts` | A fixture de `PublicStore`, se tiver, ganha `appearance` |
| `apps/loja/src/__tests__/StorePage.test.ts`, `StorePage.operation.test.ts`, `CheckoutPage.test.ts` | Fixtures de `PublicStore` ganham `appearance` com o padrão. Nenhuma asserção muda |
| `packages/store-core/testing/catalog-fixture.ts` e `packages/store-core/test/operation.test.ts` | Idem |

Antes de fechar, rode `grep -rn "storeName" apps packages e2e --include=*.ts --include=*.vue` e confira se alguma fixture ficou de fora. Se outro teste precisar mudar de asserção, pare e relate. Nenhum e2e muda: a loja ainda não lê `appearance`.

## Fora do escopo

- A foto do produto e do sabor (`catalogo/fotos-api`).
- Mostrar logo e capa na loja (`loja/imagens`) e a tela do admin (`admin/aparencia`).
- Aplicar o tema na loja (003b).
- O `dev:seed` continua sem linha de aparência.

## Ao terminar

Relatório da etapa 5: P1 a P13, um a um. Rode `npm run e2e` (a mudança do `PublicStore` passa pela loja) e diga o resultado. Commit local, sem push.
