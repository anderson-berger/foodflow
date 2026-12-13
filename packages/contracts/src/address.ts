// Endereço estruturado da loja, CEP e geocodificação (spec 023; decisão 198).
import { z } from 'zod';

/** CEP com ou sem hífen; sai sempre com 8 dígitos. */
export const PostalCode = z
  .string()
  .trim()
  .transform((v) => v.replace('-', ''))
  .pipe(z.string().regex(/^\d{8}$/, 'CEP com 8 dígitos'));
export type PostalCode = z.infer<typeof PostalCode>;

export const GeoPoint = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type GeoPoint = z.infer<typeof GeoPoint>;

const MAX_AREA_POINTS = 500;
const position = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);

/** Contorno de bairro: GeoJSON Polygon de um anel só, em [lng, lat], fechado, até 500 pontos. */
export const GeoPolygon = z
  .object({
    type: z.literal('Polygon'),
    coordinates: z.tuple([z.array(position).min(4).max(MAX_AREA_POINTS)]),
  })
  .refine(
    ({ coordinates: [ring] }) => {
      const first = ring[0];
      const last = ring[ring.length - 1];
      return (
        first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1]
      );
    },
    { message: 'O contorno precisa fechar no primeiro ponto' },
  );
export type GeoPolygon = z.infer<typeof GeoPolygon>;

const text = (max: number) => z.string().trim().min(1, 'Preencha este campo').max(max);
const stateCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'UF com 2 letras');
const ibgeCode = z
  .string()
  .trim()
  .regex(/^\d{7}$/, 'Código IBGE com 7 dígitos');

/** O endereço como a API devolve. */
export const Address = z.object({
  postalCode: z.string().regex(/^\d{8}$/),
  street: z.string(),
  number: z.string(),
  complement: z.string().nullable(),
  district: z.string(),
  city: z.string(),
  state: z.string(),
  cityIbgeCode: z.string().nullable(),
  location: GeoPoint.nullable(),
});
export type Address = z.infer<typeof Address>;

/** O que o admin envia: CEP, rua, número, bairro, cidade e UF são obrigatórios. */
export const AddressInput = z.object({
  postalCode: PostalCode,
  street: text(120),
  number: text(20),
  complement: text(80).nullable().default(null),
  district: text(80),
  city: text(80),
  state: stateCode,
  cityIbgeCode: ibgeCode.nullable().default(null),
  location: GeoPoint.nullable().default(null),
});
export type AddressInput = z.infer<typeof AddressInput>;

/**
 * O endereço de entrega do pedido (spec 025). O CEP é opcional ("Não sei o CEP");
 * rua, número, bairro, cidade e UF são obrigatórios. O código IBGE vem do CEP, quando há.
 */
export const DeliveryAddressInput = z.object({
  postalCode: PostalCode.optional(),
  street: text(120),
  number: text(20),
  complement: text(80).optional(),
  district: text(80),
  city: text(80),
  state: stateCode,
  cityIbgeCode: ibgeCode.optional(),
});
export type DeliveryAddressInput = z.infer<typeof DeliveryAddressInput>;

/** Nome de lugar sem acento, em minúsculas e com espaços aparados, para comparar bairros. */
export function normalizePlaceName(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export const CepParams = z.object({ cep: PostalCode });

/** Há CEP de cidade inteira: rua, bairro e ponto podem faltar. */
export const CepLookupResult = z.object({
  postalCode: z.string().regex(/^\d{8}$/),
  street: z.string().nullable(),
  district: z.string().nullable(),
  city: z.string(),
  state: z.string(),
  cityIbgeCode: z.string().nullable(),
  location: GeoPoint.nullable(),
});
export type CepLookupResult = z.infer<typeof CepLookupResult>;

export const GeocodeInput = z.object({
  street: text(120),
  number: text(20),
  city: text(80),
  state: stateCode,
});
export type GeocodeInput = z.infer<typeof GeocodeInput>;

export const GeocodeResult = z.object({ location: GeoPoint.nullable() });
export type GeocodeResult = z.infer<typeof GeocodeResult>;

/** O endereço do cliente no checkout, para achar o bairro pelo ponto (spec 030). */
export const DeliveryAreaQuery = z.object({
  unitId: z.string().uuid(),
  street: text(120),
  number: text(20),
  city: text(80),
  state: stateCode,
});
export type DeliveryAreaQuery = z.infer<typeof DeliveryAreaQuery>;

/** Só o id do bairro, "fora" ou "desconhecido": nunca o ponto nem o contorno (decisão 209). */
export const DeliveryAreaResult = z.union([
  z.object({ match: z.string().uuid() }),
  z.object({ outside: z.literal(true) }),
  z.object({ unknown: z.literal(true) }),
]);
export type DeliveryAreaResult = z.infer<typeof DeliveryAreaResult>;

/** "00000-000" a partir de 8 dígitos; outro texto volta como veio. */
export function formatPostalCode(value: string): string {
  return /^\d{8}$/.test(value) ? `${value.slice(0, 5)}-${value.slice(5)}` : value;
}

const ADDRESS_LINE_MAX = 200;

/** O texto corrido do endereço, gravado em `address_line`: "Rua X, 482 – Sala 2 – Centro, Cidade/SP". */
export function formatAddressLine(
  address: Pick<AddressInput, 'street' | 'number' | 'district' | 'city' | 'state'> & {
    complement?: string | null;
  },
): string {
  const parts = [`${address.street}, ${address.number}`];
  if (address.complement) parts.push(address.complement);
  parts.push(address.district);
  const line = `${parts.join(' – ')}, ${address.city}/${address.state}`;
  return line.length > ADDRESS_LINE_MAX ? line.slice(0, ADDRESS_LINE_MAX) : line;
}
