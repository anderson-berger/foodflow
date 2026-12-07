// Estado da página de cupons (spec 008, seção 8).
import { ApiError } from '@foodflow/api-client';
import type { StaffCoupon } from '@foodflow/contracts';
import { ref, shallowRef } from 'vue';
import { api } from '../../boot/api';
import { errorMessage } from '../../errors';
import { couponChanges, toCreateCouponInput, type CouponFormValues } from './coupon-form';

export const CONFLICT_MESSAGE = 'Outra pessoa alterou este cupom. Os dados foram recarregados.';

export type CouponsState = ReturnType<typeof useCoupons>;

export function useCoupons() {
  const coupons = shallowRef<StaffCoupon[]>([]);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);

  async function load() {
    loading.value = true;
    error.value = null;
    try {
      coupons.value = (await api.listCoupons()).coupons;
    } catch (err) {
      coupons.value = [];
      error.value = errorMessage(err);
    } finally {
      loading.value = false;
    }
  }

  /** O único caminho de escrita: grava e recarrega a lista. */
  async function save(call: () => Promise<unknown>): Promise<boolean> {
    if (saving.value) return false;
    saving.value = true;
    error.value = null;
    try {
      await call();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'version_conflict') {
        await load();
        // Se a recarga falhou, o erro dela é o que importa.
        if (!error.value) error.value = CONFLICT_MESSAGE;
      } else if (err instanceof ApiError && err.code === 'coupon_code_taken') {
        // O diálogo fica aberto e mostra a mensagem do código.
        error.value = err.message;
      } else {
        error.value = errorMessage(err);
      }
      return false;
    } finally {
      saving.value = false;
    }
    await load();
    return true;
  }

  const create = (values: CouponFormValues) =>
    save(() => api.createCoupon(toCreateCouponInput(values)));

  async function update(coupon: StaffCoupon, values: CouponFormValues): Promise<boolean> {
    const changes = couponChanges(coupon, values);
    if (!changes) return true;
    return save(() => api.updateCoupon(coupon.id, { ...changes, version: coupon.version }));
  }

  const setActive = async (coupon: StaffCoupon, active: boolean): Promise<void> => {
    await save(() => api.updateCoupon(coupon.id, { active, version: coupon.version }));
  };

  const archive = async (coupon: StaffCoupon): Promise<void> => {
    await save(() => api.archiveCoupon(coupon.id, { version: coupon.version }));
  };

  return { coupons, loading, saving, error, load, create, update, setActive, archive };
}
