# T12 — Admin

> Spec: seções 10.6, 12, 46/47 (decisões) · Depende de: T11 · Revisão Opus: não
> **Bloqueada pela decisão 47** (Composition API vs Options API). Não comece antes da confirmação.

## Arquivos

Estrutura de 12, mais:

```
apps/admin/package.json, quasar.config.ts       @quasar/app-vite, TS, Pinia, Vue Router; porta 9000; proxy /api → http://localhost:3000
apps/admin/src/boot/api.ts                      createApiClient(); em ApiError 401, limpa a sessão e vai para /login
apps/admin/src/stores/session.ts                me, can(permission), load(), selectTenant(), logout()
apps/admin/src/router/routes.ts, guards.ts      sem sessão → /login; sem tenant → /empresa
apps/admin/src/layouts/MainLayout.vue           QLayout, menu com "Unidades", nome da empresa ativa, botão sair
apps/admin/src/pages/LoginPage.vue, SelectTenantPage.vue
apps/admin/src/modules/units/routes.ts, useUnits.ts, pages/UnitsListPage.vue, pages/UnitFormPage.vue
apps/admin/src/__tests__/*.test.ts              Vitest: store de sessão e guards
```

## Comportamento

- **Login:** `invalid_credentials` → "E-mail ou senha incorretos."; `too_many_attempts` → "Muitas tentativas. Tente de novo em alguns minutos." Com uma empresa → `/unidades`; com mais de uma → `/empresa`; com nenhuma → mensagem "Sua conta não tem acesso a nenhuma empresa" e logout.
- **Lista:** nome, endereço, interruptor Aberta/Fechada (só com `can('units.toggle_open')`), botão "Nova unidade" (só com `can('units.create')`). O interruptor fica desabilitado enquanto a chamada está em andamento e volta ao estado anterior se ela falhar.
- **Formulário:** nome, telefone (só dígitos, com dica "DDD + número"), endereço. Campo vazio vai como `null`, nunca como `""`. No `PATCH`, manda só os campos alterados mais o `version`. Em `409`: avisa "Outra pessoa alterou esta unidade. Os dados foram recarregados." e recarrega. Em `400`: mostra o erro no campo indicado por `details[].path`.
- Textos da interface em português; nenhum `fetch` direto (só o api-client); nenhum `if (role === ...)`.

## Critérios de aceite

- `vue-tsc --noEmit` e lint passam.
- Testes do store: `can()` reflete `permissions` do `/me`; `logout()` limpa tudo.
- Testes dos guards: os três redirecionamentos.
- Manual (registrar no PR): com `local.ts` + `dev:seed`, entrar como dono e como atendente e conferir o que cada um vê. O teste automático completo é o E1 (T14).

## Fora do escopo

Equipe, convites, configurações da loja, tema.
