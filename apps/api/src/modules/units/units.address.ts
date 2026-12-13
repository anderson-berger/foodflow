// Endereço da unidade: contrato ↔ colunas (spec 023, decisão 198).
// O servidor monta o address_line a partir dos campos; o admin nunca o envia.
import { formatAddressLine, type Address, type AddressInput } from '@foodflow/contracts';
import type { UnitRow } from './units.repository.js';

/** As colunas de endereço de units. Nulo em todas = loja sem endereço. */
export interface AddressColumns {
  addressLine: string | null;
  postalCode: string | null;
  street: string | null;
  streetNumber: string | null;
  complement: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  cityIbgeCode: string | null;
  latitude: number | null;
  longitude: number | null;
}

export const NO_ADDRESS: AddressColumns = {
  addressLine: null,
  postalCode: null,
  street: null,
  streetNumber: null,
  complement: null,
  district: null,
  city: null,
  state: null,
  cityIbgeCode: null,
  latitude: null,
  longitude: null,
};

/** address nulo limpa tudo, inclusive o texto antigo. */
export function toAddressColumns(address: AddressInput | null): AddressColumns {
  if (address === null) return NO_ADDRESS;
  return {
    addressLine: formatAddressLine(address),
    postalCode: address.postalCode,
    street: address.street,
    streetNumber: address.number,
    complement: address.complement,
    district: address.district,
    city: address.city,
    state: address.state,
    cityIbgeCode: address.cityIbgeCode,
    latitude: address.location?.lat ?? null,
    longitude: address.location?.lng ?? null,
  };
}

/** Nulo quando a loja só tem o texto antigo. */
export function toAddress(row: UnitRow): Address | null {
  if (
    row.postalCode === null ||
    row.street === null ||
    row.streetNumber === null ||
    row.district === null ||
    row.city === null ||
    row.state === null
  ) {
    return null; // o CHECK garante que os cinco vêm juntos
  }
  return {
    postalCode: row.postalCode,
    street: row.street,
    number: row.streetNumber,
    complement: row.complement,
    district: row.district,
    city: row.city,
    state: row.state,
    cityIbgeCode: row.cityIbgeCode,
    location:
      row.latitude !== null && row.longitude !== null
        ? { lat: Number(row.latitude), lng: Number(row.longitude) }
        : null,
  };
}
