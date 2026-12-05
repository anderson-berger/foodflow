# Spec 007 — tarefas

Fonte da verdade: [`../007-aparencia.md`](../007-aparencia.md) (aprovada em 04/12/2026). **Se uma tarefa e a spec divergirem, vale a spec.** O status de cada tarefa fica no [`ROADMAP.md`](../../ROADMAP.md). Armazenamento: [ADR-003](../../decisions/ADR-003-armazenamento-de-imagens.md).

Regra para quem executa: uma tarefa por sessão, um PR. Leia a tarefa inteira e depois só as seções da spec que ela cita. Se precisar inventar estrutura, pare e pergunte. Se um teste fora da lista "Testes que mudam" da tarefa precisar mudar de asserção, pare e relate.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Com migration, rode também `npm run lint:sql`. Nas tarefas que pedem, rode `npm run e2e`.

**Os arquivos das tarefas (`<modulo>-<nome>.md`)** vão na branch da tarefa anterior (decisão 98). O da primeira, `aparencia/listas-tema`, vai num PR de docs, porque traz as listas de cor e fonte para você aprovar (pergunta 2 da seção 13 da spec).

## Plano

| Ordem | Tarefa (ID) | Módulo | Entrega | Depende de | Modelo | Revisão Opus | Critérios |
|---|---|---|---|---|---|---|---|
| 1 | [`aparencia/listas-tema`](aparencia-listas-tema.md) | aparencia | Listas de cor, fundo, fonte e raio em `contracts`, `ThemeTokens`, `Appearance` e os contratos de envio; teste de contraste | — | Sonnet | | V7 |
| 2 | [`aparencia/migration`](aparencia-migration.md) | aparencia | `tenant_appearance` com RLS e checks pelos ids das listas; `photo_key` em `products` e `pizza_flavors` | 1 | Sonnet | ✔ | Seção 5 |
| 3 | [`imagens/armazenamento`](imagens-armazenamento.md) | imagens | `ImageStorage` (em `platform/images`) com os adaptadores de disco e S3, leitura do cabeçalho (WebP e JPEG), a conferência I2 a I6, rotas só de dev (`/api/dev/uploads`, `/api/dev/img/*` atrás do proxy de `/img`), `POST /staff/images/uploads` e o handler do `image.discarded` | 1 | Sonnet | ✔ | I1 a I6, V1, V3 |
| 4 | [`aparencia/api`](aparencia-api.md) | aparencia | `GET` e `PUT` do tema, confirmar e remover logo e capa, `appearance` no `PublicStore`, `api-client` | 2, 3 | Sonnet | ✔ | I2, I7, V2, V3b, V4, V6, V9 |
| 5 | [`catalogo/fotos-api`](catalogo-fotos-api.md) | catalogo | Confirmar e remover a foto do produto e do sabor; `photoUrl` nos catálogos público e do admin; `api-client` | 4 | Sonnet | | I8, V5 |
| 6 | [`admin/aparencia`](admin-aparencia.md) | admin | Menu Aparência: logo, capa, as quatro listas e a prévia; o preparo da imagem no navegador (`cropRect` e canvas) e o fluxo de envio | 4 | Sonnet | | V8 |
| 7 | [`admin/fotos-catalogo`](admin-fotos-catalogo.md) | admin | A foto nos formulários de produto e de sabor, com "Trocar" e "Remover" | 5, 6 | Sonnet | | Seção 9 |
| 8 | [`loja/imagens`](loja-imagens.md) | loja | Logo e capa no topo, foto no cartão do produto e do sabor, na loja de hoje (seção 4) | 5 | Sonnet | | Seção 4 |
| 9 | [`aparencia/aceite`](aparencia-aceite.md) | aparencia | E2E V10, `docs/domains/` (aparência e imagens), guia de demonstração | 7, 8 | Sonnet | ✔ | V10 |

## Ordem e paralelismo

```
listas-tema ─┬─ migration ──────┬─ aparencia/api ─┬─ fotos-api ─┬─ fotos-catalogo ─┬─ aceite
             └─ armazenamento ──┘                 │             └─ loja/imagens ───┘
                                                  └─ admin/aparencia ─┘
```

- `aparencia/migration` e `imagens/armazenamento` não mexem nos mesmos arquivos: podem correr juntas.
- Depois da `aparencia/api`, a `catalogo/fotos-api` e a `admin/aparencia` podem correr juntas: uma mexe na API, a outra no admin.
- A `admin/fotos-catalogo` reusa o fluxo de envio da `admin/aparencia`: corre depois dela.
- Só uma tarefa por vez roda o e2e: as portas são as mesmas.

## Riscos

| Risco | Onde | Como fica coberto |
|---|---|---|
| A URL assinada do S3 só roda de verdade no stage | `imagens/armazenamento` | O adaptador de disco segue as mesmas condições (I1); o roteiro do deploy de stage confere um envio real |
| Navegador sem WebP no canvas (Safari antigo) | `admin/aparencia` | Cai para JPEG (decisão 118); roteiro manual no iPhone |
| Um tenant confirmar a temporária de outro | `aparencia/api`, `catalogo/fotos-api` | I2 e V3b; revisão Opus |
| A lista de cores não passar no AA | `aparencia/listas-tema` | V7 trava a lista; cor reprovada não entra |
