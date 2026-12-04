// T6: textos e linha do tempo do pedido.
import { describe, expect, it } from 'vitest';
import { isOrderOpen, statusLabel, timeline } from '../src/index.js';

const states = (steps: ReturnType<typeof timeline>) =>
  steps.map((step) => `${step.status}:${step.state}`);

describe('T6. timeline', () => {
  it('entrega em preparo', () => {
    expect(
      states(timeline({ status: 'preparing', fulfillment: 'delivery', acceptedAt: 'x' })),
    ).toEqual([
      'pending:done',
      'accepted:done',
      'preparing:current',
      'out_for_delivery:next',
      'completed:next',
    ]);
  });

  it('retirada pronta troca "saiu para entrega" por "pronto"', () => {
    const steps = timeline({ status: 'ready', fulfillment: 'pickup', acceptedAt: 'x' });
    expect(states(steps)).toEqual([
      'pending:done',
      'accepted:done',
      'preparing:done',
      'ready:current',
      'completed:next',
    ]);
    expect(steps.at(-1)!.label).toBe('Retirado');
  });

  it('cancelado depois de aceito', () => {
    expect(
      states(timeline({ status: 'cancelled', fulfillment: 'delivery', acceptedAt: 'x' })),
    ).toEqual(['pending:done', 'accepted:done', 'cancelled:current']);
  });

  it('recusado', () => {
    expect(
      states(timeline({ status: 'rejected', fulfillment: 'delivery', acceptedAt: null })),
    ).toEqual(['pending:done', 'rejected:current']);
  });

  it('os textos e o aberto', () => {
    expect(statusLabel('pending', 'delivery')).toBe('Aguardando o restaurante');
    expect(statusLabel('completed', 'delivery')).toBe('Entregue');
    expect(statusLabel('completed', 'pickup')).toBe('Retirado');
    expect(isOrderOpen('preparing')).toBe(true);
    expect(isOrderOpen('completed')).toBe(false);
    expect(isOrderOpen('rejected')).toBe(false);
  });
});
