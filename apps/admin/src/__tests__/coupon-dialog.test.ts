// @vitest-environment happy-dom
// A chave do CouponDialog: clicar no título liga e desliga; o toggle tem o nome do título (spec 018).
import { Quasar } from 'quasar';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue';
import CouponDialog from '../modules/coupons/components/CouponDialog.vue';
import type { CouponsState } from '../modules/coupons/useCoupons';

vi.mock('../boot/api', () => import('./api-mock'));

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
  app = undefined;
});

async function mountDialog() {
  const state = { saving: ref(false), error: ref(null) } as unknown as CouponsState;
  const open = ref(true);
  const root = document.body.appendChild(document.createElement('div'));
  app = createApp(
    defineComponent({
      setup: () => () => h(CouponDialog, { state, coupon: null, modelValue: open.value }),
    }),
  ).use(Quasar);
  app.mount(root);
  await new Promise((done) => setTimeout(done, 50));
  await nextTick();
}

const toggle = (name: string) =>
  document.body.querySelector<HTMLElement>(`[role="switch"][aria-label="${name}"]`);

describe('CouponDialog: chave em q-item', () => {
  it('o q-toggle tem o nome acessível do título', async () => {
    await mountDialog();

    expect(toggle('Divulgar na loja')).not.toBeNull();
    expect(toggle('Só no primeiro pedido')).not.toBeNull();
  });

  it('clicar no texto "Divulgar na loja" liga a chave', async () => {
    await mountDialog();
    expect(toggle('Divulgar na loja')?.getAttribute('aria-checked')).toBe('false');

    const title = [...document.body.querySelectorAll<HTMLElement>('.q-item__label')].find(
      (el) => el.textContent === 'Divulgar na loja',
    );
    title?.click();
    await nextTick();

    expect(toggle('Divulgar na loja')?.getAttribute('aria-checked')).toBe('true');
  });
});
