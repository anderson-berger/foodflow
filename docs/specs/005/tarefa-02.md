# T02 — Pacote `opening-hours`

> Spec [005](../005-funcionamento-loja.md): seção 7.1, D1 a D5 · Depende de: nada · Modelo: Sonnet · **Revisão Opus: sim**
> Pode correr em paralelo com a T01 e a T03.

## Objetivo

A conta de "aberta agora, até quando, quando abre" como **função pura**, usada pela API (T04 e T05) e, se precisar, pela loja. O molde é o `product-pricing` da 004 (decisão 87).

## Arquivos

```
packages/opening-hours/package.json        novo: @foodflow/opening-hours, sem dependências
packages/opening-hours/tsconfig.json       novo (cópia do product-pricing, sem a referência ao contracts)
packages/opening-hours/src/index.ts        novo: reexporta tudo de opening-hours.ts
packages/opening-hours/src/opening-hours.ts   novo: o código abaixo
packages/opening-hours/test/opening-hours.test.ts   novo
tsconfig.json                              + referência
vitest.config.ts                           + projeto opening-hours
.dependency-cruiser.cjs                    + regra opening-hours-no-deps: nada de fora do próprio pacote
tools/depcruise/rules.test.ts e fixtures   + os casos da regra nova, no molde da product-pricing-only-contracts
package-lock.json                          pelo npm install
```

O pacote **não** depende do `contracts`: recebe e devolve tipos próprios. A T04 converte.

## Código

**Copie como está.** A condutora rodou os 22 casos abaixo contra ele, e todos passaram. Se o `lint` pedir ajuste de forma, ajuste sem mudar o comportamento e registre.

```ts
// Horário de funcionamento (spec 005, D1 a D5). Função pura: o instante e o fuso vêm de fora.

export interface Shift {
  weekday: number; // 0 = domingo
  opensAt: number; // minutos do dia, 0–1439
  closesAt: number; // menor que opensAt = vira o dia; igual = 24 horas
}

export interface OpeningState {
  open: boolean;
  /** Aberta: quando fecha (fim do turno). */
  closesAt: Date | null;
  /** Fechada: quando abre de novo; null se não há turno. */
  opensAt: Date | null;
  paused: boolean;
}

export const MAX_SHIFTS_PER_DAY = 3;
const DAY = 1440;
const WEEK = 7 * DAY;
const MINUTE_MS = 60_000;

/** O turno como intervalo [start, end) em minutos da semana local. Abre = fecha: 24 horas. */
function interval({ weekday, opensAt, closesAt }: Shift): [number, number] {
  const start = weekday * DAY + opensAt;
  const length =
    closesAt > opensAt ? closesAt - opensAt : closesAt + DAY - opensAt;
  return [start, start + length];
}

/** Cada turno, e a cópia uma semana antes: o de sábado que vira o dia cobre o domingo. */
function intervals(shifts: readonly Shift[]): [number, number][] {
  return shifts.flatMap((shift) => {
    const [start, end] = interval(shift);
    return [
      [start - WEEK, end - WEEK],
      [start, end],
      [start + WEEK, end + WEEK],
    ];
  });
}

const WEEKDAYS: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/** O minuto da semana local de `at`, e o instante truncado no minuto. */
function localMinute(
  at: Date,
  timeZone: string,
): { minute: number; base: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  const minute =
    WEEKDAYS[parts.weekday!]! * DAY +
    Number(parts.hour) * 60 +
    Number(parts.minute);
  return { minute, base: Math.floor(at.getTime() / MINUTE_MS) * MINUTE_MS };
}

const at = (base: number, deltaMinutes: number) =>
  new Date(base + deltaMinutes * MINUTE_MS);

/** O fim do turno que contém now, ou null fora de turno (D4). O fim é exclusivo (D3). */
export function currentShiftEnd(
  shifts: readonly Shift[],
  timeZone: string,
  now: Date,
): Date | null {
  const { minute, base } = localMinute(now, timeZone);
  const containing = intervals(shifts).filter(
    ([start, end]) => start <= minute && minute < end,
  );
  if (containing.length === 0) return null;
  return at(base, Math.max(...containing.map(([, end]) => end)) - minute);
}

/** O início do próximo turno estritamente depois de `from` (D5). */
function nextOpening(
  shifts: readonly Shift[],
  timeZone: string,
  from: Date,
): Date | null {
  const { minute, base } = localMinute(from, timeZone);
  const starts = intervals(shifts)
    .map(([start]) => start)
    .filter((start) => start > minute);
  return starts.length === 0 ? null : at(base, Math.min(...starts) - minute);
}

export function openingState(
  shifts: readonly Shift[],
  timeZone: string,
  now: Date,
  pausedUntil: Date | null,
): OpeningState {
  const shiftEnd = currentShiftEnd(shifts, timeZone, now);
  if (shiftEnd === null) {
    return {
      open: false,
      closesAt: null,
      opensAt: nextOpening(shifts, timeZone, now),
      paused: false,
    };
  }
  if (pausedUntil !== null && pausedUntil > now) {
    // A pausa acaba antes do turno: reabre nela. Senão, no próximo turno.
    const opensAt =
      pausedUntil < shiftEnd
        ? pausedUntil
        : nextOpening(shifts, timeZone, shiftEnd);
    return { open: false, closesAt: null, opensAt, paused: true };
  }
  return { open: true, closesAt: shiftEnd, opensAt: null, paused: false };
}

/** D1: a primeira violação, ou null. */
export function shiftsError(
  shifts: readonly Shift[],
): "invalid" | "too_many" | "overlap" | null {
  const valid = (n: number, max: number) =>
    Number.isInteger(n) && n >= 0 && n <= max;
  if (
    shifts.some(
      (s) =>
        !valid(s.weekday, 6) ||
        !valid(s.opensAt, DAY - 1) ||
        !valid(s.closesAt, DAY - 1),
    )
  ) {
    return "invalid";
  }
  for (let day = 0; day < 7; day++) {
    if (shifts.filter((s) => s.weekday === day).length > MAX_SHIFTS_PER_DAY)
      return "too_many";
  }
  const own = shifts.map(interval);
  const all = intervals(shifts);
  for (const [i, [start, end]] of own.entries()) {
    // Compara com todas as cópias dos outros turnos; a própria cópia de uma semana não encosta.
    const others = all.filter((_, index) => Math.floor(index / 3) !== i);
    if (others.some(([s, e]) => start < e && s < end)) return "overlap";
  }
  return null;
}
```

## Critérios de aceite

Os critérios H1 a H12 estão na [seção 13.1 da spec](../005-funcionamento-loja.md). Escreva um `it` por caso, com o ID no nome. Os instantes são fixos, em ISO; 04/12/2026 é uma sexta, e São Paulo é UTC−3.

| # | Turnos | Instante | Esperado |
|---|---|---|---|
| H1 | sex 18:00–23:30 | `2026-12-04T20:00-03:00` | aberta, `closesAt` `2026-12-05T02:30:00.000Z` |
| H2 | idem | `2026-12-04T23:30-03:00` | fechada |
| H3 | sex 18:00–02:00 | `2026-12-05T01:00-03:00` | aberta, `closesAt` `2026-12-05T05:00:00.000Z` |
| H4 | ter 18:00–23:00 | `2026-12-07T10:00-03:00` (seg) | fechada, `opensAt` `2026-12-08T21:00:00.000Z` |
| H5 | nenhum | qualquer | fechada, `opensAt` `null` |
| H6 | sex 18:00–23:30, pausa até 21:10 | `2026-12-04T20:00-03:00` | fechada, `paused`, `opensAt` `2026-12-05T00:10:00.000Z` |
| H6b | idem, pausa até 23:30 (o fim do turno) | idem | fechada, `paused`, `opensAt` = sexta seguinte 18:00 (`2026-12-11T21:00:00.000Z`) |
| H7 | idem, pausa no passado | idem | aberta |
| H8 | sex 18–22 e sex 21–23 · sex 18:00–02:00 e sáb 01:00–03:00 · 4 turnos na sexta · sáb 20:00–02:00 e dom 01:00–04:00 | — | `overlap` · `overlap` · `too_many` · `overlap` |
| H8e | sex 11–14 e sex 18–23 | — | `null` |
| H9 | `currentShiftEnd` com sex 18:00–23:30 às 10:00 | — | `null` |
| H10 | sex 18:00–23:30 em `America/Manaus` | `2026-12-04T23:30:00Z` (19:30 lá) | aberta, `closesAt` `2026-12-05T03:30:00.000Z` |
| H11 | sex 11–14 e 18–23 | `2026-12-04T15:00-03:00` | fechada, `opensAt` `2026-12-04T21:00:00.000Z` |
| H12 | 24 h (abre = fecha = 0) todos os dias | `2026-12-04T23:59:30-03:00` | aberta. `shiftsError` dos 7 é `null` |
| H13 | sáb 20:00–02:00 | `2026-12-06T01:00-03:00` (domingo) | aberta, `closesAt` `2026-12-06T05:00:00.000Z` |
| H14 | `shiftsError` com `weekday` 7 · minuto 1440 · não inteiro | — | `invalid` |

**Mais:**

- `npm run depcruise` passa, e o `rules.test.ts` cobre a regra nova.
- Nenhum app importa o pacote nesta tarefa.
- Todos os testes atuais passam sem mudança.

## Fora do escopo

Contratos, banco e API: T01 e T04.

## Ao terminar

Relatório da etapa 5: H1 a H14, um a um, e qualquer desvio, com o motivo. Commit local, sem push.
