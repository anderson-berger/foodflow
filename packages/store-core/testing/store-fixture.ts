// A loja do Forno Alto, no formato do GET .../by-host. Veio do catalog-fixture (cardápio antigo,
// removido na spec 013). Para variar uma regra, o teste faz structuredClone e altera a cópia.
import { DEFAULT_THEME, type PublicStore } from '@foodflow/contracts';

const uuid = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

export const FORNO_ALTO_STORE: PublicStore = {
  storeName: 'Forno Alto',
  appearance: { theme: DEFAULT_THEME, logoUrl: null, coverUrl: null },
  featuredCoupon: null,
  units: [
    {
      id: uuid(91),
      name: 'Matriz',
      phone: null,
      addressLine: null,
      city: null,
      state: null,
      isOpen: true,
      status: {
        open: true,
        paused: false,
        closesAt: null,
        opensAt: null,
        timeZone: 'America/Sao_Paulo',
      },
      week: [],
      delivery: { mode: 'off', feeCents: null, neighborhoods: [], minutes: null },
      pickup: { enabled: false, minutes: null },
      minOrderCents: 0,
      payments: { cash: false, pix: false, credit: false, debit: false, mealVoucher: false },
    },
  ],
};
