// O texto que o operador manda ao dono pelo WhatsApp.
import { BRAND, type InviteLink } from '@foodflow/contracts';

export function whatsappMessage(ownerName: string, invite: Pick<InviteLink, 'url' | 'purpose'>) {
  return invite.purpose === 'first_access'
    ? `Olá, ${ownerName}! Seu acesso ao ${BRAND.name} está pronto. Defina a sua senha por este link (vale 72 horas): ${invite.url}`
    : `Olá, ${ownerName}! Segue o link para redefinir a sua senha no ${BRAND.name} (vale 72 horas): ${invite.url}`;
}

export const PURPOSE_LABEL: Record<InviteLink['purpose'], string> = {
  first_access: 'Primeiro acesso',
  password_reset: 'Redefinição de senha',
};
