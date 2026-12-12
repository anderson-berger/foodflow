// O texto do estado da unidade, com a hora local do navegador (spec 005, seção 10).
import type { OpeningStatus } from '@foodflow/contracts';
import { WEEKDAYS } from './shifts-form';

const clock = (date: Date): string =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

const startOfDay = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Dias de calendário entre `now` e `date`, no relógio local (a virada do horário de verão não conta). */
const daysFrom = (now: Date, date: Date): number =>
  Math.round((startOfDay(date) - startOfDay(now)) / 86_400_000);

export function unitStatusText(status: OpeningStatus, now: Date): string {
  if (status.open) {
    return status.closesAt === null ? 'Aberta' : `Aberta até ${clock(new Date(status.closesAt))}`;
  }
  if (status.opensAt === null) return status.paused ? 'Pausada' : 'Fechada · sem horário';

  const opensAt = new Date(status.opensAt);
  if (status.paused) return `Pausada até ${clock(opensAt)}`;

  const days = daysFrom(now, opensAt);
  const when =
    days <= 0 ? 'hoje' : days === 1 ? 'amanhã' : (WEEKDAYS[opensAt.getDay()] ?? 'em breve');
  return `Fechada · abre ${when} às ${clock(opensAt)}`;
}

/** O estado em uma palavra, para a pílula do cabeçalho no celular. */
export function unitStatusShort(status: OpeningStatus): 'Aberta' | 'Pausada' | 'Fechada' {
  if (status.open) return 'Aberta';
  return status.paused ? 'Pausada' : 'Fechada';
}
