// @vitest-environment happy-dom
// Montagem do kit: FfOptionCards (teclado e ARIA) e FfSaveBar (sempre visível) (spec 009b).
import { Quasar } from 'quasar';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, defineComponent, h, nextTick, ref, type App, type Component } from 'vue';
import FfButton from '../components/ui/FfButton.vue';
import FfCard from '../components/ui/FfCard.vue';
import ImageSlot from '../images/ImageSlot.vue';
import FfOptionCards from '../components/ui/FfOptionCards.vue';
import FfSaveBar from '../components/ui/FfSaveBar.vue';
import FfTable from '../components/ui/FfTable.vue';
import FfTabs from '../components/ui/FfTabs.vue';

// O ImageSlot importa o envio, que importa o boot da API (#q-app).
vi.mock('../images/upload', () => ({ uploadImage: vi.fn() }));

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
  app = undefined;
});

async function mountUi(component: Component): Promise<HTMLElement> {
  const root = document.body.appendChild(document.createElement('div'));
  app = createApp(component).use(Quasar);
  app.mount(root);
  await nextTick();
  return root;
}

const options = [
  { value: 'fixed', title: 'Taxa fixa' },
  { value: 'neighborhoods', title: 'Por bairro' },
  { value: 'off', title: 'Não entrego' },
];

const checked = (root: HTMLElement) =>
  [...root.querySelectorAll('[role="radio"]')].map((radio) => radio.getAttribute('aria-checked'));

const key = (el: Element, name: string) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));

describe('FfOptionCards', () => {
  const Host = defineComponent({
    setup() {
      const value = ref('fixed');
      return () =>
        h(FfOptionCards, {
          modelValue: value.value,
          options,
          label: 'Como você entrega',
          'onUpdate:modelValue': (next: string) => (value.value = next),
        });
    },
  });

  it('é um radiogroup e a opção escolhida tem aria-checked', async () => {
    const root = await mountUi(Host);

    expect(root.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe(
      'Como você entrega',
    );
    expect(checked(root)).toEqual(['true', 'false', 'false']);
  });

  it('a seta do teclado muda a escolha e dá a volta nas pontas', async () => {
    const root = await mountUi(Host);
    const radios = () => [...root.querySelectorAll('[role="radio"]')];

    key(radios()[0]!, 'ArrowRight');
    await nextTick();
    expect(checked(root)).toEqual(['false', 'true', 'false']);

    key(radios()[1]!, 'ArrowLeft');
    await nextTick();
    key(radios()[0]!, 'ArrowLeft');
    await nextTick();
    expect(checked(root)).toEqual(['false', 'false', 'true']);
  });

  it('o clique escolhe', async () => {
    const root = await mountUi(Host);

    (root.querySelectorAll('[role="radio"]')[1] as HTMLElement).click();
    await nextTick();

    expect(checked(root)).toEqual(['false', 'true', 'false']);
  });
});

describe('FfSaveBar', () => {
  const host = (props: { dirty: boolean; saving?: boolean }, calls: string[] = []) =>
    defineComponent({
      render: () =>
        h(FfSaveBar, {
          ...props,
          onSave: () => calls.push('save'),
          onDiscard: () => calls.push('discard'),
        }),
    });

  const buttons = (root: HTMLElement) => [...root.querySelectorAll('button')];
  const text = (root: HTMLElement) => root.querySelector('.ff-savebar__text')?.textContent?.trim();

  it('sem mudança fica visível, com "Tudo salvo" e os botões desabilitados', async () => {
    const root = await mountUi(host({ dirty: false }));

    expect(root.querySelector('.ff-savebar')).not.toBeNull();
    expect(text(root)).toBe('Tudo salvo');
    expect(buttons(root).map((b) => b.disabled)).toEqual([true, true]);
  });

  it('com mudança habilita os botões e troca o texto', async () => {
    const root = await mountUi(host({ dirty: true }));

    expect(text(root)).toBe('Alterações não salvas');
    expect(buttons(root).map((b) => b.disabled)).toEqual([false, false]);
  });

  it('com text vazio não mostra texto em nenhum estado', async () => {
    const clean = await mountUi(
      defineComponent({ render: () => h(FfSaveBar, { dirty: false, text: '' }) }),
    );
    expect(text(clean)).toBeUndefined();
    app?.unmount();
    const dirty = await mountUi(
      defineComponent({ render: () => h(FfSaveBar, { dirty: true, text: '' }) }),
    );
    expect(text(dirty)).toBeUndefined();
  });

  it('enquanto salva, Salvar carrega e Descartar fica desabilitado', async () => {
    const root = await mountUi(host({ dirty: false, saving: true }));

    expect(root.querySelector('.ff-savebar')).not.toBeNull();
    expect(buttons(root)[0]!.disabled).toBe(true);
  });

  it('com mudança emite save e discard', async () => {
    const calls: string[] = [];
    const root = await mountUi(host({ dirty: true }, calls));
    const button = (text: string) =>
      [...root.querySelectorAll('button')].find((el) => el.textContent?.trim() === text)!;

    button('Salvar alterações').click();
    button('Descartar').click();

    expect(calls).toEqual(['save', 'discard']);
  });
});

describe('FfTabs', () => {
  const makeHost = (variant?: 'underline' | 'segmented' | 'pill') =>
    defineComponent({
      setup() {
        const value = ref('a');
        return () =>
          h(FfTabs, {
            ...(variant ? { variant } : {}),
            modelValue: value.value,
            label: 'Seções',
            tabs: [
              { value: 'a', label: 'Primeira', count: 3 },
              { value: 'b', label: 'Segunda' },
            ],
            'onUpdate:modelValue': (next?: string) => (value.value = next ?? 'a'),
          });
      },
    });
  const Host = makeHost();
  const selected = (root: HTMLElement) =>
    [...root.querySelectorAll('[role="tab"]')].map((tab) => tab.getAttribute('aria-selected'));

  it('é um tablist e a aba ativa tem aria-selected', async () => {
    const root = await mountUi(Host);

    expect(root.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('Seções');
    expect(selected(root)).toEqual(['true', 'false']);
  });

  it('a seta para a direita muda a aba', async () => {
    const root = await mountUi(Host);

    key(root.querySelectorAll('[role="tab"]')[0]!, 'ArrowRight');
    await nextTick();

    expect(selected(root)).toEqual(['false', 'true']);
  });

  it('sem variant, o grupo é pill', async () => {
    const root = await mountUi(Host);

    expect(root.querySelector('.ff-tabs')?.classList.contains('ff-tabs--pill')).toBe(true);
  });

  it.each(['segmented', 'underline'] as const)(
    'variant %s põe a classe no grupo e a seta muda a aba',
    async (variant) => {
      const root = await mountUi(makeHost(variant));

      expect(root.querySelector('.ff-tabs')?.classList.contains(`ff-tabs--${variant}`)).toBe(true);
      key(root.querySelectorAll('[role="tab"]')[0]!, 'ArrowRight');
      await nextTick();

      expect(selected(root)).toEqual(['false', 'true']);
    },
  );
});

describe('FfTable', () => {
  const Host = defineComponent({
    setup: () => () =>
      h(
        FfTable,
        {
          columns: [
            { key: 'name', label: 'Nome' },
            { key: 'slices', label: 'Fatias', num: true },
            { key: 'actions', label: 'Ações', srOnly: true },
          ],
          label: 'Tamanhos',
        },
        () => [
          h('tr', [
            h('td', { 'data-label': 'Nome' }, 'Grande'),
            h('td', { 'data-label': 'Fatias', class: 'ff-table__num' }, '8'),
            h('td', { class: 'ff-table__actions' }, ''),
          ]),
        ],
      ),
  });

  it('monta a tabela com o cabeçalho das colunas', async () => {
    const root = await mountUi(Host);

    expect(root.querySelector('table')?.getAttribute('aria-label')).toBe('Tamanhos');
    expect([...root.querySelectorAll('th')].map((th) => th.textContent?.trim())).toEqual([
      'Nome',
      'Fatias',
      'Ações',
    ]);
  });

  it('a coluna de número e a de ações levam suas classes', async () => {
    const root = await mountUi(Host);
    const heads = root.querySelectorAll('th');

    expect(heads[1]?.classList.contains('ff-table__num')).toBe(true);
    expect(heads[2]?.classList.contains('ff-table__sr')).toBe(true);
    expect(root.querySelector('td.ff-table__num')?.textContent).toBe('8');
  });

  it('as células mantêm o data-label', async () => {
    const root = await mountUi(Host);

    expect(
      [...root.querySelectorAll('td[data-label]')].map((td) => td.getAttribute('data-label')),
    ).toEqual(['Nome', 'Fatias']);
  });
});

describe('FfButton collapse', () => {
  const Host = defineComponent({
    setup: () => () => h(FfButton, { icon: 'add', label: 'Novo tamanho', collapse: true }),
  });

  /** O Screen do Quasar só lê a largura nova no evento resize. */
  async function resize(width: number) {
    const dom = (window as unknown as { happyDOM?: { setInnerWidth(width: number): void } })
      .happyDOM;
    dom?.setInnerWidth(width);
    window.dispatchEvent(new Event('resize'));
    await new Promise((done) => setTimeout(done, 50));
    await nextTick();
  }

  afterEach(() => resize(1024));

  it('no desktop, mostra o rótulo', async () => {
    const root = await mountUi(Host);
    await resize(1024);

    expect(root.querySelector('button')?.textContent).toContain('Novo tamanho');
    expect(root.querySelector('.ff-btn--collapsed')).toBeNull();
  });

  it('no celular, só o ícone, com o rótulo no aria-label', async () => {
    const root = await mountUi(Host);
    await resize(390);
    const button = root.querySelector('button');

    expect(button?.textContent).not.toContain('Novo tamanho');
    expect(button?.getAttribute('aria-label')).toBe('Novo tamanho');
    expect(button?.classList.contains('ff-btn--collapsed')).toBe(true);
  });
});

describe('FfCard aside', () => {
  const card = (aside: boolean) =>
    defineComponent({
      setup: () => () =>
        h(
          FfCard,
          { title: 'Logo', description: 'Aparece no topo.', aside },
          { default: () => h('p', { class: 'conteudo' }, 'corpo') },
        ),
    });

  it('com aside, o título e a frase ficam fora do .ff-card, na mesma section', async () => {
    const root = await mountUi(card(true));
    const section = root.querySelector('section');
    const inner = root.querySelector('.ff-card');

    expect(section?.querySelector('h2')?.textContent).toBe('Logo');
    expect(inner?.querySelector('h2')).toBeNull();
    expect(inner?.textContent).not.toContain('Aparece no topo.');
    expect(section?.contains(inner)).toBe(true);
    expect(inner?.querySelector('.conteudo')).not.toBeNull();
  });

  it('sem aside, o título fica dentro do .ff-card', async () => {
    const root = await mountUi(card(false));

    expect(root.querySelector('.ff-card')?.querySelector('h2')?.textContent).toBe('Logo');
  });
});

describe('FfButton iconRight', () => {
  it('põe o ícone depois do rótulo', async () => {
    const root = await mountUi(
      defineComponent({
        setup: () => () =>
          h(FfButton, { variant: 'text', label: 'Revisar', iconRight: 'chevron_right' }),
      }),
    );
    const content = root.querySelector('.q-btn__content');
    const kids = [...(content?.children ?? [])];
    const label = kids.findIndex((el) => el.textContent?.includes('Revisar'));
    const icon = kids.findIndex((el) => el.classList.contains('q-icon'));

    expect(label).toBeGreaterThanOrEqual(0);
    expect(icon).toBeGreaterThan(label);
  });
});

describe('ImageSlot bare', () => {
  const slot = (bare: boolean) =>
    defineComponent({
      setup: () => () =>
        h(ImageSlot, {
          kind: 'logo',
          label: 'Logo',
          emptyLabel: 'Sem logo',
          url: null,
          canManage: true,
          busy: false,
          bare,
          confirm: () => Promise.resolve(true),
          remove: () => Promise.resolve(true),
        }),
    });

  it('com bare, não tem h2', async () => {
    const root = await mountUi(slot(true));

    expect(root.querySelector('h2')).toBeNull();
  });

  it('sem bare, tem o h2', async () => {
    const root = await mountUi(slot(false));

    expect(root.querySelector('h2')?.textContent).toBe('Logo');
  });
});
