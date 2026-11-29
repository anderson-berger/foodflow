import { Unit } from '@foodflow/contracts';
import { z } from 'zod';
import { ok } from './ok.js';
export const x = [Unit, z.literal(ok)] as const;
