# `plataforma/suporte` — Entrar e sair do suporte, e conta suspensa

> Spec [010](../010-admin-plataforma.md): seções 4.4, 7, 8, 9 e 11 (P9 na parte do admin, P10, P11); decisões 149, 152 e 157 · Depende de: `plataforma/app` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/plataforma-suporte` · Commit: `feat(plataforma): entrar e sair do suporte, faixa no admin e conta suspensa (plataforma/suporte)`

## Objetivo

No detalhe do restaurante, o operador clica em "Entrar como suporte". A conta dele ganha a membership `support` naquele restaurante, e a tela mostra o link do admin. Ele entra no admin com a própria senha (157) e vê a faixa "Modo suporte · Sair do suporte" em todas as telas. Ao sair, pela plataforma ou pela faixa, a membership fica `disabled` e o acesso cai na requisição seguinte. No admin, quem só tem vínculo com restaurante suspenso vê "Esta conta está suspensa. Fale com o suporte." no login.

A migration já tem o papel `support` no check de `tenant_memberships.role` e as ações `support.enter` e `support.leave` na auditoria (`plataforma/acesso`). Esta tarefa não tem migration.

## O que fica para depois

- **Selo "suporte ativo" na lista** e a lista de operadores em suporte: vêm na `plataforma/situacao` (`situation.activeSupport`). Aqui o detalhe só diz se **a conta deste operador** está em suporte.
- **Tela de equipe:** não existe. S5 vale para o que há hoje: o papel `support` não aparece em nenhum seletor.

## Regras (da spec, 4.4)

- **S1, entrar:** cria a membership `support` da conta do operador no tenant, ou reativa a que estava `disabled`. Escopo: todas as unidades.
- **S2:** se a conta do operador já é membro com outro papel, `409 already_member`. Entrar já estando ativo devolve `200`, sem nova auditoria.
- **S3, sair:** `status = 'disabled'`. Pela plataforma (`DELETE /platform/tenants/:id/support`) ou pela faixa do admin (`POST /staff/support/leave`). Sair sem estar em suporte devolve `200`, sem auditoria.
- **S4:** restaurante suspenso bloqueia o suporte: entrar num suspenso dá `409 invalid_status`. O login já ignora tenant suspenso (`memberships.repo.ts`).
- **A5:** entrar e sair gravam `support.enter` e `support.leave` em `platform_audit`, na mesma transação. Sair pela faixa do admin também audita, com o operador como autor.

## Arquivos

| Arquivo | O que muda |
|---|---|
| `packages/contracts/src/authz.ts` | `ROLES` ganha `support` **no fim**; `ROLE_PERMISSIONS.support` = as permissões do `owner` (152). Exporte também `ASSIGNABLE_ROLES` (todos menos `support`), para S5 |
| `packages/contracts/src/errors.ts` | `already_member` (409, "Esta conta já é da equipe deste restaurante") e `tenant_suspended` (403, "Esta conta está suspensa. Fale com o suporte.") |
| `packages/contracts/src/platform.ts` | `SupportState = { active: boolean, adminUrl: z.url() }`; `PlatformTenantDetail` ganha `support: SupportState` (o estado da conta do operador que pediu) |
| `apps/api/src/platform/auth/auth.service.ts` | Escopo `'all'` para `owner` e `support` (linha do `role === 'owner'`). Login pela origem `admin` sem nenhuma membership ativa em tenant ativo, mas com membership ativa em tenant suspenso: `403 tenant_suspended`, **sem criar sessão** |
| `apps/api/src/modules/platform-admin/` | Serviço `enterSupport` e `leaveSupport` (S1 a S3, A5) e as rotas `POST` e `DELETE /platform/tenants/:id/support`, que devolvem `SupportState`. O detalhe preenche `support` |
| `apps/api/src/modules/platform-admin/` (rota staff) | `POST /staff/support/leave`, com `permission: 'units.read'` (o `route()` só tem os três tipos). O serviço confere `role === 'support'`; senão, `403 forbidden`. Pode morar no próprio `platform-admin`, desde que a rota fique sob `/staff/` |
| `packages/api-client/src/platform.ts` | `enterSupport(id)` e `leaveSupport(id)` |
| `packages/api-client/src/` (staff) | `leaveSupport` do lado do admin, no arquivo de staff que fizer mais sentido (ex.: um `support-staff.ts` novo, incluído no `index.ts`). Nome diferente do da plataforma, para não colidir no spread do `createApiClient`: `staffLeaveSupport` |
| `apps/platform/src/pages/TenantDetailPage.vue` | Cartão "Suporte": fora, botão "Entrar como suporte"; dentro, "Você está em modo suporte", o link "Abrir o admin" (`adminUrl`) e "Sair do suporte". Suspenso: botão desligado com "Reative o restaurante antes de entrar como suporte" |
| `apps/platform/src/tenants/audit-text.ts` | Textos de `support.enter` ("Entrou como suporte") e `support.leave` ("Saiu do suporte") |
| `apps/admin/src/modules/home/home-view.ts` | `ROLE_LABELS.support = 'Suporte'` |
| `apps/admin/src/layouts/MainLayout.vue` | Faixa no topo, em todas as telas, quando `session.me?.role === 'support'`: "Modo suporte · {restaurante}" e botão "Sair do suporte". Ao sair: `staffLeaveSupport`, `logout` e `/login?aviso=suporte-encerrado` |
| `apps/admin/src/pages/LoginPage.vue` e o mapa de erros do login | `tenant_suspended` mostra a mensagem do contrato; aviso `suporte-encerrado` mostra "Você saiu do modo suporte." |
| `docs/domains/` | Um parágrafo sobre o suporte no `platform.md` e, se existir o domínio de auth, a regra do `tenant_suspended` |

Antes de começar: `grep -rn "ROLES\b" --include=*.ts --include=*.vue apps packages | grep -v node_modules` para ver tudo que itera os papéis. As matrizes `it.each(ROLES)` das rotas passam a rodar com `support` e devem continuar passando sem mudar asserção (P11). Se uma delas precisar de ajuste no helper de login (`signInAs` com escopo de unidade), ajuste o helper, não a asserção, e diga no relatório.

## Telas

**Plataforma, detalhe** (`/restaurantes/:id`): o cartão "Suporte" fica entre "Dono" e "Suspender". Entrar e sair não pedem confirmação. Erro `already_member`: "Sua conta já é da equipe deste restaurante. Entre no admin com ela." `invalid_status`: a mensagem do botão desligado.

**Admin, faixa:** fixa no topo, acima do cabeçalho, com cor de aviso do tema do admin (sem cor nova solta: o `lint` de cores vale para a loja, mas siga os tokens do admin). A 390 px, cabe em uma linha: "Modo suporte" e o botão "Sair".

**Admin, login:** `tenant_suspended` aparece no lugar do erro de senha.

## Testes

- `apps/api/src/modules/platform-admin/__tests__/platform-admin.support.test.ts` (novo):
  - P10: entra, cria unidade e mexe no cardápio pelo admin com a sessão `admin` do operador; sai; a requisição seguinte dá `403`; duas linhas de auditoria.
  - Reativar uma membership `disabled` (não cria outra); entrar duas vezes (uma auditoria); sair sem estar (`200`, nenhuma auditoria).
  - `409 already_member` com a conta já `manager` do tenant.
  - `409 invalid_status` com o tenant suspenso.
  - `POST /staff/support/leave`: com `support` desliga e audita; com `owner` dá `403`.
  - Isolamento: entrar no tenant A não dá acesso ao B.
- `auth`: login com membership só em tenant suspenso dá `403 tenant_suspended` e não cria sessão; com outra membership ativa, entra normal (P9, parte do admin).
- P11: as matrizes `it.each(ROLES)` existentes cobrem `support`. Um teste de contrato: `ROLE_PERMISSIONS.support` igual ao do `owner`, e `ASSIGNABLE_ROLES` sem `support`.
- `apps/platform`: detalhe entra, mostra o link do admin, sai; botão desligado com o tenant suspenso; `already_member` aparece.
- `apps/admin`: faixa aparece só com `role: 'support'`; "Sair do suporte" chama a API, faz logout e vai para o login com o aviso; login com `tenant_suspended` mostra a mensagem.
- `packages/api-client`: as entradas novas na tabela do `endpoints.test.ts`.

### Testes que mudam

- `packages/contracts/test/orders.test.ts` (Q11): `support` entra no fim das três listas.
- `packages/contracts/test/coupons.test.ts` (T7): `['owner', 'manager', 'support']`.
- `apps/api/src/modules/catalog-availability/__tests__/catalog-availability.routes.test.ts` ("só owner e manager mudam o modo"): `support` no fim das duas listas.
- `apps/platform/src/__tests__/audit-text.test.ts` ("ação desconhecida"): troque `support.enter` por uma ação inventada (ex.: `tenant.unknown`) e teste os dois textos novos à parte.
- `apps/platform/src/__tests__/fixtures.ts` e os testes de detalhe: o `PlatformTenantDetail` ganha `support`.
- `packages/api-client/__tests__/endpoints.test.ts`: só entradas novas.
- `apps/admin/src/__tests__/appearance.test.ts` e `menu.test.ts`: iteram os papéis; só mudam se a asserção depender da lista exata. Se mudar, diga no relatório.

Se outro teste precisar mudar de asserção, pare e relate.

## Capturas

Com o `npm run dev` do usuário no ar (portas 3000, 9000, 9002 e 9100 ocupadas), suba a API e os apps do worktree em outras portas, só por linha de comando, sem commitar. Use um banco próprio e descartável, como na `plataforma/app`. Operador pelo `dev:seed` (`operador@foodflow.test`) ou pelo `platform:operator-add`.

A 1440 px e a 390 px: o detalhe da plataforma fora e dentro do suporte; o admin com a faixa (Início e uma tela de cardápio); o login do admin com `tenant_suspended`. Salve em `<scratchpad>/capturas-plataforma-suporte/` e olhe cada imagem.

## Fora do escopo

- Selo e lista de suporte ativo na lista da plataforma (`plataforma/situacao`).
- Trocar de sessão entre a plataforma e o admin com um clique (157).
- Tela de equipe e qualquer seletor de papel.
- e2e de ponta a ponta (`plataforma/aceite`).

## Ao terminar

Relatório da etapa 5: cada regra S1 a S5 e cada critério (P9 no admin, P10, P11) com o teste que o cobre; as capturas (caminhos e o que se viu); a verificação completa. Commit local, sem push.
