// Cria uma empresa e o dono dela (decisão 51).
//   npm run tenant:create -- --slug forno-alto --name "Forno Alto" \
//     --owner-email dono@exemplo.com --owner-name "Nome do Dono"
// A senha vem de FOODFLOW_OWNER_PASSWORD ou de um prompt sem eco; nunca de um argumento.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { password } from '../platform/auth/password.js';
import { accountsRepo } from '../platform/db/global-repos/accounts.repo.js';
import { tenantDomainsRepo } from '../platform/db/global-repos/tenant-domains.repo.js';
import { tenantsRepo } from '../platform/db/global-repos/tenants.repo.js';
import { getDb } from '../platform/db/kysely.js';
import { withTenant } from '../platform/db/with-tenant.js';
import { newId } from '../platform/ids.js';
import { runIfMain } from './run.js';

const inputSchema = z.object({
  // As mesmas regras dos checks da tabela tenants.
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/),
  name: z.string().trim().min(2).max(80),
  ownerEmail: z.string().trim().toLowerCase().pipe(z.email()),
  ownerName: z.string().trim().min(1),
});

export interface NewTenant {
  slug: string;
  name: string;
  ownerEmail: string;
  ownerName: string;
  /** Só é chamada quando a conta ainda não existe. */
  ownerPassword: () => Promise<string>;
  storeBaseDomain: string;
}

export interface CreatedTenant {
  tenantId: string;
  host: string;
  accountId: string;
  membershipId: string;
  reusedAccount: boolean;
}

export async function createTenantWithOwner(input: NewTenant): Promise<CreatedTenant> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join('.'));
    throw new Error(`Dados inválidos: ${fields.join(', ')}`);
  }
  const { slug, name, ownerEmail, ownerName } = parsed.data;

  if (await tenantsRepo.findBySlug(slug)) throw new Error(`O slug "${slug}" já está em uso.`);

  // E-mail já cadastrado: reaproveita a conta, sem mudar a senha nem o nome.
  const existing = await accountsRepo.findByEmail(ownerEmail);
  const newAccount = existing
    ? undefined
    : {
        id: newId(),
        email: ownerEmail,
        name: ownerName,
        passwordHash: await password.hash(await input.ownerPassword()),
      };

  const tenantId = newId();
  const accountId = existing?.id ?? newAccount!.id;
  const host = `${slug}.${input.storeBaseDomain}`.toLowerCase();
  await getDb()
    .transaction()
    .execute(async (trx) => {
      await tenantsRepo.insert({ id: tenantId, slug, name }, trx);
      await tenantDomainsRepo.insert({ host, tenantId, kind: 'platform' }, trx);
      if (newAccount) await accountsRepo.insert(newAccount, trx);
    });

  // Depois do commit, e não dentro dele: a membership é de tabela com RLS (spec 000, 6.1).
  const membershipId = newId();
  await withTenant({ tenantId, accountId: null }, (tx) =>
    tx
      .insertInto('tenantMemberships')
      .values({ id: membershipId, tenantId, accountId, role: 'owner' })
      .execute(),
  );

  return { tenantId, host, accountId, membershipId, reusedAccount: existing !== undefined };
}

function promptHidden(question: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error('Sem terminal interativo: defina FOODFLOW_OWNER_PASSWORD.');
  }
  process.stdout.write(question);
  // O que o readline ecoaria vai para uma saída que descarta tudo.
  const muted = new Writable({ write: (_chunk, _encoding, done) => done() });
  const readline = createInterface({ input: process.stdin, output: muted, terminal: true });
  return new Promise((resolve, reject) => {
    let answered = false;
    readline.question('', (answer) => {
      answered = true;
      readline.close();
      resolve(answer);
    });
    readline.on('close', () => {
      process.stdout.write('\n');
      if (!answered) reject(new Error('Cancelado.'));
    });
  });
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
  const created = await createTenantWithOwner({
    slug: values.slug ?? '',
    name: values.name ?? '',
    ownerEmail: values['owner-email'] ?? '',
    ownerName: values['owner-name'] ?? '',
    ownerPassword: async () =>
      process.env.FOODFLOW_OWNER_PASSWORD ?? (await promptHidden('Senha do dono: ')),
    storeBaseDomain: env.storeBaseDomain,
  });
  process.stdout.write(`Empresa criada: ${created.tenantId}\nLoja: ${created.host}\n`);
  if (created.reusedAccount) {
    process.stdout.write('A conta deste e-mail já existia: a senha e o nome não mudaram.\n');
  }
});
