// Regras puras do endereço no checkout (spec 025): o que o CEP preenche e a área que ele sugere.
// O servidor continua decidindo a taxa pelo neighborhoodId (decisões 14 e 200).
import { normalizePlaceName, type CepLookupResult } from '@foodflow/contracts';
import type { CheckoutForm } from './form.js';
import type { StoreUnit } from './options.js';

type AddressFields = Pick<CheckoutForm, 'street' | 'district' | 'city' | 'state'>;

/** Só o que veio no resultado do CEP: CEP de cidade inteira não traz rua nem bairro. */
export function applyCep(result: CepLookupResult): Partial<AddressFields> {
  const patch: Partial<AddressFields> = {
    city: result.city,
    state: result.state,
  };
  if (result.street) patch.street = result.street;
  if (result.district) patch.district = result.district;
  return patch;
}

export type NeighborhoodSuggestion = { id: string } | { unmatched: string };

type Area = { id: string; name: string };

/**
 * Compara o bairro do CEP com a lista da loja, sem acento e sem diferença de maiúscula.
 * Nulo quando o CEP não trouxe bairro. A lista da unidade pública já só tem áreas ativas;
 * `active: false` é ignorado por garantia.
 */
export function suggestNeighborhood(
  district: string | null | undefined,
  neighborhoods: readonly (Area & { active?: boolean })[],
): NeighborhoodSuggestion | null {
  const wanted = normalizePlaceName(district ?? '');
  if (wanted === '') return null;
  const match = neighborhoods.find(
    (n) => n.active !== false && normalizePlaceName(n.name) === wanted,
  );
  return match ? { id: match.id } : { unmatched: (district ?? '').trim() };
}

/** Cidade e UF da loja, para pré-preencher o formulário. */
export function storeCityState(unit: StoreUnit): { city: string; state: string } | null {
  return unit.city && unit.state ? { city: unit.city, state: unit.state } : null;
}
