// Menu do admin: seções, ordem, itens escondidos sem permissão e o "onde estou".
import { ROLE_PERMISSIONS, type Permission, type Role } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { breadcrumb, showTenantSwitch, visibleMenu } from '../layouts/menu';

const canAs = (role: Role) => (permission: Permission) =>
  ROLE_PERMISSIONS[role].includes(permission);

const section = (can: (permission: Permission) => boolean, label: string) =>
  visibleMenu(can).find((item) => item.label === label);

describe('menu', () => {
  it('o dono vê as três seções, na ordem, com os itens e as rotas', () => {
    const menu = visibleMenu(canAs('owner'));

    expect(menu.map((item) => item.label)).toEqual(['Operação', 'Cardápio', 'Loja']);
    expect(menu.map((item) => item.items.map((i) => [i.label, i.to]))).toEqual([
      [
        ['Início', '/inicio'],
        ['Pedidos', '/pedidos'],
        ['Promoções', '/cupons'],
      ],
      [
        ['Produtos', '/cardapio/produtos'],
        ['Disponibilidade hoje', '/cardapio/disponibilidade'],
        ['Configuração', '/cardapio/configuracao'],
      ],
      [
        ['Dados', '/loja/dados'],
        ['Horários', '/loja/horarios'],
        ['Entrega', '/loja/entrega'],
        ['Pagamento', '/loja/pagamento'],
        ['Aparência', '/loja/aparencia'],
      ],
    ]);
  });

  it('sem permissão nenhuma, sobra o Início na Operação', () => {
    const menu = visibleMenu(() => false);

    expect(menu.map((item) => item.label)).toEqual(['Operação']);
    expect(menu[0]?.items.map((item) => item.label)).toEqual(['Início']);
  });

  it('as telas da unidade pedem units.update, como as abas de antes', () => {
    const readOnly = (permission: Permission) => permission === 'units.read';
    const canEdit = (permission: Permission) =>
      permission === 'units.read' || permission === 'units.update';

    expect(section(readOnly, 'Loja')).toBeUndefined();
    expect(section(canEdit, 'Loja')?.items.map((item) => item.label)).toEqual([
      'Dados',
      'Horários',
      'Entrega',
      'Pagamento',
    ]);
  });

  it('o "onde estou" acha o item pelo prefixo do caminho', () => {
    expect(breadcrumb('/cardapio/produtos/novo')).toEqual({
      section: 'Cardápio',
      label: 'Produtos',
    });
    expect(breadcrumb('/pedidos')).toEqual({ section: null, label: 'Pedidos' });
    expect(breadcrumb('/loja/entrega')).toEqual({ section: 'Loja', label: 'Entrega' });
    expect(breadcrumb('/empresa')).toBeNull();
    expect(breadcrumb('/cardapio')).toBeNull();
  });

  it('"Trocar de empresa" aparece só com mais de um vínculo', () => {
    expect(showTenantSwitch([{}, {}])).toBe(true);
    expect(showTenantSwitch([{}])).toBe(false);
    expect(showTenantSwitch([])).toBe(false);
  });
});
