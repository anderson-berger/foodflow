// Restaurantes da plataforma (spec 010, seção 6).
import { z } from 'zod';

export const RESERVED_SLUGS = [
  'admin',
  'api',
  'www',
  'app',
  'plataforma',
  'platform',
  'suporte',
  'loja',
  'static',
  'assets',
  'mail',
  'painel',
  'stage',
  'entrar',
  'blog',
  'ajuda',
  'status',
  'docs',
] as const;

/** A mensagem da recusa por nome reservado; a API a troca por `slug_reserved`. */
export const SLUG_RESERVED_ISSUE = 'slug_reserved';

// A mesma regra dos checks da tabela tenants.
export const TenantSlug = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/)
  .refine((slug) => !(RESERVED_SLUGS as readonly string[]).includes(slug), {
    message: SLUG_RESERVED_ISSUE,
  });

export const StoreModel = z.enum(['standard', 'custom']);
export type StoreModel = z.infer<typeof StoreModel>;

export const CreateTenantInput = z.object({
  name: z.string().trim().min(2).max(80),
  slug: TenantSlug,
  plan: z.string().trim().min(1).max(40).nullable(),
  storeModel: StoreModel,
  notes: z.string().max(2000).nullable(),
  ownerName: z.string().trim().min(2).max(80),
  ownerEmail: z.string().trim().toLowerCase().pipe(z.email()),
});
export type CreateTenantInput = z.infer<typeof CreateTenantInput>;

export const UpdateTenantInput = CreateTenantInput.pick({
  name: true,
  plan: true,
  storeModel: true,
  notes: true,
})
  .partial()
  .refine((patch) => Object.values(patch).some((value) => value !== undefined), {
    message: 'Envie pelo menos um campo',
  });
export type UpdateTenantInput = z.infer<typeof UpdateTenantInput>;

export const PlatformTenantIdParams = z.object({ id: z.uuid() });

export const TenantSituation = z.object({
  lastOrderAt: z.iso.datetime().nullable(),
  ordersThisMonth: z.number().int(),
  autoCancelledThisMonth: z.number().int(),
  failures7d: z.number().int(),
  ownerAccess: z.enum(['pending', 'active']),
  activeSupport: z.array(z.object({ accountId: z.uuid(), name: z.string() })),
});
export type TenantSituation = z.infer<typeof TenantSituation>;

export const PlatformTenant = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  status: z.enum(['active', 'suspended']),
  plan: z.string().nullable(),
  storeModel: StoreModel,
  storeUrl: z.url(),
  createdAt: z.iso.datetime(),
  situation: TenantSituation,
});
export type PlatformTenant = z.infer<typeof PlatformTenant>;

/** Página da lista (decisão 204): a busca e a paginação são do servidor. */
export const PLATFORM_TENANT_PAGE_SIZE = 20;
export const PlatformTenantListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(PLATFORM_TENANT_PAGE_SIZE),
  q: z.string().trim().max(80).optional(),
});
export type PlatformTenantListQuery = z.infer<typeof PlatformTenantListQuery>;

export const PlatformTenantPage = z.object({
  items: z.array(PlatformTenant),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type PlatformTenantPage = z.infer<typeof PlatformTenantPage>;

export const PlatformAuditEntry = z.object({
  id: z.uuid(),
  action: z.string(),
  operatorName: z.string(),
  details: z.record(z.string(), z.unknown()),
  at: z.iso.datetime(),
});
export type PlatformAuditEntry = z.infer<typeof PlatformAuditEntry>;

/** Se a conta do operador que pediu está em suporte neste restaurante, e o link do admin. */
export const SupportState = z.object({ active: z.boolean(), adminUrl: z.url() });
export type SupportState = z.infer<typeof SupportState>;

export const PlatformTenantDetail = PlatformTenant.extend({
  notes: z.string().nullable(),
  owner: z.object({ name: z.string(), email: z.string() }).nullable(),
  audit: z.array(PlatformAuditEntry),
  support: SupportState,
});
export type PlatformTenantDetail = z.infer<typeof PlatformTenantDetail>;

export const InviteLink = z.object({
  url: z.url(),
  purpose: z.enum(['first_access', 'password_reset']),
  expiresAt: z.iso.datetime(),
});
export type InviteLink = z.infer<typeof InviteLink>;

export const CreateTenantResult = z.object({
  tenant: PlatformTenant,
  invite: InviteLink.nullable(),
});
export type CreateTenantResult = z.infer<typeof CreateTenantResult>;
