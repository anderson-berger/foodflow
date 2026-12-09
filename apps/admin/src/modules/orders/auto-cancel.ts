// Texto do botão "Pedido sem resposta" do painel. Os rótulos vêm do AUTO_CANCEL_OPTIONS.
import { AUTO_CANCEL_OPTIONS } from '../units/settings-form';

export function autoCancelLabel(minutes: number | null): string {
  if (minutes === null) return 'Sem resposta: nunca cancela';
  const option = AUTO_CANCEL_OPTIONS.find((item) => item.value === minutes);
  return `Sem resposta: cancela em ${option?.label ?? `${minutes} min`}`;
}
