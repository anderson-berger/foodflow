import { describe, expect, it } from 'vitest';
import { slugIssue, suggestSlug } from '../tenants/slug';

describe('suggestSlug', () => {
  it.each([
    ['Pizzaria do Zé', 'pizzaria-do-ze'],
    ['  Forno   Alto  ', 'forno-alto'],
    ['Açaí & Cia.', 'acai-cia'],
    ['São João — Lanches', 'sao-joao-lanches'],
    ['Pizza!!!', 'pizza'],
    ['a--b___c', 'a-b-c'],
    ['---X---', 'x'],
    ['', ''],
    ['!!!', ''],
  ])('%j → %j', (name, slug) => {
    expect(suggestSlug(name)).toBe(slug);
  });

  it('corta em 40 sem deixar hífen na ponta', () => {
    const slug = suggestSlug('a'.repeat(39) + ' bbbb');

    expect(slug).toBe('a'.repeat(39));
    expect(suggestSlug('x'.repeat(60))).toHaveLength(40);
  });

  it('nome que vira slug reservado é sugerido e avisado', () => {
    expect(suggestSlug('Admin')).toBe('admin');
    expect(slugIssue(suggestSlug('Admin'))).toBe('reserved');
    expect(slugIssue(suggestSlug('Plataforma'))).toBe('reserved');
  });
});

describe('slugIssue', () => {
  it.each([
    ['', 'empty'],
    ['ab', 'invalid'],
    ['-abc', 'invalid'],
    ['abc-', 'invalid'],
    ['Abc', 'invalid'],
    ['a'.repeat(41), 'invalid'],
    ['api', 'reserved'],
    ['abc', null],
    ['forno-alto-2', null],
  ])('%j → %j', (slug, issue) => {
    expect(slugIssue(slug)).toBe(issue);
  });
});
