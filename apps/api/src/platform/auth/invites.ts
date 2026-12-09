// Convite de primeiro acesso e de redefinição (spec 010, I1 e I2).
export const INVITE_TTL_HOURS = 72;

/** O token só existe neste link. */
export const inviteUrl = (adminUrl: string, token: string): string =>
  `${adminUrl}/definir-senha?token=${token}`;
