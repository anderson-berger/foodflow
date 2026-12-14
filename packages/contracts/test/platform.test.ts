import { describe, expect, it } from 'vitest';
import {
  CreateTenantInput,
  ERRORS,
  RESERVED_SLUGS,
  SLUG_RESERVED_ISSUE,
  TenantSlug,
  UpdateTenantInput,
} from '../src/index.js';

describe('TenantSlug', () => {
  it.each(RESERVED_SLUGS)('recusa o nome reservado %s', (slug) => {
    const result = TenantSlug.safeParse(slug);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(SLUG_RESERVED_ISSUE);
  });

  it.each(['abc', 'forno-alto', 'a1b', 'a'.repeat(40), '1-2'])('aceita %s', (slug) => {
    expect(TenantSlug.safeParse(slug).success).toBe(true);
  });

  it.each(['ab', 'a'.repeat(41), 'Com-Maiuscula', '-abc', 'abc-', 'tem espaco', 'a_b', ''])(
    'recusa %s pela regex, sem acusar reserva',
    (slug) => {
      const result = TenantSlug.safeParse(slug);
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((i) => i.message)).not.toContain(SLUG_RESERVED_ISSUE);
    },
  );

  it('um reservado com sufixo não é reservado', () => {
    expect(TenantSlug.safeParse('admin-1').success).toBe(true);
  });
});

describe('restaurante da plataforma', () => {
  const valid = {
    name: 'Forno Alto',
    slug: 'forno-alto',
    plan: null,
    storeModel: 'standard',
    notes: null,
    ownerName: 'Dona Ana',
    ownerEmail: '  ANA@Exemplo.com ',
  };

  it('normaliza o e-mail do dono', () => {
    expect(CreateTenantInput.parse(valid).ownerEmail).toBe('ana@exemplo.com');
  });

  it('recusa modelo desconhecido e plano longo', () => {
    expect(CreateTenantInput.safeParse({ ...valid, storeModel: 'x' }).success).toBe(false);
    expect(CreateTenantInput.safeParse({ ...valid, plan: 'p'.repeat(41) }).success).toBe(false);
  });

  it('a edição exige pelo menos um campo', () => {
    expect(UpdateTenantInput.safeParse({}).success).toBe(false);
    expect(UpdateTenantInput.safeParse({ plan: null }).success).toBe(true);
  });

  it.each(['painel', 'stage', 'entrar', 'blog', 'ajuda', 'status', 'docs', 'mail'])(
    'o slug %s é reservado',
    (slug) => {
      expect(CreateTenantInput.safeParse({ ...valid, slug }).success).toBe(false);
    },
  );

  it('os três códigos novos', () => {
    expect(ERRORS.slug_reserved.status).toBe(422);
    expect(ERRORS.slug_taken.status).toBe(409);
    expect(ERRORS.invalid_status.status).toBe(409);
  });
});
