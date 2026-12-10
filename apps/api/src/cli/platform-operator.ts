// Cadastra e revoga operadores da plataforma (spec 010, A1).
//   npm run platform:operator-add -- --email ana@exemplo.com --name "Ana"
//   npm run platform:operator-revoke -- --email ana@exemplo.com
// A senha de conta nova vem de FOODFLOW_OPERATOR_PASSWORD ou de um prompt sem eco.
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { MIN_PASSWORD_LENGTH, password } from '../platform/auth/password.js';
import { disableSupportOfAccount } from '../modules/platform-admin/index.js';
import { operatorsRepo } from '../platform/auth/operators.repo.js';
import { accountsRepo } from '../platform/db/global-repos/accounts.repo.js';
import { newId } from '../platform/ids.js';
import { promptHidden } from './prompt.js';
import { runIfMain } from './run.js';

const MAX_PASSWORD_LENGTH = 200;

const emailSchema = z.string().trim().toLowerCase().pipe(z.email());
const addSchema = z.object({ email: emailSchema, name: z.string().trim().min(1) });

export interface NewOperator {
  email: string;
  name: string;
  /** Só é chamada quando a conta ainda não existe. */
  password: () => Promise<string>;
}

export interface AddedOperator {
  accountId: string;
  /** A conta do e-mail já existia: a senha e o nome não mudaram. */
  reusedAccount: boolean;
  /** O operador já estava ativo: nada mudou. */
  alreadyActive: boolean;
}

export async function addOperator(input: NewOperator): Promise<AddedOperator> {
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join('.'));
    throw new Error(`Dados inválidos: ${fields.join(', ')}`);
  }
  const { email, name } = parsed.data;

  const existing = await accountsRepo.findByEmail(email);
  let accountId = existing?.id;
  if (!existing) {
    const plain = await input.password();
    if (plain.length < MIN_PASSWORD_LENGTH || plain.length > MAX_PASSWORD_LENGTH) {
      throw new Error(
        `A senha precisa ter de ${MIN_PASSWORD_LENGTH} a ${MAX_PASSWORD_LENGTH} caracteres.`,
      );
    }
    accountId = newId();
    await accountsRepo.insert({
      id: accountId,
      email,
      name,
      passwordHash: await password.hash(plain),
    });
  }
  const changed = await operatorsRepo.add(accountId!);
  return { accountId: accountId!, reusedAccount: existing !== undefined, alreadyActive: !changed };
}

/**
 * Desliga os vínculos de suporte do operador e por último revoga a linha dele (A6).
 * Se falhar no meio, o operador segue ativo e rodar de novo termina o serviço.
 * Falha se não há operador ativo com o e-mail. Devolve quantos vínculos desligou.
 */
export async function revokeOperator(
  rawEmail: string,
  now: Date = new Date(),
): Promise<{ accountId: string; supportDisabled: number }> {
  const parsed = emailSchema.safeParse(rawEmail);
  if (!parsed.success) throw new Error('Dados inválidos: email');
  const account = await accountsRepo.findByEmail(parsed.data);
  if (!account || !(await operatorsRepo.isActive(account.id))) {
    throw new Error(`Não há operador ativo com o e-mail ${parsed.data}.`);
  }
  const supportDisabled = await disableSupportOfAccount(account.id);
  if (!(await operatorsRepo.revoke(account.id, now))) {
    throw new Error(`Não há operador ativo com o e-mail ${parsed.data}.`);
  }
  return { accountId: account.id, supportDisabled };
}

const COMMANDS = ['add', 'revoke'] as const;

await runIfMain(import.meta.url, async () => {
  const [command] = process.argv.slice(2);
  const { values } = parseArgs({
    args: process.argv.slice(3),
    options: { email: { type: 'string' }, name: { type: 'string' } },
  });
  if (command === 'revoke') {
    const revoked = await revokeOperator(values.email ?? '');
    process.stdout.write(
      `Operador revogado. Vínculos de suporte desligados: ${revoked.supportDisabled}.\n`,
    );
  } else if (command === 'add') {
    const added = await addOperator({
      email: values.email ?? '',
      name: values.name ?? '',
      password: async () =>
        process.env.FOODFLOW_OPERATOR_PASSWORD ??
        (await promptHidden('Senha do operador: ', 'FOODFLOW_OPERATOR_PASSWORD')),
    });
    process.stdout.write(
      added.alreadyActive ? 'Este e-mail já é operador ativo.\n' : 'Operador ativo.\n',
    );
    if (added.reusedAccount && !added.alreadyActive) {
      process.stdout.write('A conta deste e-mail já existia: a senha e o nome não mudaram.\n');
    }
  } else {
    throw new Error(`Comando desconhecido. Use um de: ${COMMANDS.join(', ')}.`);
  }
});
