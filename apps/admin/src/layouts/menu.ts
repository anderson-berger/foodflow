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
      {
        label: 'Produtos',
        icon: 'sym_r_restaurant_menu',
        to: '/cardapio/produtos',
        permission: 'catalog.read',
      },
      {
        label: 'Disponibilidade hoje',
        icon: 'sym_r_event_available',
        to: '/cardapio/disponibilidade',
        permission: 'catalog.read',
      },
      {
        label: 'Configuração',
        icon: 'sym_r_tune',
        to: '/cardapio/configuracao',
        permission: 'catalog.read',
      },
    ],
  },
  {
    label: 'Loja',
    inBreadcrumb: true,
    items: [
      { label: 'Dados', icon: 'sym_r_storefront', to: '/loja/dados', permission: 'units.update' },
      {
        label: 'Horários',
        icon: 'sym_r_schedule',
        to: '/loja/horarios',
        permission: 'units.update',
      },
      {
        label: 'Entrega',
        icon: 'sym_r_two_wheeler',
        to: '/loja/entrega',
        permission: 'units.update',
      },
      {
        label: 'Pagamento',
        icon: 'sym_r_payments',
        to: '/loja/pagamento',
        permission: 'units.update',
      },
      {
        label: 'Aparência',
        icon: 'sym_r_palette',
        to: '/loja/aparencia',
        permission: 'catalog.read',
      },
    ],
  },
];

/** "Trocar de empresa" só faz sentido com mais de um vínculo. */
export function showTenantSwitch(memberships: readonly unknown[]): boolean {
  return memberships.length > 1;
}

/** O menu que a pessoa vê: sem item que ela não pode abrir, e sem seção vazia. */
export function visibleMenu(can: (permission: Permission) => boolean): MenuSection[] {
  return MENU.flatMap((section) => {
    const items = section.items.filter((item) => !item.permission || can(item.permission));
    return items.length > 0 ? [{ ...section, items }] : [];
  });
}

/**
 * O "onde estou" do cabeçalho: o item cujo `to` é o caminho ou um prefixo dele
 * (`/cardapio/produtos/novo` → Produtos). Sem item, `null`.
 */
export function breadcrumb(path: string): { section: string | null; label: string } | null {
  for (const section of MENU) {
    for (const item of section.items) {
      if (path === item.to || path.startsWith(`${item.to}/`)) {
        return { section: section.inBreadcrumb ? section.label : null, label: item.label };
      }
    }
  }
  return null;
}
