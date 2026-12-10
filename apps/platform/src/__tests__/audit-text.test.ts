import { describe, expect, it } from 'vitest';
import { auditText } from '../tenants/audit-text';

describe('auditText', () => {
  it('cadastro: endereço e dono', () => {
    expect(
      auditText({
        action: 'tenant.create',
        details: { slug: 'forno', name: 'Forno', ownerEmail: 'm@x.test' },
      }),
    ).toEqual({ action: 'Cadastrou o restaurante', summary: 'Endereço: forno; Dono: m@x.test' });
  });

  it('edição: antes e depois de cada campo', () => {
    expect(
      auditText({
        action: 'tenant.update',
        details: {
          before: { name: 'Forno', plan: null, storeModel: 'standard' },
          after: { name: 'Forno Alto', plan: 'Pro', storeModel: 'custom' },
        },
      }),
    ).toEqual({
      action: 'Editou os dados',
      summary: 'Nome: Forno → Forno Alto; Plano: vazio → Pro; Modelo: Standard → Custom',
    });
  });

  it('edição: texto longo é cortado', () => {
    const { summary } = auditText({
      action: 'tenant.update',
      details: { before: { notes: '' }, after: { notes: 'x'.repeat(100) } },
    });

    expect(summary).toBe(`Observações: vazio → ${'x'.repeat(40)}…`);
  });

  it('edição: campo enviado sem mudança não aparece', () => {
    expect(
      auditText({
        action: 'tenant.update',
        details: { before: { name: 'A', plan: 'Pro' }, after: { name: 'B', plan: 'Pro' } },
      }).summary,
    ).toBe('Nome: A → B');
    expect(
      auditText({
        action: 'tenant.update',
        details: { before: { plan: 'Pro' }, after: { plan: 'Pro' } },
      }).summary,
    ).toBeNull();
  });

  it('edição sem campos: sem resumo', () => {
    expect(auditText({ action: 'tenant.update', details: {} }).summary).toBeNull();
  });

  it('suspender e reativar', () => {
    expect(auditText({ action: 'tenant.suspend', details: { from: 'active' } })).toEqual({
      action: 'Suspendeu o restaurante',
      summary: null,
    });
    expect(auditText({ action: 'tenant.reactivate', details: {} }).action).toBe(
      'Reativou o restaurante',
    );
  });

  it('link do dono: primeiro acesso ou redefinição', () => {
    expect(
      auditText({ action: 'invite.create', details: { purpose: 'first_access' } }).action,
    ).toBe('Gerou o link de primeiro acesso do dono');
    expect(
      auditText({ action: 'invite.create', details: { purpose: 'password_reset' } }).action,
    ).toBe('Gerou o link de redefinição de senha do dono');
  });

  it('ação desconhecida aparece como veio', () => {
    expect(auditText({ action: 'tenant.unknown', details: {} })).toEqual({
      action: 'tenant.unknown',
      summary: null,
    });
  });

  it('suporte: entrar e sair', () => {
    expect(auditText({ action: 'support.enter', details: {} })).toEqual({
      action: 'Entrou como suporte',
      summary: null,
    });
    expect(auditText({ action: 'support.leave', details: {} })).toEqual({
      action: 'Saiu do suporte',
      summary: null,
    });
  });
});
