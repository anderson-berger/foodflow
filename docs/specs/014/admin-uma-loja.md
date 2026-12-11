# `admin/uma-loja`: o admin sem a lista de Unidades

> Spec [014](../014-uma-loja-por-tenant.md): seção "Admin e permissão" e a decisão 181. Critérios: 5 a 10.
> Depende de: `plataforma/unidade-no-cadastro` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/admin-uma-loja` · Commit: `feat(admin): uma loja por tenant, sem a lista de Unidades (admin/uma-loja)`

## Objetivo

Com a unidade nascendo junto com o tenant, o admin deixa de mostrar a lista de Unidades e o criar unidade. Quem tem mais de uma empresa troca por "Trocar de empresa", no rodapé do menu.

Pausar e Retomar não se perdem: o `StoreStatusCard`, no rodapé do menu, já faz isso para quem tem `units.toggle_open`.

## Permissão

Em [`authz.ts`](../../../packages/contracts/src/authz.ts), `units.create` sai do `OWNER_PERMISSIONS` (o `support` usa a mesma lista). A permissão continua em `PERMISSIONS`, sem papel. O `POST /staff/units` não muda e passa a responder `403` a todos.

## Admin

- **Menu** ([`menu.ts`](../../../apps/admin/src/layouts/menu.ts)): sai o item "Unidades" do grupo Loja.
- **Rotas** ([`units/routes.ts`](../../../apps/admin/src/modules/units/routes.ts)): `loja/unidades`, `loja/unidades/nova` e `loja/unidades/:id` viram `redirect: '/loja/dados'`. Os redirecionamentos antigos (`unidades`, `unidades/nova`, `unidades/:id`) também levam a `/loja/dados`. Sem `meta.permission` nos redirecionamentos.
- **Páginas:** saem `UnitsListPage.vue` e `UnitFormPage.vue`. O `UnitDataForm.vue`, o `useUnits.ts` e o `useUnitForm` ficam como estão: a limpeza do modo "criar" não é desta tarefa.
- **Avisos de "sem unidade"**, sem link de criar:
  - [`StoreScreen.vue`](../../../apps/admin/src/modules/units/components/StoreScreen.vue): o texto vira "Esta loja ainda não tem unidade. Fale com o suporte." e sai o `#action` com "Criar unidade".
  - [`OrdersPage.vue`](../../../apps/admin/src/modules/orders/pages/OrdersPage.vue): o `EmptyState` fica com o título "Nenhuma unidade disponível" e o texto "Esta loja ainda não tem unidade. Fale com o suporte."
- **Trocar de empresa** ([`MainLayout.vue`](../../../apps/admin/src/layouts/MainLayout.vue)): na `q-list` do rodapé, acima de "Sair", um `q-item` com o ícone `swap_horiz` e o texto "Trocar de empresa", que leva a `/empresa`. Ele só aparece com `session.memberships.length > 1`. O guard já deixa abrir `/empresa` nesse caso (`guards.ts`, linha ~34).

## e2e

- **`smoke.spec.ts`, E1:** o nome do teste vira `'E1: editar a unidade no admin e vê-la na loja'`. O passo "cria a unidade Centro" vira "renomeia a unidade para Centro": o dono abre Loja › Dados, troca o Nome "Matriz" por "Centro" e salva pela barra do rodapé. Espere "Dados salvos.". O passo dos horários perde a escolha no seletor "Unidade", que não aparece mais com uma unidade só. O resto continua: a loja forno-alto mostra "Centro · Aberta agora", e a nonna-verde não mostra "Centro". O `smoke.spec.ts` é o último arquivo da suíte (`workers: 1`, ordem alfabética), então a troca de nome não afeta os outros. Confira isso antes de confiar.
- **`plataforma.spec.ts`, passo 6:** o título vira `'6. Implantação: o operador entra no admin e dá nome à unidade'`. Em vez de Unidades › Nova unidade, o operador abre Loja › Dados, vê o Nome "Cantina Aceite" (a unidade nasceu com o tenant), troca para "Centro" e salva. Espere "Dados salvos.". O passo 8 conta as ações de auditoria da plataforma e não muda.
- Faça um `grep` nos `e2e/tests/*.spec.ts` por "Unidades", "Nova unidade", `getByLabel('Unidade')` e `/unidades`. Se aparecer outro uso, PARE e relate.

## Testes que mudam

- [`guards.test.ts`](../../../apps/admin/src/__tests__/guards.test.ts): no teste "criar e editar pedem permissão…" (linha ~88), o mapa das rotas reais perde `loja/unidades/nova: 'units.create'` e `loja/unidades/:id: 'units.update'`; as três rotas de Unidades ficam sem `meta.permission` (são redirecionamentos). O nome do teste muda para dizer isso. Os outros casos passam a rota pronta ao guard (`guard({ path, meta })`), sem ler o roteador: não mudam.
- [`menu.test.ts`](../../../apps/admin/src/__tests__/menu.test.ts): a lista de `/loja` perde `/loja/unidades`. No teste "as telas da unidade pedem units.update", quem só tem `units.read` deixa de ver o grupo Loja: `children(readOnly)` fica `undefined`, e `children(canEdit)` perde "Unidades".
- Teste novo do "Trocar de empresa", num teste de componente do `MainLayout` se já houver molde, ou como função pura `showTenantSwitch(memberships)` em `menu.ts`, testada em `menu.test.ts`. Aparece com dois vínculos e não aparece com um.
- API, [`units.routes.test.ts`](../../../apps/api/src/modules/units/__tests__/units.routes.test.ts):
  - A matriz Z2 (papel × rota) não muda: ela calcula o esperado pelo `ROLE_PERMISSIONS` e passa a esperar `403` no `POST /staff/units` para todos os papéis. É ela que cobre o critério 5.
  - "POST → 201 com a unidade no formato do contrato (U1)" passa a conferir o formato pelo `PATCH /staff/units/:unitId` (`200`, `Unit.strict()`, com os espaços aparados).
  - "name com dois emojis é aceito" passa para o `PATCH`.
  - No U2, as linhas `POST` saem. Entram no `PATCH` as que faltam: "name só com espaços" e "endereço longo".
- API, [`nul-byte.test.ts`](../../../apps/api/src/platform/http/__tests__/nul-byte.test.ts): os dois casos com `post('/staff/units', …)` ("também numa chave" e "o texto escrito por extenso passa") passam para outra rota `POST` que o dono tem e que aceita um campo de texto, como `/staff/units/:unitId/neighborhoods` (`{ name }`). O que cada caso confere não muda: `400` com o nul na chave, e sucesso com o texto `\u0000` por extenso.
- API, [`require-permission.test.ts`](../../../apps/api/src/platform/authz/__tests__/require-permission.test.ts): **não muda**. A sonda `POST /staff/_probe` com `units.create` é chamada por um gerente, que continua sem a permissão.
- Outro teste da API que crie unidade pela rota e quebre: PARE e relate.

## Fora do escopo

- Tela de Equipe.
- Limpar o modo "criar" do `UnitDataForm` e do `useUnitForm`, e o `useUnits`.
- Mudanças na loja ou no checkout.

## Capturas (critério 9)

O menu aberto (dono, com o "Trocar de empresa": use uma conta com dois vínculos ou o operador com dois suportes) e Loja › Dados, a 1440 e a 390 px, olhados. Siga a memória do projeto para capturas com o dev do usuário no ar: o admin do worktree numa porta 90xx, com login pela 9000.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test && npm run e2e
```

Rode o e2e só com as portas 3000, 9000, 9002 e 9100 livres. Veja o dono de cada porta com `ss -ltnp` e `readlink /proc/<pid>/cwd`. Não mate nada: espere, por até ~25 min.

## Entrega

- Um commit, sem push.
- Na entrega:
  - os arquivos;
  - os testes existentes que mudaram;
  - as capturas;
  - o resultado do e2e;
  - toda decisão que esta tarefa não fixava.
