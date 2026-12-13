// O texto do estado da unidade, com a hora do fuso da loja (spec 005, seção 10; decisão 202).
import type { OpeningStatus } from '@foodflow/contracts';
import { WEEKDAYS } from './shifts-form';
import { zonedClock, zonedDaysAhead, zonedParts } from './zoned-time';

export function unitStatusText(status: OpeningStatus, now: Date): string {
  const zone = status.timeZone;
  if (status.open) {
    return status.closesAt === null
      ? 'Aberta'
      : `Aberta até ${zonedClock(new Date(status.closesAt), zone)}`;
  }
  if (status.opensAt === null) return status.paused ? 'Pausada' : 'Fechada · sem horário';

  const opensAt = new Date(status.opensAt);
  const clock = zonedClock(opensAt, zone);
  if (status.paused) return `Pausada até ${clock}`;

  const days = zonedDaysAhead(opensAt, now, zone);
  const when =
    days <= 0
      ? 'hoje'
      : days === 1
        ? 'amanhã'
        : (WEEKDAYS[zonedParts(opensAt, zone).weekday] ?? 'em breve');
  return `Fechada · abre ${when} às ${clock}`;
}

/** O estado em uma palavra, para a pílula do cabeçalho no celular. */
export function unitStatusShort(status: OpeningStatus): 'Aberta' | 'Pausada' | 'Fechada' {
  if (status.open) return 'Aberta';
  return status.paused ? 'Pausada' : 'Fechada';
}

/** Sem nenhum turno: fechada, não pausada e sem próxima abertura. */
export const hasNoShifts = (status: OpeningStatus): boolean =>
  !status.open && !status.paused && status.opensAt === null;
