// StoreUnits: "Nossa loja" com uma unidade, "Nossas unidades" com duas ou mais (spec 014).
import type { App } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import StoreUnits from '../modules/store/components/StoreUnits.vue';
import { all, get, mountUi, text } from './helpers';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
});

const unit = (id: string, name: string, isOpen = true) => ({
  id,
  name,
  isOpen,
  addressLine: 'Rua das Flores, 10',
  phone: '1133334444',
});

describe('StoreUnits', () => {
  it('uma unidade: título "Nossa loja", sem o nome, com status, endereço e telefone', async () => {
    ({ app } = await mountUi(StoreUnits, { units: [unit('1', 'Matriz')] }));

    expect(all('h2').map((h) => text(h))).toEqual(['Nossa loja']);
    const card = get('li');
    expect(text(card)).not.toContain('Matriz');
    expect(text(card)).toContain('Aberta agora');
    expect(text(card)).toContain('Rua das Flores, 10');
    expect(text(card)).toContain('(11) 3333-4444');
  });

  it('uma unidade fechada mostra "Fechada" no cabeçalho', async () => {
    ({ app } = await mountUi(StoreUnits, { units: [unit('1', 'Matriz', false)] }));

    expect(text(get('.unit__header'))).toBe('Fechada');
  });

  it('duas unidades: "Nossas unidades" e o nome de cada uma', async () => {
    ({ app } = await mountUi(StoreUnits, {
      units: [unit('1', 'Aeroporto'), unit('2', 'Centro', false)],
    }));

    expect(all('h2').map((h) => text(h))).toEqual(['Nossas unidades', 'Aeroporto', 'Centro']);
    expect(all('li')).toHaveLength(2);
  });

  it('nenhuma unidade: título e aviso', async () => {
    ({ app } = await mountUi(StoreUnits, { units: [] }));

    expect(all('h2').map((h) => text(h))).toEqual(['Nossas unidades']);
    expect(text()).toContain('Nenhuma unidade disponível');
  });
});
