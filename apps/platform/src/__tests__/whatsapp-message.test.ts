import { describe, expect, it } from 'vitest';
import { BRAND } from '@foodflow/contracts';
import { whatsappMessage } from '../tenants/whatsapp-message';

describe('whatsappMessage', () => {
  it('primeiro acesso: o texto da spec', () => {
    expect(whatsappMessage('Maria', { url: 'https://x.test/l', purpose: 'first_access' })).toBe(
      `Olá, Maria! Seu acesso ao ${BRAND.name} está pronto. Defina a sua senha por este link (vale 72 horas): https://x.test/l`,
    );
  });

  it('redefinição: diz que é para redefinir', () => {
    expect(whatsappMessage('Maria', { url: 'https://x.test/l', purpose: 'password_reset' })).toBe(
      `Olá, Maria! Segue o link para redefinir a sua senha no ${BRAND.name} (vale 72 horas): https://x.test/l`,
    );
  });
});
