// Cupons (spec 008, seção 8): estado da página.
import { ApiError } from '@foodflow/api-client';
import { ERRORS } from '@foodflow/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { couponChanges, toCouponForm, toCreateCouponInput } from '../modules/coupons/coupon-form';
import { CONFLICT_MESSAGE, useCoupons } from '../modules/coupons/useCoupons';
import { api } from './api-mock';
import { staffCoupon } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => {
  vi.resetAllMocks();
  api.listCoupons.mockResolvedValue({ coupons: [staffCoupon()] });
});

const apiError = (status: number, code: keyof typeof ERRORS) =>
  new ApiError({ status, code, message: ERRORS[code].message });

async function loaded() {
  const state = useCoupons();
  await state.load();
  return state;
}

describe('useCoupons', () => {
  it('U1: load chama listCoupons e guarda a lista', async () => {
    const state = await loaded();

    expect(api.listCoupons).toHaveBeenCalledTimes(1);
    expect(state.coupons.value).toEqual([staffCoupon()]);
  });

  it('U2: create certo manda o input, recarrega e devolve true', async () => {
    const state = await loaded();
    const values = { ...toCouponForm(), code: 'novo10', value: '10' };
    api.createCoupon.mockResolvedValue(staffCoupon());

    await expect(state.create(values)).resolves.toBe(true);

    expect(api.createCoupon).toHaveBeenCalledWith(toCreateCouponInput(values));
    expect(api.listCoupons).toHaveBeenCalledTimes(2);
  });

  it('U3: coupon_code_taken devolve false, mostra a mensagem e não recarrega', async () => {
    const state = await loaded();
    api.createCoupon.mockRejectedValue(apiError(409, 'coupon_code_taken'));

    await expect(state.create({ ...toCouponForm(), code: 'ABC10', value: '10' })).resolves.toBe(
      false,
    );

    expect(state.error.value).toBe('Já existe um cupom com esse código');
    expect(api.listCoupons).toHaveBeenCalledTimes(1);
  });

  it('U4: update sem mudança não chama a API; com mudança manda o version e recarrega', async () => {
    const state = await loaded();
    const coupon = staffCoupon({ version: 3 });
    const form = toCouponForm(coupon);

    await expect(state.update(coupon, form)).resolves.toBe(true);
    expect(api.updateCoupon).not.toHaveBeenCalled();

    api.updateCoupon.mockResolvedValue(coupon);
    const changed = { ...form, featured: true };
    await expect(state.update(coupon, changed)).resolves.toBe(true);

    expect(api.updateCoupon).toHaveBeenCalledWith(coupon.id, {
      ...couponChanges(coupon, changed),
      version: 3,
    });
    expect(api.listCoupons).toHaveBeenCalledTimes(2);
  });

  it('U5: setActive(false) manda active e o version, e recarrega', async () => {
    const state = await loaded();
    const coupon = staffCoupon({ version: 2 });
    api.updateCoupon.mockResolvedValue(coupon);

    await state.setActive(coupon, false);

    expect(api.updateCoupon).toHaveBeenCalledWith(coupon.id, { active: false, version: 2 });
    expect(api.listCoupons).toHaveBeenCalledTimes(2);
  });

  it('U6: archive manda o version e recarrega', async () => {
    const state = await loaded();
    const coupon = staffCoupon({ version: 4 });
    api.archiveCoupon.mockResolvedValue(coupon);

    await state.archive(coupon);

    expect(api.archiveCoupon).toHaveBeenCalledWith(coupon.id, { version: 4 });
    expect(api.listCoupons).toHaveBeenCalledTimes(2);
  });

  it('U7: version_conflict no update recarrega e avisa', async () => {
    const state = await loaded();
    const coupon = staffCoupon();
    api.updateCoupon.mockRejectedValue(apiError(409, 'version_conflict'));

    await expect(state.update(coupon, { ...toCouponForm(coupon), featured: true })).resolves.toBe(
      false,
    );

    expect(api.listCoupons).toHaveBeenCalledTimes(2);
    expect(state.error.value).toBe(CONFLICT_MESSAGE);
  });
});
