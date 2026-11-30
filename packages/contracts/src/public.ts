// Contratos comuns às rotas públicas da loja (spec 000, 10.3).
import { z } from 'zod';

/** Como o host é gravado em tenant_domains: minúsculo e sem porta. */
export const PublicHostParams = z.object({
  host: z
    .string()
    .max(253)
    .regex(/^[a-z0-9-]+(\.[a-z0-9-]+)*$/, 'Host em minúsculas, sem porta'),
});
