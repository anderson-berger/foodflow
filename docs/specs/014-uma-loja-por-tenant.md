# 014 — Uma loja por tenant

Status: aprovada em 11/12/2026 (PR #184; decisões 179 a 181). Tarefas em [`014/README.md`](014/README.md).

## Por que

O admin mistura dois níveis. Em "Loja", Dados, Horários, Entrega e Pagamento são de **uma unidade**; Aparência é da **empresa**; Unidades é a **lista** de unidades. A unidade em uso fica guardada só no navegador. Quem abre o admin não sabe se está mexendo na empresa ou numa loja.

O dono pode ter negócios diferentes: uma pizzaria, uma hamburgueria, uma sorveteria. Cada um tem a sua marca, o seu cardápio e, muitas vezes, o seu CNPJ. Com várias unidades num tenant, um negócio diferente teria de dividir o cardápio, os cupons e a aparência com os outros, e o gerente de uma loja teria acesso ao cardápio das outras.

O caminho mais simples, e correto para esse caso, é **cada negócio ser um tenant**.

## Como funciona

- Um tenant é uma loja: uma marca, um cardápio, uma aparência, um endereço na internet e **uma unidade**.
- Outro negócio do mesmo dono é **outro tenant**, com outra URL. A plataforma cria cada um.
- O dono entra com o mesmo e-mail nos dois. No admin, "Trocar de empresa", no rodapé do menu, leva à tela de escolha.
- A unidade nasce junto com o tenant, com o nome do restaurante. O dono só preenche telefone, endereço, horários, entrega e pagamento em Loja.
- O admin não mostra mais a lista de Unidades, nem o botão de criar unidade.
- Por dentro, nada some: a tabela `units`, o `unit_id` do pedido e o `membership_units` continuam. Uma filial da mesma marca volta a ser possível depois, sem refazer o banco.

## Decisões

| # | Resumo |
|---|---|
| 179 | Na v1, um tenant é uma loja, com uma unidade. Outro negócio é outro tenant. O banco continua multiunidade (decisão 1) |
| 180 | A unidade nasce com o tenant, na mesma transação. Nenhum papel tem `units.create`. Tenant sem unidade ganha uma por migration |
| 181 | O admin perde a lista de Unidades; "Trocar de empresa" entra no rodapé do menu |

O texto completo está no [`decisoes.md`](../decisoes.md). Elas mudam o menu da 144 e o que nasce com o tenant na 151. O seletor de unidade do checkout (110) continua no código, mas não aparece com uma unidade só.

## Regras

### Criação do tenant (decisão 180)

- O `createTenant` ([`platform-admin.service.ts`](../../apps/api/src/modules/platform-admin/platform-admin.service.ts)) insere a unidade na mesma transação do tenant, do domínio e do vínculo do dono. Nome da unidade = nome do restaurante. Telefone e endereço nulos. Sem `unit_settings`: a loja nasce sem vender, como uma unidade nova hoje.
- Vale para os três caminhos que usam o serviço: a plataforma, o `tenant:create` e o `dev:seed`. O `dev:seed` deixa de inserir a própria unidade e passa a usar a que veio do serviço, renomeada para o nome do seed.
- O serviço devolve o id da unidade para quem chama dentro da API (o seed). O contrato público da plataforma (`CreateTenantResult`) não muda.
- Migration: cada tenant sem nenhuma unidade ganha uma, com o nome do tenant. Tenant com mais de uma unidade (só no ambiente local) fica como está: não há dado real (decisão 177).

### Admin e permissão (decisão 181)

- `units.create` sai do dono e, por consequência, do `support` ([`authz.ts`](../../packages/contracts/src/authz.ts)). A permissão continua na lista `PERMISSIONS`, sem papel. O `POST /staff/units` continua de pé e responde `403` a todos. Fica nesta parte, e não na criação do tenant, porque dois e2e criam unidade pela tela: o E1 do `smoke.spec.ts` e o passo 6 do `plataforma.spec.ts`. Eles passam a editar a unidade que já existe.

- O item "Unidades" sai do grupo Loja no menu ([`menu.ts`](../../apps/admin/src/layouts/menu.ts)).
- As rotas `/loja/unidades`, `/loja/unidades/nova`, `/loja/unidades/:id` e os redirecionamentos antigos `/unidades*` levam a `/loja/dados`. As páginas `UnitsListPage.vue` e `UnitFormPage.vue` saem.
- Os avisos de "sem unidade" ([`StoreScreen.vue`](../../apps/admin/src/modules/units/components/StoreScreen.vue) e [`OrdersPage.vue`](../../apps/admin/src/modules/orders/pages/OrdersPage.vue)) perdem o "Criar unidade" e passam a dizer: "Esta loja ainda não tem unidade. Fale com o suporte."
- O seletor de unidade das telas de Loja e do painel de pedidos já só aparece com mais de uma unidade. Continua assim.
- O rodapé do menu, acima de "Sair" ([`MainLayout.vue`](../../apps/admin/src/layouts/MainLayout.vue)), ganha "Trocar de empresa", só para quem tem mais de um vínculo ativo (`session.memberships`), e leva a `/empresa`.

## Fora do escopo

- **Equipe.** Convidar gerente, atendente ou cozinha pelo admin vira spec própria. Com uma unidade por tenant, ela não precisa de escolha de unidade.
- **Filial da mesma marca** (cardápio compartilhado entre lojas, preço por loja). Volta quando aparecer um cliente com esse caso.
- Mudança na loja (`apps/loja`) ou no checkout.
- Mudança na tela de criar restaurante da plataforma (`apps/platform`). O formulário não muda.
- Apagar a coluna `units.is_open` ou outra limpeza no banco.

## Tarefas

| Ordem | Tarefa | Módulo | Depende de |
|---|---|---|---|
| 1 | [`plataforma/unidade-no-cadastro`](014/plataforma-unidade-no-cadastro.md) | plataforma, unidades, db | — |
| 2 | [`admin/uma-loja`](014/admin-uma-loja.md) | admin, contratos, e2e | 1 e `cardapio/remover-antigos-telas` (as duas mexem no `menu.ts`) |

## Critérios de aceite

1. Um restaurante criado pela plataforma tem exatamente uma unidade, com o nome dele, logo depois de criado. Teste de API.
2. O `tenant:create` e o `dev:seed` também. Depois do `dev:seed`, cada tenant do seed tem uma unidade só, com o nome do seed.
3. Falha no meio da criação (ex.: slug repetido) não deixa unidade órfã: o teste da transação cobre a unidade.
4. Depois da migration, nenhum tenant fica sem unidade. `npm run lint:sql` passa.
5. `POST /staff/units` responde `403` para dono, gerente e suporte.
6. No admin, o menu não tem "Unidades", e `/loja/unidades`, `/loja/unidades/nova` e `/unidades` levam a `/loja/dados`.
7. Com dois vínculos, o rodapé do menu mostra "Trocar de empresa", que leva a `/empresa`. Com um vínculo, o item não aparece.
8. O E1 do `smoke.spec.ts` e o passo 6 do `plataforma.spec.ts` editam a unidade que nasceu com o tenant, sem criar outra.
9. Capturas a 1440 e a 390 px do menu aberto e de Loja › Dados, olhadas antes de dar por pronto.
10. `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` passam, e o `npm run e2e` passa antes do push.
