// Funcionamento da unidade no admin (spec 005, seção 8): turnos, configurações, bairros e Pix.
import { z } from 'zod';
import { GeoPolygon } from './address.js';
import { inputVersion, inputVersionOrNew } from './version.js';

const text = (max: number) => z.string().trim().min(1).max(max);
const timestamps = { createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() };
const hasChanges = (input: object) => Object.keys(input).length > 1;
const NOTHING_TO_CHANGE = { message: 'Nada para alterar' };

const minute = z.number().int().min(0).max(1439);
export const Shift = z.object({
  weekday: z.number().int().min(0).max(6),
  opensAt: minute,
  closesAt: minute,
});
export type Shift = z.infer<typeof Shift>;

export const PutUnitShiftsInput = z.object({ shifts: z.array(Shift).max(21) });
export type PutUnitShiftsInput = z.infer<typeof PutUnitShiftsInput>;

const cents = (max: number) => z.number().int().min(0).max(max);
const Minutes = z
  .object({ min: z.number().int().min(1).max(300), max: z.number().int().min(1).max(300) })
  .refine((m) => m.min <= m.max, { message: 'O mínimo passa do máximo', path: ['min'] });
export const DeliveryMode = z.enum(['fixed', 'neighborhoods', 'off']);
export type DeliveryMode = z.infer<typeof DeliveryMode>;
export const PixKeyType = z.enum(['cpf', 'cnpj', 'email', 'phone', 'random']);
export type PixKeyType = z.infer<typeof PixKeyType>;
const Payments = z.object({
  cash: z.boolean(),
  pix: z.boolean(),
  credit: z.boolean(),
  debit: z.boolean(),
  mealVoucher: z.boolean(),
});
const PixConfig = z.object({
  keyType: PixKeyType,
  key: z.string().trim().min(1).max(77),
  merchantName: text(25),
  merchantCity: text(15),
});

const SettingsFields = z.object({
  deliveryMode: DeliveryMode,
  deliveryFeeCents: cents(100_000).nullable(),
  pickupEnabled: z.boolean(),
  minOrderCents: cents(1_000_000),
  deliveryMinutes: Minutes.nullable(),
  pickupMinutes: Minutes.nullable(),
  payments: Payments,
  pix: PixConfig.nullable(),
  autoCancelMinutes: z.number().int().min(5).max(60).nullable(), // A1; null = desligado
});

/** version 0 = sem linha: entrega e retirada desligadas, nenhum pagamento, datas null. */
export const UnitSettings = SettingsFields.extend({
  version: z.number().int().min(0),
  createdAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime().nullable(),
});
export type UnitSettings = z.infer<typeof UnitSettings>;

/** As regras de forma vão no Zod (400); as que dependem do banco ou da spec com 422, no service. */
export const PutUnitSettingsInput = SettingsFields.extend({ version: inputVersionOrNew })
  .refine((s) => (s.deliveryMode === 'fixed') === (s.deliveryFeeCents !== null), {
    message: 'Taxa fixa só com o modo fixo',
    path: ['deliveryFeeCents'],
  })
  .refine((s) => s.deliveryMode === 'off' || s.deliveryMinutes !== null, {
    message: 'Informe o tempo de entrega',
    path: ['deliveryMinutes'],
  })
  .refine((s) => !s.pickupEnabled || s.pickupMinutes !== null, {
    message: 'Informe o tempo de retirada',
    path: ['pickupMinutes'],
  });
export type PutUnitSettingsInput = z.infer<typeof PutUnitSettingsInput>;

export const NeighborhoodKind = z.enum(['neighborhood', 'city']);
export type NeighborhoodKind = z.infer<typeof NeighborhoodKind>;

export const Neighborhood = z.object({
  id: z.uuid(),
  name: z.string(),
  feeCents: z.number().int(),
  sort: z.number().int(),
  active: z.boolean(),
  // 'city' = cidade inteira (uma linha, sem contorno); 'neighborhood' = um bairro (spec 032).
  kind: NeighborhoodKind,
  cityIbgeCode: z.string().nullable(),
  cityName: z.string().nullable(),
  state: z.string().nullable(),
  area: GeoPolygon.nullable(),
  areaSource: z.enum(['drawn', 'ibge']).nullable(),
  ibgeCode: z.string().nullable(),
  version: z.number().int().positive(),
  ...timestamps,
});
export type Neighborhood = z.infer<typeof Neighborhood>;

/** Código do bairro na malha do IBGE (10 dígitos). */
const officialCode = z.string().regex(/^\d{10}$/, 'Código de bairro com 10 dígitos');

export const CreateNeighborhoodInput = z.object({
  name: text(60),
  feeCents: cents(100_000),
  kind: NeighborhoodKind.default('neighborhood'),
  // O nome e a UF da cidade vêm do servidor, pela lista do IBGE, nunca do cliente.
  cityIbgeCode: z.string().regex(/^\d{7}$/, 'Código IBGE da cidade com 7 dígitos'),
  // O servidor copia o contorno do bairro oficial e grava a origem 'ibge'.
  ibgeCode: officialCode.optional(),
});
/** Entrada: `kind` pode faltar (vale `neighborhood`). */
export type CreateNeighborhoodInput = z.input<typeof CreateNeighborhoodInput>;

export const UpdateNeighborhoodInput = z
  .object({
    version: inputVersion,
    name: text(60).optional(),
    feeCents: cents(100_000).optional(),
    active: z.boolean().optional(),
    // A origem é do servidor: 'drawn' com contorno, nula sem ele.
    area: GeoPolygon.nullable().optional(),
    // Troca o contorno pelo do bairro oficial; não vale junto com `area`.
    ibgeCode: officialCode.optional(),
  })
  .refine(hasChanges, NOTHING_TO_CHANGE)
  .refine((n) => n.area === undefined || n.ibgeCode === undefined, {
    message: 'Envie o contorno ou o código do bairro oficial, não os dois',
    path: ['ibgeCode'],
  });
export type UpdateNeighborhoodInput = z.infer<typeof UpdateNeighborhoodInput>;

/** Bairro da malha do IBGE, para o dono marcar na lista (specs 031 e 032). */
export const OfficialNeighborhood = z.object({
  code: z.string(),
  name: z.string(),
});
export type OfficialNeighborhood = z.infer<typeof OfficialNeighborhood>;

export const OfficialNeighborhoodList = z.object({ items: z.array(OfficialNeighborhood) });
export type OfficialNeighborhoodList = z.infer<typeof OfficialNeighborhoodList>;

/** Município da lista do IBGE (spec 032). */
export const IbgeCity = z.object({
  code: z.string().regex(/^\d{7}$/),
  name: z.string(),
  state: z.string(),
});
export type IbgeCity = z.infer<typeof IbgeCity>;

export const IbgeCityList = z.object({ items: z.array(IbgeCity) });
export type IbgeCityList = z.infer<typeof IbgeCityList>;

export const IbgeCitiesQuery = z.object({
  state: z.string().regex(/^[A-Z]{2}$/, 'UF com 2 letras'),
});
export type IbgeCitiesQuery = z.infer<typeof IbgeCitiesQuery>;

export const OfficialNeighborhoodsQuery = z.object({
  city: z
    .string()
    .regex(/^\d{7}$/, 'Código IBGE da cidade com 7 dígitos')
    .optional(),
});
export type OfficialNeighborhoodsQuery = z.infer<typeof OfficialNeighborhoodsQuery>;

/** O estado calculado (spec 005, D3 e D5), com o relógio do banco e o fuso do restaurante. */
export const OpeningStatus = z.object({
  open: z.boolean(),
  paused: z.boolean(),
  closesAt: z.iso.datetime().nullable(), // aberta: quando fecha
  opensAt: z.iso.datetime().nullable(), // fechada: quando abre; null sem turno
  timeZone: z.string().min(1), // o fuso do restaurante: "hoje" e a hora do texto saem dele
});
export type OpeningStatus = z.infer<typeof OpeningStatus>;

export const UnitOperation = z.object({
  status: OpeningStatus,
  shifts: z.array(Shift), // por (weekday, opensAt)
  settings: UnitSettings,
  neighborhoods: z.array(Neighborhood), // por (sort, name), inativos inclusive
});
export type UnitOperation = z.infer<typeof UnitOperation>;

export const PixPreviewInput = z.object({ amountCents: z.number().int().min(1).max(1_000_000) });
export type PixPreviewInput = z.infer<typeof PixPreviewInput>;
export const PixPreviewResult = z.object({ payload: z.string() });
export type PixPreviewResult = z.infer<typeof PixPreviewResult>;

export const NeighborhoodIdParams = z.object({ unitId: z.uuid(), neighborhoodId: z.uuid() });

const PublicMinutes = z.object({ min: z.number().int(), max: z.number().int() });
/** O que a loja recebe do funcionamento (D12). Nunca a chave Pix: só quais pagamentos estão ligados. */
export const PublicUnitOperation = z.object({
  status: OpeningStatus,
  week: z.array(Shift),
  delivery: z.object({
    mode: DeliveryMode,
    feeCents: z.number().int().nullable(), // só no fixed
    neighborhoods: z.array(
      z.object({ id: z.uuid(), name: z.string(), feeCents: z.number().int() }),
    ), // só os ativos, no neighborhoods
    minutes: PublicMinutes.nullable(),
  }),
  pickup: z.object({ enabled: z.boolean(), minutes: PublicMinutes.nullable() }),
  minOrderCents: z.number().int(),
  payments: Payments,
});
export type PublicUnitOperation = z.infer<typeof PublicUnitOperation>;
