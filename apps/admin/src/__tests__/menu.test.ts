// Menu do admin: grupos, ordem e itens escondidos sem permissão.
import { ROLE_PERMISSIONS, type Permission, type Role } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { showTenantSwitch, visibleMenu } from '../layouts/menu';

const canAs = (role: Role) => (permission: Permission) =>
  ROLE_PERMISSIONS[role].includes(permission);

const labels = (role: Role) => visibleMenu(canAs(role)).map((group) => group.label);

describe('menu', () => {
  it('o dono vê os cinco grupos, na ordem', () => {
    expect(labels('owner')).toEqual(['Início', 'Pedidos', 'Cardápio', 'Promoções', 'Loja']);
  });

  it('Cardápio é um grupo com Produtos, Disponibilidade hoje e Configuração', () => {
    const cardapio = visibleMenu(canAs('owner')).find((group) => group.label === 'Cardápio');

    expect(cardapio?.prefix).toBe('/cardapio');
    expect(cardapio?.children?.[0]?.icon).toBe('restaurant_menu');
    expect(cardapio?.children?.map((child) => [child.label, child.to])).toEqual([
      ['Produtos', '/cardapio/produtos'],
      ['Disponibilidade hoje', '/cardapio/disponibilidade'],
      ['Configuração', '/cardapio/configuracao'],
    ]);
  });

  it('Loja é um grupo com os subitens e abre nas rotas /loja', () => {
    const loja = visibleMenu(canAs('owner')).find((group) => group.label === 'Loja');

    expect(loja?.prefix).toBe('/loja');
    expect(loja?.children?.map((child) => child.to)).toEqual([
      '/loja/dados',
      '/loja/horarios',
      '/loja/entrega',
      '/loja/pagamento',
      '/loja/aparencia',
    ]);
  });

  it('o Início aparece para todo mundo', () => {
    expect(labels('attendant')).toContain('Início');
  });

  it('nenhum item aparece sem a permissão dele', () => {
    const nothing = () => false;

    expect(visibleMenu(nothing).map((group) => group.label)).toEqual(['Início']);
  });

  it('as telas da unidade pedem units.update, como as abas de antes', () => {
    const readOnly = (permission: Permission) => permission === 'units.read';
    const canEdit = (permission: Permission) =>
      permission === 'units.read' || permission === 'units.update';
    const children = (can: (permission: Permission) => boolean) =>
      visibleMenu(can)
        .find((group) => group.label === 'Loja')
        ?.children?.map((child) => child.label);

    expect(children(readOnly)).toBeUndefined();
    expect(children(canEdit)).toEqual(['Dados', 'Horários', 'Entrega', 'Pagamento']);
  });

  it('"Trocar de empresa" aparece só com mais de um vínculo', () => {
    expect(showTenantSwitch([{}, {}])).toBe(true);
    expect(showTenantSwitch([{}])).toBe(false);
    expect(showTenantSwitch([])).toBe(false);
  });
});
