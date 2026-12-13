// Regras puras do endereço no checkout (spec 025): o que o CEP preenche e a área que ele sugere.
// O servidor continua decidindo a taxa pelo neighborhoodId (decisões 14 e 200).
import {
  normalizePlaceName,
  type CepLookupResult,
  type DeliveryAreaResult,
} from '@foodflow/contracts';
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

export type AreaStatus = 'idle' | 'by_address' | 'outside';

export interface AreaState {
  /** A área escolhida agora, ou nula. */
  neighborhoodId: string | null;
  /** A área que o sistema marcou sozinho (CEP ou endereço); a escolha do cliente nunca entra aqui. */
  autoId: string | null;
  /** Os ids das áreas da unidade. */
  knownIds: readonly string[];
}

/**
 * O que o servidor achou pelo ponto do endereço (spec 030). `match` marca a área só se o
 * cliente ainda não escolheu uma: a marca do CEP (ou de um endereço anterior) pode ser trocada,
 * a escolha dele não. `outside` só avisa. `unknown` não muda nada.
 */
export function applyAreaResult(
  state: AreaState,
  result: DeliveryAreaResult,
): { neighborhoodId: string | null; autoId: string | null; status: AreaStatus } {
  const keep = { neighborhoodId: state.neighborhoodId, autoId: state.autoId };
  if ('outside' in result) return { ...keep, status: 'outside' };
  if (!('match' in result) || !state.knownIds.includes(result.match)) {
    return { ...keep, status: 'idle' };
  }
  const free = state.neighborhoodId === null || state.neighborhoodId === state.autoId;
  if (free) return { neighborhoodId: result.match, autoId: result.match, status: 'by_address' };
  return { ...keep, status: state.neighborhoodId === result.match ? 'by_address' : 'idle' };
}
