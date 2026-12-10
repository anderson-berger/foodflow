# `plataforma/app` — O app da plataforma (`apps/platform`)

> Spec [010](../010-admin-plataforma.md): seções 2, 8 e 10 (CSP e origens); decisões 146, 147 e 156 · Depende de: `plataforma/restaurantes-api`, `auth/convite` · Modelo: Sonnet · Revisão Opus: não (revisão da condutora)
> Branch: `feat/plataforma-app` · Commit: `feat(plataforma): app da plataforma com lista, cadastro e detalhe (plataforma/app)`
> Escrita contra a `feat/auth-convite`, antes do merge dela (PR #143, já na `main`).

## Objetivo

O operador entra em `http://127.0.0.1:9100`, vê os restaurantes, cadastra um novo e recebe o link do dono pronto para o WhatsApp. No detalhe, ele edita os dados, suspende ou reativa, gera outro link e vê a auditoria. A API já está pronta (PRs da 2 e da 3). Esta tarefa é só front, mais o cliente HTTP e o encaixe do app novo nas ferramentas.

## O que fica para depois

- **Situação na lista** (último pedido, pedidos no mês, cancelados sem aceite, falhas, "acesso pendente", "suporte ativo"): vem na `plataforma/situacao`, que acrescenta o campo `situation` ao contrato. Aqui a lista mostra nome, slug, status, plano, modelo e o link da loja. Deixe o componente da linha pronto para receber colunas novas, sem colunas vazias.
- **Entrar e sair do suporte:** `plataforma/suporte`.
- **CSP e origens de stage e prod:** a infraestrutura de stage ainda não existe (T15b). O runbook de stage ganha uma linha de pendência (abaixo).

## Arquivos

| Arquivo | O que muda |
|---|---|
| `apps/platform/` | App novo, copiando o esqueleto do `apps/admin` (`package.json` com nome `@foodflow/platform`, `quasar.config.ts`, `index.html`, `tsconfig.json`, `src/boot/api.ts`, `src/router/`, `src/stores/session.ts`, `src/App.vue`, `src/css/app.css`). Sem as fontes, o tema e o kit do admin (156) |
| `apps/platform/quasar.config.ts` | `devServer: { host: '127.0.0.1', port: 9100, strictPort: true }`, proxy de `/api` para `http://localhost:3000` (sem `/img`). Cores do Quasar padrão; `lang: 'pt-BR'`; plugins `Notify`, `Dialog`, `Clipboard` só se usados |
| `packages/api-client/src/platform.ts` | Novo: `platformMe`, `listTenants`, `createTenant`, `getTenant`, `updateTenant`, `suspendTenant`, `reactivateTenant`, `createOwnerInvite`, validando a resposta com os contratos de `platform.ts` |
| `packages/api-client/src/index.ts` | Inclui o `platformApi` |
| `package.json` (raiz) | `typecheck` e `build` incluem `-w @foodflow/platform` |
| `tools/dev.ts` | Quarto servidor: `{ name: 'platform', workspace: '@foodflow/platform', port: 9100 }` |
| `vitest.config.ts` | Projeto `platform`, como o `admin` |
| `.dependency-cruiser.cjs` | `no-cross-app` inclui `platform` em `^@foodflow/(api\|admin\|loja\|platform)`; `frontends-no-backend` passa a valer para `apps/platform` |
| `tools/depcruise/rules.test.ts` | Um caso de `frontends-no-backend` vindo de `apps/platform` |
| `tools/lint/brand.ts` (chamada no `lint` da raiz) | Inclui `apps/platform` |
| `eslint.config.*` | Se o admin tem bloco próprio (Vue), o `apps/platform` entra no mesmo |
| `docs/runbooks/bootstrap-aws-neon.md` | Pendência: a origem da plataforma entra no `ALLOWED_ORIGINS` (`platform`) e na CSP quando o domínio sair (decisão 147) |
| `docs/domains/` | Um parágrafo em `platform.md` (ou arquivo novo `plataforma.md`) sobre o app e o operador |

Antes de começar: `grep -rn "apps/admin\|@foodflow/admin" --include=*.ts --include=*.cjs --include=*.js --include=*.json . | grep -v node_modules | grep -v dist` para achar toda ferramenta que lista os apps.

## Telas

Português, de 390 px a 1440 px. Layout simples do Quasar: barra no topo com "FoodFlow · Plataforma", o nome do operador e "Sair".

**Login** (`/login`): e-mail e senha. `invalid_credentials` mostra "E-mail ou senha incorretos". Sem sessão, toda rota leva ao login. A sessão é lida por `GET /platform/me`.

**Lista** (`/restaurantes`):
- Tabela (cartões a 390 px): nome, slug, status (selo "Suspenso" quando for o caso), plano, modelo, link da loja.
- Busca por nome ou slug, no front.
- Botão "Novo restaurante".

**Cadastro** (`/restaurantes/novo`):
- Campos: nome, slug, plano, modelo (`Standard` ou `Custom`), observações, nome do dono, e-mail do dono.
- O slug é sugerido a partir do nome (minúsculas, sem acento, espaço vira hífen, só `[a-z0-9-]`, até 40) até o operador editar o campo. Abaixo do campo, o endereço ao vivo: `<slug>.<domínio>`. O domínio vem de `storeUrl` de qualquer restaurante da lista, ou de uma constante do ambiente de build. Escolha o mais simples e diga no relatório.
- Validação no front com o `CreateTenantInput` (slug reservado avisa antes de enviar). Os erros da API (`slug_taken`, `slug_reserved`, `validation_failed`) aparecem no campo.
- Ao criar, a tela de sucesso mostra:
  - com convite: o link, botão "Copiar link" e botão "Copiar mensagem" com o texto pronto: "Olá, {dono}! Seu acesso ao FoodFlow está pronto. Defina a sua senha por este link (vale 72 horas): {link}";
  - sem convite (conta já tinha senha): "O dono já tem acesso. Ele entra com a senha de sempre."
- O link aparece só nessa tela: não vai para o store, o `localStorage` nem o log.

**Detalhe** (`/restaurantes/:id`):
- Dados com "Editar" (nome, plano, modelo, observações).
- Dono (nome e e-mail).
- "Suspender" ou "Reativar", com diálogo de confirmação que diz o efeito ("A loja sai do ar e a equipe perde o acesso ao admin").
- "Gerar link do dono": a mesma caixa de link e mensagem do cadastro, dizendo se é primeiro acesso ou redefinição.
- Auditoria: as linhas (quando, quem, ação em português, resumo do `details`).

A sugestão de slug, a mensagem do WhatsApp e o texto de cada ação da auditoria ficam em `.ts` testáveis (`apps/platform/src/tenants/*.ts`).

## Testes

- `apps/platform/src/__tests__/slug.test.ts`: acentos, espaços, símbolos, limite de 40, hífens repetidos e nas pontas, nome que vira slug reservado.
- `whatsapp-message.test.ts`, `audit-text.test.ts`: o texto de cada caso.
- Testes de componente (como os do admin, com um `api-mock.ts` próprio): login com erro; lista com busca; cadastro com `slug_taken` no campo; sucesso com e sem convite; suspender pede confirmação; gerar link mostra a caixa.
- `guards.test.ts`: sem sessão vai para `/login`; com sessão, `/login` vai para `/restaurantes`.
- `packages/api-client`: as entradas novas na tabela do `endpoints.test.ts`.

### Testes que mudam

- `packages/api-client/__tests__/endpoints.test.ts`: só entradas novas.
- `tools/depcruise/rules.test.ts`: só o caso novo.
- `tools/lint/brand.test.ts`: se ele chama o `run` com a lista de apps, inclui `apps/platform`.

Se outro teste precisar mudar de asserção, pare e relate.

## Capturas

Com a API do worktree e o `apps/platform` no ar, um operador criado pelo `platform:operator-add` e dois restaurantes de teste (slug começando por `cap-`): capturas a 1440 px e a 390 px do login, da lista, do cadastro com o endereço ao vivo, do sucesso com o link e do detalhe com a auditoria. Se as portas 3000 e 9100 estiverem ocupadas, use outras só por linha de comando, sem commitar.

## Fora do escopo

- Situação, suporte, CSP de stage (acima).
- Tema da loja e kit do admin (156).
- Criar operadores pela tela (spec, 12).

## Ao terminar

Relatório da etapa 5: cada tela conferida contra a spec, seção 8; as capturas (caminhos e o que se viu); a verificação completa. Commit local, sem push.
