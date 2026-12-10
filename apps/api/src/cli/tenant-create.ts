// Cria uma empresa e o dono dela (decisão 51), pelo serviço do módulo platform-admin (151).
//   npm run tenant:create -- --slug forno-alto --name "Forno Alto" \
//     --owner-email dono@exemplo.com --owner-name "Nome do Dono"
// A senha vem de FOODFLOW_OWNER_PASSWORD ou de um prompt sem eco; nunca de um argumento.
import { ERRORS } from '@foodflow/contracts';
import { parseArgs } from 'node:util';
import { createTenant } from '../modules/platform-admin/index.js';
import { systemClock } from '../platform/clock.js';
import type { AppConfig } from '../platform/config.js';
import { AppError } from '../platform/http/errors.js';
import { promptHidden } from './prompt.js';
import { runIfMain } from './run.js';

export interface NewTenant {
  slug: string;
  name: string;
  ownerEmail: string;
  ownerName: string;
  /** Só é chamada quando a conta ainda não existe. */
  ownerPassword: () => Promise<string>;
  storeBaseDomain: string;
  /** Define o esquema da URL da loja; sem ele, `local`. */
  appEnv?: AppConfig['env'];
}

export interface CreatedTenant {
  tenantId: string;
  host: string;
  accountId: string;
  membershipId: string;
  reusedAccount: boolean;
  /** A conta já existia sem senha: o acesso do dono segue pendente (sem operador, sem convite). */
  accessPending: boolean;
}

/** O erro da API vira a mensagem do erro, com os campos inválidos. */
function toCliError(err: unknown): unknown {
  if (!(err instanceof AppError)) return err;
  const fields = err.details?.map((d) => d.path).join(', ');
  const message = ERRORS[err.code].message;
  return new Error(fields ? `${message}: ${fields}` : message);
}

export async function createTenantFromCli(input: NewTenant): Promise<CreatedTenant> {
  try {
    const created = await createTenant(
      {
        slug: input.slug,
        name: input.name,
        plan: null,
        storeModel: 'standard',
        notes: null,
        ownerName: input.ownerName,
        ownerEmail: input.ownerEmail,
        operatorAccountId: null,
        ownerPassword: input.ownerPassword,
      },
      {
        clock: systemClock,
        storeBaseDomain: input.storeBaseDomain,
        adminUrl: null,
        env: input.appEnv ?? 'local',
      },
    );
    return {
      tenantId: created.tenant.id,
      // O host gravado não tem porta; em local, o storeUrl tem.
      host: new URL(created.tenant.storeUrl).hostname,
      accountId: created.ownerAccountId,
      membershipId: created.membershipId,
      reusedAccount: created.reusedAccount,
      accessPending: created.reusedAccount && !created.ownerHasPassword,
    };
  } catch (err) {
    throw toCliError(err);
  }
}

await runIfMain(import.meta.url, async (env) => {
  const { values } = parseArgs({
    options: {
      slug: { type: 'string' },
      name: { type: 'string' },
      'owner-email': { type: 'string' },
      'owner-name': { type: 'string' },
    },
  });
  const created = await createTenantFromCli({
    slug: values.slug ?? '',
    name: values.name ?? '',
    ownerEmail: values['owner-email'] ?? '',
    ownerName: values['owner-name'] ?? '',
    ownerPassword: async () =>
      process.env.FOODFLOW_OWNER_PASSWORD ??
      (await promptHidden('Senha do dono: ', 'FOODFLOW_OWNER_PASSWORD')),
    storeBaseDomain: env.storeBaseDomain,
    appEnv: env.appEnv,
  });
  process.stdout.write(`Empresa criada: ${created.tenantId}\nLoja: ${created.host}\n`);
  if (created.reusedAccount) {
    process.stdout.write('A conta deste e-mail já existia: a senha e o nome não mudaram.\n');
  }
  if (created.accessPending) {
    process.stdout.write('O acesso do dono segue pendente: gere o convite pela plataforma.\n');
  }
});
