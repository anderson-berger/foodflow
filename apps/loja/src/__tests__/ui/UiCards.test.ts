// UiProductCard, UiProductCardSkeleton e UiActionBar (loja/componentes-camadas, C1 a C3).
import { h, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UiActionBar from '../../ui/UiActionBar.vue';
import UiProductCard from '../../ui/UiProductCard.vue';
import UiProductCardSkeleton from '../../ui/UiProductCardSkeleton.vue';
import { all, get, mountPage, mountUi, text } from '../helpers';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
});

/** O formatCents usa espaço sem quebra depois do R$. */
const nbsp = (value: string | null) => (value ?? '').replace(/\s/g, ' ');

const card = { name: 'Calabresa', description: 'Molho, mussarela e cebola', priceCents: 3990 };

describe('UiProductCard', () => {
  it('C1: clicado emite select', async () => {
    const onSelect = vi.fn();
    ({ app } = await mountUi(UiProductCard, { ...card, onSelect }));
    get('button').click();
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('C1: indisponível não emite select, fica aria-disabled e mostra o motivo', async () => {
    const onSelect = vi.fn();
    ({ app } = await mountUi(UiProductCard, { ...card, unavailable: 'Esgotado hoje', onSelect }));
    const button = get('button');
    button.click();
    expect(onSelect).not.toHaveBeenCalled();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    const details = document.getElementById(button.getAttribute('aria-describedby') ?? '');
    expect(text(details ?? undefined)).toContain('Esgotado hoje');
  });

  it('C2: um botão com o nome do produto, "+" escondido e sem foto nenhuma imagem', async () => {
    ({ app } = await mountUi(
      UiProductCard,
      { ...card },
      { media: '<span data-testid="reserva">desenho</span>' },
    ));
    const button = get('button');
    // O nome acessível é só o nome; o resto vai para a descrição.
    const label = document.getElementById(button.getAttribute('aria-labelledby') ?? '');
    expect(label?.textContent).toBe('Calabresa');
    const details = document.getElementById(button.getAttribute('aria-describedby') ?? '');
    expect(text(details ?? undefined)).toContain('Molho, mussarela e cebola');
    expect(nbsp(details?.textContent ?? null)).toContain('R$ 39,90');
    const hidden = all('[aria-hidden="true"]', button);
    expect(hidden.some((el) => el.querySelector('i') !== null)).toBe(true);
    expect(all('img')).toHaveLength(0);
    expect(text(button)).toContain('desenho');
  });

  it('K1: com `to`, um link com o href da rota e o nome acessível; sem emitir select', async () => {
    const onSelect = vi.fn();
    ({ app } = await mountPage({
      render: () =>
        h(UiProductCard, { ...card, to: { path: '/montar', query: { sabor: 'f1' } }, onSelect }),
    }));
    const link = get('a');
    expect(link.getAttribute('href')).toBe('/montar?sabor=f1');
    const label = document.getElementById(link.getAttribute('aria-labelledby') ?? '');
    expect(label?.textContent).toBe('Calabresa');
    expect(all('button')).toHaveLength(0);
    link.click();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('K1: com `to` e indisponível, nenhum link; aria-disabled com o motivo', async () => {
    ({ app } = await mountPage({
      render: () =>
        h(UiProductCard, {
          ...card,
          to: { path: '/montar', query: { sabor: 'f1' } },
          unavailable: 'Esgotado hoje',
        }),
    }));
    expect(all('a')).toHaveLength(0);
    const off = get('[aria-disabled="true"]');
    const details = document.getElementById(off.getAttribute('aria-describedby') ?? '');
    expect(text(details ?? undefined)).toContain('Esgotado hoje');
  });

  it('com foto, a imagem é decorativa e carrega sob demanda', async () => {
    ({ app } = await mountUi(UiProductCard, { ...card, photoUrl: '/pizza.jpg' }));
    const img = get('img');
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('loading')).toBe('lazy');
  });

  it('o selo aparece no card', async () => {
    ({ app } = await mountUi(UiProductCard, {
      ...card,
      badge: { kind: 'popular', text: 'Mais pedido' },
    }));
    expect(text()).toContain('Mais pedido');
  });

  it('o esqueleto é escondido do leitor de tela', async () => {
    ({ app } = await mountUi(UiProductCardSkeleton, { layout: 'column' }));
    expect(get('[aria-hidden="true"]').children.length).toBeGreaterThan(0);
  });
});

describe('UiActionBar', () => {
  it('C3: o nome acessível junta rótulo, contagem e preço', async () => {
    ({ app } = await mountUi(UiActionBar, { label: 'Adicionar', count: 2, cents: 7780 }));
    const name = nbsp(get('button').getAttribute('aria-label'));
    expect(name).toContain('Adicionar · 2');
    expect(name).toContain('R$ 77,80');
  });

  it('sem count não mostra o "· n"', async () => {
    ({ app } = await mountUi(UiActionBar, { label: 'Adicionar', cents: 3990 }));
    expect(nbsp(get('button').getAttribute('aria-label'))).toBe('Adicionar, R$ 39,90');
  });

  it('C3: desabilitada mostra o motivo, sem preço, e não emite click', async () => {
    const onClick = vi.fn();
    ({ app } = await mountUi(UiActionBar, {
      label: 'Adicionar',
      cents: 7780,
      disabled: true,
      disabledReason: 'Escolha 1 sabor',
      onClick,
    }));
    const button = get('button');
    button.click();
    expect(onClick).not.toHaveBeenCalled();
    expect(text(button)).toBe('Escolha 1 sabor');
  });

  it('em loading fica ocupada e não emite click', async () => {
    const onClick = vi.fn();
    ({ app } = await mountUi(UiActionBar, {
      label: 'Adicionar',
      cents: 7780,
      loading: true,
      onClick,
    }));
    const button = get('button');
    button.click();
    expect(onClick).not.toHaveBeenCalled();
    expect(button.getAttribute('aria-busy')).toBe('true');
  });

  it('habilitada emite click', async () => {
    const onClick = vi.fn();
    ({ app } = await mountUi(UiActionBar, { label: 'Adicionar', cents: 7780, onClick }));
    get('button').click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
