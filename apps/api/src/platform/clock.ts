/** Relógio injetado (spec 000, 6.3). Só app.ts, worker.ts e local.ts usam o systemClock. */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };
