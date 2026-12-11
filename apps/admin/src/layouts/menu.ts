import type { Permission } from '@foodflow/contracts';

export interface MenuLink {
  label: string;
  icon: string;
  to: string;
  permission?: Permission;
}

export interface MenuGroup {
  label: string;
  icon: string;
  /** Com `children`, o item é um grupo que abre e fecha. */
  to?: string;
  permission?: Permission;
  children?: MenuLink[];
  /** Rotas que começam com este prefixo deixam o grupo aberto. */
  prefix?: string;
}

// A ordem do menu (spec 009).
export const MENU: MenuGroup[] = [
  { label: 'Início', icon: 'home', to: '/inicio' },
  { label: 'Pedidos', icon: 'receipt_long', to: '/pedidos', permission: 'orders.read' },
  {
    label: 'Cardápio',
    icon: 'local_pizza',
    prefix: '/cardapio',
    children: [
      { label: 'Pizzas', icon: 'local_pizza', to: '/cardapio/pizzas', permission: 'catalog.read' },
      {
        label: 'Produtos',
        icon: 'lunch_dining',
        to: '/cardapio/produtos',
        permission: 'catalog.read',
      },
      {
        label: 'Disponibilidade hoje',
        icon: 'event_available',
        to: '/cardapio/disponibilidade',
        permission: 'catalog.read',
      },
      {
        label: 'Configuração',
        icon: 'tune',
        to: '/cardapio/configuracao',
        permission: 'catalog.read',
      },
    ],
  },
  { label: 'Promoções', icon: 'sell', to: '/cupons', permission: 'coupons.manage' },
  {
    label: 'Loja',
    icon: 'storefront',
    prefix: '/loja',
    children: [
      { label: 'Dados', icon: 'badge', to: '/loja/dados', permission: 'units.update' },
      { label: 'Horários', icon: 'schedule', to: '/loja/horarios', permission: 'units.update' },
      { label: 'Entrega', icon: 'two_wheeler', to: '/loja/entrega', permission: 'units.update' },
      { label: 'Pagamento', icon: 'payments', to: '/loja/pagamento', permission: 'units.update' },
      { label: 'Aparência', icon: 'palette', to: '/loja/aparencia', permission: 'catalog.read' },
      { label: 'Unidades', icon: 'store', to: '/loja/unidades', permission: 'units.read' },
    ],
  },
];

/** O menu que a pessoa vê: sem item que ela não pode abrir, e sem grupo vazio. */
export function visibleMenu(can: (permission: Permission) => boolean): MenuGroup[] {
  const allowed = (permission?: Permission) => !permission || can(permission);
  return MENU.flatMap((group) => {
    if (!group.children) return allowed(group.permission) ? [group] : [];
    const children = group.children.filter((child) => allowed(child.permission));
    return children.length > 0 ? [{ ...group, children }] : [];
  });
}
