// Detalhe do pedido: botões, pagamento, aviso de devolução e chamadas (spec 006, 6.2 e 11.1).
import { ROLE_PERMISSIONS, type Permission, type StaffOrder } from '@foodflow/contracts';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { availableActions, paymentAction, refundNotice } from '../modules/orders/order-actions';
import { CONFLICT_MESSAGE, GONE_MESSAGE, useOrderActions } from '../modules/orders/useOrderActions';
import { useOrderBoard } from '../modules/orders/useOrderBoard';
import { api } from './api-mock';
import { apiError, staffOrder } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

const manage = (p: Permission) => ROLE_PERMISSIONS.owner.includes(p);
const kitchen = (p: Permission) => p === 'orders.advance';
const labels = (order: StaffOrder, can = manage) =>
  availableActions(order, can).map((a) => a.label);

describe('availableActions', () => {
  it('A4: cada status aberto com orders.manage; nenhum leva pending a cancelado', () => {
    expect(labels(staffOrder({ status: 'pending' }))).toEqual(['Aceitar', 'Recusar']);
    expect(labels(staffOrder({ status: 'accepted' }))).toEqual([
      'Iniciar preparo',
      'Cancelar pedido',
    ]);
    expect(labels(staffOrder({ status: 'preparing', fulfillment: 'delivery' }))).toEqual([
      'Saiu para entrega',
      'Cancelar pedido',
    ]);
    expect(labels(staffOrder({ status: 'preparing', fulfillment: 'pickup' }))).toEqual([
      'Pronto para retirada',
      'Cancelar pedido',
    ]);
    expect(labels(staffOrder({ status: 'ready' }))).toEqual(['Concluir', 'Cancelar pedido']);
    const needs = availableActions(staffOrder({ status: 'pending' }), manage).map(
      (a) => a.needsReason,
    );
    expect(needs).toEqual([false, true]);
  });

  it('A5: só com orders.advance (cozinha)', () => {
    expect(labels(staffOrder({ status: 'pending' }), kitchen)).toEqual([]);
    expect(labels(staffOrder({ status: 'accepted' }), kitchen)).toEqual(['Iniciar preparo']);
    expect(labels(staffOrder({ status: 'ready' }), kitchen)).toEqual([]);
  });

  it('A6: encerrado não tem botão', () => {
    for (const status of ['completed', 'rejected', 'cancelled'] as const) {
      expect(availableActions(staffOrder({ status }), manage)).toEqual([]);
    }
  });
});

describe('paymentAction', () => {
  it('A7: marcar e desmarcar valem em qualquer status; sem orders.manage é null', () => {
    const label = (o: StaffOrder, can = manage) => paymentAction(o, can)?.label ?? null;
    expect(label(staffOrder({ paymentStatus: 'pending' }))).toBe('Marcar como pago');
    expect(label(staffOrder({ paymentStatus: 'paid' }))).toBe('Desmarcar pago');
    expect(label(staffOrder({ status: 'completed', paymentStatus: 'pending' }))).toBe(
      'Marcar como pago',
    );
    expect(label(staffOrder({ status: 'completed', paymentStatus: 'paid' }))).toBe(
      'Desmarcar pago',
    );
    expect(label(staffOrder(), kitchen)).toBeNull();
    expect(paymentAction(staffOrder({ paymentStatus: 'pending' }), manage)?.paid).toBe(true);
  });
});

describe('refundNotice', () => {
  it('A8: só Pix pago em pedido cancelado ou recusado', () => {
    const pix = { paymentMethod: 'pix', paymentStatus: 'paid' } as const;
    expect(refundNotice(staffOrder({ ...pix, status: 'cancelled' }))).toBe(
      'Pix pago · devolver ao cliente',
    );
    expect(refundNotice(staffOrder({ ...pix, status: 'completed' }))).toBeNull();
    expect(
      refundNotice(
        staffOrder({ status: 'cancelled', paymentMethod: 'cash', paymentStatus: 'paid' }),
      ),
    ).toBeNull();
  });
});

describe('useOrderActions', () => {
  const upsert = vi.fn();
  const order = staffOrder({ version: 3 });
  const newer = { ...order, version: 5, status: 'accepted' as const };

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('A9: chama com a versão do pedido, faz upsert da resposta e devolve true', async () => {
    const done = { ...order, version: 4, status: 'accepted' as const };
    api.setOrderStatus.mockResolvedValue(done);
    const actions = useOrderActions(upsert);
    expect(await actions.setStatus(order, 'accepted')).toBe(true);
    expect(api.setOrderStatus).toHaveBeenCalledWith(order.id, {
      version: 3,
      to: 'accepted',
      reason: undefined,
    });
    expect(upsert).toHaveBeenCalledWith(done);
    expect(actions.busy.value).toBe(false);
  });

  it.each([
    [409, 'version_conflict'],
    [422, 'order_transition_invalid'],
  ] as const)('A10: %i recarrega o pedido e avisa', async (status, code) => {
    api.setOrderStatus.mockRejectedValue(apiError(status, code));
    api.getStaffOrder.mockResolvedValue(newer);
    const actions = useOrderActions(upsert);
    expect(await actions.setStatus(order, 'accepted')).toBe(false);
    expect(api.getStaffOrder).toHaveBeenCalledWith(order.id);
    expect(upsert).toHaveBeenCalledWith(newer);
    expect(actions.notice.value).toBe(CONFLICT_MESSAGE);
    expect(actions.error.value).toBeNull();
  });

  it('A11: 409 com a recarga falhando mostra o erro da recarga, sem aviso', async () => {
    api.setOrderStatus.mockRejectedValue(apiError(409, 'version_conflict'));
    api.getStaffOrder.mockRejectedValue(apiError(500, 'internal_error'));
    const actions = useOrderActions(upsert);
    expect(await actions.setStatus(order, 'accepted')).toBe(false);
    expect(actions.error.value).toBeTruthy();
    expect(actions.notice.value).toBeNull();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('A12: a segunda chamada antes da resposta não chama a API', async () => {
    let resolve!: (value: StaffOrder) => void;
    api.setOrderStatus.mockReturnValue(new Promise<StaffOrder>((r) => (resolve = r)));
    const actions = useOrderActions(upsert);
    const first = actions.setStatus(order, 'accepted');
    expect(await actions.setStatus(order, 'accepted')).toBe(false);
    resolve(newer);
    expect(await first).toBe(true);
    expect(api.setOrderStatus).toHaveBeenCalledTimes(1);
  });

  it('A13: setPayment manda { version, paid } e o 404 vira "não está mais disponível"', async () => {
    api.setOrderPayment.mockRejectedValue(apiError(404, 'not_found'));
    const actions = useOrderActions(upsert);
    expect(await actions.setPayment(order, true)).toBe(false);
    expect(api.setOrderPayment).toHaveBeenCalledWith(order.id, { version: 3, paid: true });
    expect(actions.error.value).toBe(GONE_MESSAGE);
  });

  it('A14: upsert com versão menor não desfaz o que o painel já tem', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    setActivePinia(createPinia());
    const board = useOrderBoard();
    board.upsert(newer);
    board.upsert(order);
    expect(board.orders.value).toEqual([newer]);
    vi.unstubAllGlobals();
  });
});
