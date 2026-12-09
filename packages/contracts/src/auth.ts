// Contratos de /api/auth/* (spec 000, 7.3).
import { z } from 'zod';
import { PERMISSIONS, ROLES } from './authz.js';

export const Account = z.object({ id: z.uuid(), email: z.email(), name: z.string() });
export type Account = z.infer<typeof Account>;

// A senha não tem mínimo aqui (ele vale na criação); o máximo barra corpo gigante no scrypt.
export const LoginInput = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(200),
});
export type LoginInput = z.infer<typeof LoginInput>;

export const MembershipSummary = z.object({
  tenantId: z.uuid(),
  tenantName: z.string(),
  role: z.enum(ROLES),
});
export type MembershipSummary = z.infer<typeof MembershipSummary>;

export const LoginResult = z.object({
  account: Account,
  memberships: z.array(MembershipSummary),
});
export type LoginResult = z.infer<typeof LoginResult>;

export const SelectTenantInput = z.object({ tenantId: z.uuid() });
export type SelectTenantInput = z.infer<typeof SelectTenantInput>;

export const MeResult = z.object({
  account: Account,
  /** As empresas em que a conta pode entrar, para a tela de escolha funcionar a qualquer momento. */
  memberships: z.array(MembershipSummary),
  activeTenant: z.object({ id: z.uuid(), name: z.string(), slug: z.string() }).nullable(),
  role: z.enum(ROLES).nullable(),
  permissions: z.array(z.enum(PERMISSIONS)),
  unitScope: z.union([z.literal('all'), z.array(z.uuid())]).nullable(),
});
export type MeResult = z.infer<typeof MeResult>;

// Convite do dono (spec 010, 4.3). O token tem 43 caracteres em base64url (32 bytes).
export const InviteTokenInput = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
export type InviteTokenInput = z.infer<typeof InviteTokenInput>;

export const AcceptInviteInput = InviteTokenInput.extend({
  password: z.string().min(10).max(200),
});
export type AcceptInviteInput = z.infer<typeof AcceptInviteInput>;

export const InviteInfo = z.object({
  name: z.string(),
  purpose: z.enum(['first_access', 'password_reset']),
});
export type InviteInfo = z.infer<typeof InviteInfo>;
