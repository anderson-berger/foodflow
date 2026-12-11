// Textos do Início (spec 009b): saudação, frase dos pedidos e linhas dos atalhos. Funções puras.
import type { Role } from '@foodflow/contracts';

/** A hora (0 a 23) vem por parâmetro: a tela passa a do relógio. */
export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function pendingSentence(count: number): string {
  if (count <= 0) return 'Nenhum pedido esperando você.';
  if (count === 1) return 'Um pedido está esperando você aceitar.';
  return `${count} pedidos estão esperando você aceitar.`;
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Com os dois números, "N sabores · M produtos"; sem um deles, só o título e uma linha fixa. */
export function menuShortcutText(flavors: number | null, products: number | null): string {
  if (flavors === null || products === null) return 'Sabores e produtos';
  return `${plural(flavors, 'sabor', 'sabores')} · ${plural(products, 'produto', 'produtos')}`;
}

/** O atalho do Cardápio no cardápio novo: "N produtos"; sem o dado, uma linha fixa. */
export function productsShortcutText(products: number | null): string {
  return products === null ? 'Produtos e categorias' : plural(products, 'produto', 'produtos');
}

export interface DeliveryShortcutInput {
  mode: 'off' | 'fixed' | 'neighborhoods';
  neighborhoods: number;
  pickup: boolean;
}

/** "N bairros" no modo por bairro; nos outros, o modo. Sem dado, uma linha fixa. */
export function deliveryShortcutText(input: DeliveryShortcutInput | null): string {
  if (!input) return 'Taxas e retirada';
  if (input.mode === 'neighborhoods') return plural(input.neighborhoods, 'bairro', 'bairros');
  if (input.mode === 'fixed') return 'Taxa fixa';
  return input.pickup ? 'Só retirada' : 'Sem entrega';
}

/** "agora", "há 5 min", "há 2 h" ou "há 3 dias". */
export function waitingText(createdAt: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(createdAt).getTime()) / 60_000));
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  return `há ${plural(Math.floor(hours / 24), 'dia', 'dias')}`;
}

const ROLE_LABELS: Record<Role, string> = {
  owner: 'Dono',
  manager: 'Gerente',
  attendant: 'Atendente',
  kitchen: 'Cozinha',
  courier: 'Entregador',
  support: 'Suporte',
};

export const roleLabel = (role: Role): string => ROLE_LABELS[role];
