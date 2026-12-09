// Abrir e usar o convite do dono (spec 010, 4.3, I5 e I6).
import type { AcceptInviteInput, InviteInfo, InviteTokenInput } from '@foodflow/contracts';
import type { Clock } from '../clock.js';
import { accountsRepo } from '../db/global-repos/accounts.repo.js';
import { getDb } from '../db/kysely.js';
import { AppError } from '../http/errors.js';
import { normalizeIp } from './client-ip.js';
import { invitesRepo } from './invites.repo.js';
import { password } from './password.js';
import { sessionsRepo } from './sessions.repo.js';
import { throttle } from './throttle.js';
import { hashToken } from './token.js';

/** Inexistente, vencido e usado respondem igual. */
const invalid = () => new AppError('invite_invalid');

export async function checkInvite(
  { token }: InviteTokenInput,
  ip: string | null,
  clock: Clock,
): Promise<InviteInfo> {
  const now = clock.now();
  await throttle.reserveInvite(normalizeIp(ip), now);
  const invite = await invitesRepo.findOpenForUpdate(getDb(), hashToken(token), now);
  if (!invite) throw invalid();
  return { name: invite.name, purpose: invite.purpose };
}

export async function acceptInvite(
  input: AcceptInviteInput,
  ip: string | null,
  clock: Clock,
): Promise<void> {
  const now = clock.now();
  await throttle.reserveInvite(normalizeIp(ip), now);
  const tokenHash = hashToken(input.token);

  // Sem lock: responde 410 cedo e não segura a linha durante o hash da senha.
  if (!(await invitesRepo.findOpenForUpdate(getDb(), tokenHash, now))) throw invalid();
  const passwordHash = await password.hash(input.password);

  await getDb()
    .transaction()
    .execute(async (tx) => {
      // De novo, agora com lock: dois usos ao mesmo tempo, só um passa.
      const invite = await invitesRepo.findOpenForUpdate(tx, tokenHash, now);
      if (!invite) throw invalid();
      await accountsRepo.updatePasswordHash(invite.accountId, passwordHash, tx);
      await invitesRepo.markUsed(tx, tokenHash, now);
      await sessionsRepo.revokeAllForAccount(tx, invite.accountId, now);
    });
}
