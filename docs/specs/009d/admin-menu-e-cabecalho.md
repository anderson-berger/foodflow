# `admin/menu-e-cabecalho`

Spec: [`009d-admin-moldura.md`](../009d-admin-moldura.md) · decisão 188 · branch `feat/admin-menu-e-cabecalho` · modelo: Sonnet.

Maquete: <https://claude.ai/artifact/Rcff8mLsy8XbmLRV5zr8vV>. Ela é a referência de medidas, cores e espaçamentos.

## Objetivo

Trocar a moldura do admin: o menu lateral vira seções planas, preso à borda, e entra um cabeçalho com onde estou, o estado da loja e o perfil. O conteúdo das telas não muda, a não ser o `eyebrow` (sai) e o título de Cupons (vira Promoções).

## Arquivos

| Arquivo | O que muda |
|---|---|
| `apps/admin/quasar.config.ts` | `extras` ganha `'material-symbols-rounded'` |
| `apps/admin/src/layouts/menu.ts` | Seções no lugar de grupos; `breadcrumb()` novo (código abaixo) |
| `apps/admin/src/layouts/MainLayout.vue` | Menu, cabeçalho e perfil novos |
| `apps/admin/src/components/StoreStatusCard.vue` | Vira `StoreStatusPill.vue` (`git mv`), pílula do cabeçalho |
| `apps/admin/src/modules/units/unit-status.ts` | `unitStatusShort()` novo |
| `apps/admin/src/css/app.css` | Sai o canto e a sombra de `.q-drawer--left`; entra a borda |
| `apps/admin/src/components/PageHeader.vue` | Sai a prop `eyebrow` |
| `ProductsPage.vue`, `ProductFormPage.vue`, `ConfigPage.vue` (menu), `AvailabilityPage.vue`, `AppearancePage.vue`, `units/components/StoreScreen.vue` | Sai o `eyebrow=` |
| `apps/admin/src/modules/coupons/pages/CouponsPage.vue` | `title="Cupons"` → `title="Promoções"` |
| `apps/admin/src/__tests__/menu.test.ts` | Reescrito para as seções e o `breadcrumb` |
| `apps/admin/src/__tests__/unit-status*.test.ts` (o que já testa `unitStatusText`; se não houver, `unit-status.test.ts`) | Casos do `unitStatusShort` |
| `e2e/tests/*.spec.ts` | Ver "Testes que mudam" |

## `menu.ts`

```ts
import type { Permission } from '@foodflow/contracts';

export interface MenuItem {
  label: string;
  /** Nome do Material Symbols Rounded, com o prefixo `sym_r_`. */
  icon: string;
  to: string;
  permission?: Permission;
}

export interface MenuSection {
  label: string;
  /** O rótulo da seção entra no "onde estou" do cabeçalho. */
  inBreadcrumb: boolean;
  items: MenuItem[];
}

// A ordem do menu (spec 009d).
export const MENU: MenuSection[] = [
  {
    label: 'Operação',
    inBreadcrumb: false,
    items: [
      { label: 'Início', icon: 'sym_r_home', to: '/inicio' },
      { label: 'Pedidos', icon: 'sym_r_receipt_long', to: '/pedidos', permission: 'orders.read' },
      { label: 'Promoções', icon: 'sym_r_sell', to: '/cupons', permission: 'coupons.manage' },
    ],
  },
  {
    label: 'Cardápio',
    inBreadcrumb: true,
    items: [
      { label: 'Produtos', icon: 'sym_r_restaurant_menu', to: '/cardapio/produtos', permission: 'catalog.read' },
      { label: 'Disponibilidade hoje', icon: 'sym_r_event_available', to: '/cardapio/disponibilidade', permission: 'catalog.read' },
      { label: 'Configuração', icon: 'sym_r_tune', to: '/cardapio/configuracao', permission: 'catalog.read' },
    ],
  },
  {
    label: 'Loja',
    inBreadcrumb: true,
    items: [
      { label: 'Dados', icon: 'sym_r_storefront', to: '/loja/dados', permission: 'units.update' },
      { label: 'Horários', icon: 'sym_r_schedule', to: '/loja/horarios', permission: 'units.update' },
      { label: 'Entrega', icon: 'sym_r_two_wheeler', to: '/loja/entrega', permission: 'units.update' },
      { label: 'Pagamento', icon: 'sym_r_payments', to: '/loja/pagamento', permission: 'units.update' },
      { label: 'Aparência', icon: 'sym_r_palette', to: '/loja/aparencia', permission: 'catalog.read' },
    ],
  },
];

/** "Trocar de empresa" só faz sentido com mais de um vínculo. */
export function showTenantSwitch(memberships: readonly unknown[]): boolean { /* igual a hoje */ }

/** O menu que a pessoa vê: sem item que ela não pode abrir, e sem seção vazia. */
export function visibleMenu(can: (permission: Permission) => boolean): MenuSection[] { /* … */ }

/**
 * O "onde estou" do cabeçalho: o item cujo `to` é o caminho ou um prefixo dele
 * (`/cardapio/produtos/novo` → Produtos). Sem item, `null`.
 */
export function breadcrumb(path: string): { section: string | null; label: string } | null { /* … */ }
```

Para o `breadcrumb`, "prefixo" quer dizer `path === to || path.startsWith(to + '/')`. A seção vem preenchida só quando `inBreadcrumb` é `true`. O `breadcrumb` não olha permissão.

## `MainLayout.vue`

- `q-layout view="lHh LpR fFf"`. O "l" do canto de cima deixa o menu na altura toda, com o cabeçalho à direita. O "L" do meio **continua maiúsculo** (PR #191: com "l" o menu rolava junto com a página).
- `q-drawer`: `show-if-above`, `:width="248"`, `bordered`. O drawer tem três partes numa coluna:
  1. o topo com 64 px e uma linha embaixo: logo de 32 px (raio 10 px; sem logo, a inicial em branco sobre `--ff-primary`) e o nome do restaurante (Bricolage, 16 px, 700);
  2. a lista, que rola sozinha (`min-height: 0; overflow-y: auto`, como hoje): para cada seção, o rótulo (11.5 px, 600, maiúsculas, `letter-spacing: .06em`, cor `--ff-text-3`) e os itens;
  3. nada embaixo. O cartão da loja, o perfil, "Trocar de empresa" e "Sair" saem do drawer.
- Item: `q-item` com `:to`, altura 40 px (44 px abaixo de 1024 px), raio 10 px, ícone de 20 px, 12 px entre o ícone e o texto (a seção `avatar` do Quasar tem `min-width` de 56 px: baixe para `min-width: 0` e `padding-right: 12px`), texto 14 px, 500, cor `--ff-text-secondary`. Hover: fundo `#f1f1f4`. Ativo (`active-class`): fundo `--ff-primary-soft`, texto e ícone `--ff-primary`, 600. Use `exact` só se o Início ficar ativo em toda rota; senão, deixe como hoje.
- `q-header`: fundo `--ff-surface`, texto `--ff-text`, `bordered`, sem sombra. Dentro dele, nesta ordem:
  1. `<SupportBanner />`, como hoje;
  2. uma `q-toolbar` de 64 px (56 px abaixo de 1024 px), com padding lateral de `--ff-col-pad`:
     - abaixo de 1024 px (`lt-md`): o botão redondo do menu (`aria-label="Abrir o menu"`) e o nome do restaurante (Bricolage, 16 px, 700, com reticências);
     - a partir de 1024 px (`gt-sm`): o "onde estou", 14 px. Com seção: "Cardápio", uma barra "/" em `--ff-text-3` e o item em `--ff-text`, 600. Sem seção: só o item, 600. Sem `breadcrumb`, nada;
     - um espaço que cresce (`q-space`);
     - `<StoreStatusPill />`;
     - o perfil: `q-btn` flat, sem caixa alta, com o avatar de 34 px (a inicial, como hoje) e, a partir de 1024 px, o nome (13.5 px, 600) e o papel (12 px, `--ff-text-3`) em duas linhas, mais uma seta para baixo. `aria-label="Abrir o perfil"`. Ele abre um `q-menu` de 220 px com: o e-mail (`session.me.account.email`, 12.5 px, `--ff-text-3`), "Trocar de empresa" (`to="/empresa"`, só com `canSwitchTenant`) e "Sair" (cor `--ff-error`, chama o `logout()` de hoje).
- O `q-banner` de erro do logout e o `router-view` ficam como estão.

## `StoreStatusPill.vue`

- `git mv` do `StoreStatusCard.vue`; o store, o `canToggle` e o ponto continuam.
- Pílula: borda de 1 px `--ff-border`, raio 999 px, altura 40 px, padding `4px 4px 4px 14px`. Dentro: o ponto de 8 px, o texto em 13.5 px, 600, e o botão.
- A partir de 1024 px: o texto é o `unitStatusText` (`data-testid="store-status"` nele, como hoje). O botão fica na pílula: 32 px de altura, raio 999 px, 13 px, 600. "Pausar" com fundo `#f1f1f4` quando aberta; "Retomar" com fundo `--ff-primary` e texto branco quando pausada. `aria-label` "Pausar a loja" e "Retomar a loja". Sem `canToggle`, sem botão.
- Abaixo de 1024 px: a pílula é um botão com o ponto e o `unitStatusShort` (altura 32 px). Ele abre um `q-menu` com o `unitStatusText` (com o `data-testid`), o botão Pausar ou Retomar (largura toda, 44 px) e o `toggleError`.
- O `toggleError`, no desktop, aparece logo abaixo da pílula, com `role="alert"`, em `--ff-error`, 12 px. Use posição absoluta para não empurrar o cabeçalho.
- Sem unidade carregada, nada (como hoje).

## `unitStatusShort`

```ts
/** O estado em uma palavra, para a pílula do cabeçalho no celular. */
export function unitStatusShort(status: OpeningStatus): 'Aberta' | 'Pausada' | 'Fechada' {
  if (status.open) return 'Aberta';
  return status.paused ? 'Pausada' : 'Fechada';
}
```

## `app.css`

Troque o bloco `.q-drawer--left` por:

```css
.q-drawer--left {
  overflow: hidden;
}
```

A borda vem do `bordered` do `q-drawer`; ajuste a cor para `--ff-border` (`.q-drawer--bordered` / `.q-header--bordered`). O fundo `--ff-surface` do `.q-drawer` fica.

## Critérios de aceite

1. `menu.test.ts`: o dono vê três seções, na ordem Operação, Cardápio, Loja, com os itens e rotas da tabela acima.
2. `menu.test.ts`: sem permissão nenhuma, sobra só a seção Operação com o Início. Só com `units.read`, a seção Loja some; com `units.read` e `units.update`, ela tem Dados, Horários, Entrega e Pagamento (os dois casos do teste de hoje).
3. `menu.test.ts`: `breadcrumb('/cardapio/produtos/novo')` é `{ section: 'Cardápio', label: 'Produtos' }`; `breadcrumb('/pedidos')` é `{ section: null, label: 'Pedidos' }`; `breadcrumb('/loja/entrega')` é `{ section: 'Loja', label: 'Entrega' }`; `breadcrumb('/empresa')` é `null`; `breadcrumb('/cardapio')` é `null`.
4. `menu.test.ts`: o "Trocar de empresa" continua só com mais de um vínculo.
5. Teste do `unitStatusShort` com aberta, pausada e fechada.
6. Nenhum `eyebrow` sobra em `apps/admin/src` (`grep -rn eyebrow apps/admin/src` vazio).
7. A tela de cupons tem o título "Promoções".
8. Capturas, olhadas, de Início, Produtos e Entrega a 1440 × 900 e a 390 × 844, mais o menu aberto e o menu do perfil aberto, a 390 e a 1440, e o menu da pílula aberto a 390. Confira em cada uma:
   - o menu sem sombra nem canto, com as três seções e o item da tela marcado;
   - o cabeçalho alinhado com o topo do menu (64 px), com o "onde estou" certo;
   - a pílula e o perfil sem quebrar linha a 390 px, com nome do restaurante longo cortado por reticências (teste trocando o nome no navegador, se precisar);
   - na tela baixa (1440 × 700), a lista do menu rolando sozinha.
9. A verificação da raiz passa.

## Testes que mudam

- `apps/admin/src/__tests__/menu.test.ts`: reescrito (critérios 1 a 4).
- `e2e/tests/smoke.spec.ts:24`, `e2e/tests/aparencia.spec.ts:27`, `e2e/tests/plataforma.spec.ts:90`: sai a linha `getByText('Loja', { exact: true }).click()` (o item já está visível).
- `e2e/tests/aparencia.spec.ts:68`, `e2e/tests/cardapio-produtos.spec.ts:14`: sai a linha `getByRole('button', { name: 'Cardápio', expanded: false }).click()`.
- `e2e/tests/cupons.spec.ts:20`: o heading passa a ser `'Promoções'`.

Antes de fechar, `grep` nos `apps/admin/src/__tests__` e nos `e2e/tests` por `StoreStatusCard`, `Pausar a loja`, `Retomar a loja`, `store-status`, `Sair`, `Trocar de empresa`, `eyebrow`, `Cupons` e pelos rótulos do menu. Qualquer outro teste que precise mudar de asserção: pare e relate.

## Fora do escopo

- Contador de pedidos, "Ver minha loja", cor das ações, cartões e largura das telas, a tela "Iniciar turno".
- Trocar ícones fora do menu (as telas continuam com `material-icons`).
- Mudar o `SupportBanner` por dentro.

## Dependências

Nenhuma: a base é a `main` em `a7b1b29`.

## Documentação

- `docs/ROADMAP.md`: nada (a condutora atualiza).
- `docs/domains/`: se houver um domínio do admin que descreve o menu (`grep -rln "menu lateral\|Trocar de empresa" docs/domains`), atualize a frase.
