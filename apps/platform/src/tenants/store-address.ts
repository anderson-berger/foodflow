// O endereço da loja, mostrado ao vivo no cadastro.
// O domínio sai do `storeUrl` de um restaurante da lista: a API é quem sabe o esquema, o domínio e a porta.
// Sem nenhum restaurante ainda, vale o domínio do ambiente local (a API monta o `storeUrl` sem porta).
import type { PlatformTenant } from '@foodflow/contracts';

export const FALLBACK_STORE_DOMAIN = 'loja.localhost';

/** "http://cap-forno.loja.localhost:9002" com slug "cap-forno" → "loja.localhost:9002". */
export function storeDomain(tenants: Pick<PlatformTenant, 'slug' | 'storeUrl'>[]): string {
  for (const { slug, storeUrl } of tenants) {
    try {
      const { host } = new URL(storeUrl);
      if (host.startsWith(`${slug}.`)) return host.slice(slug.length + 1);
    } catch {
      // storeUrl inválido: tenta o próximo.
    }
  }
  return FALLBACK_STORE_DOMAIN;
}

export const storeAddress = (slug: string, domain: string): string =>
  `${slug === '' ? 'slug' : slug}.${domain}`;
