// O version que o cliente manda de volta numa edição (spec 000, 10.2).
import { z } from 'zod';

/** O maior integer do Postgres menos 1: a gravação soma 1 e não pode estourar a coluna. */
const MAX_INPUT_VERSION = 2_147_483_646;

export const inputVersion = z.number().int().positive().max(MAX_INPUT_VERSION);

/** Para o que ainda pode não ter linha no banco: 0 cria. */
export const inputVersionOrNew = z.number().int().min(0).max(MAX_INPUT_VERSION);
