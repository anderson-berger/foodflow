// /api/staff/support: sair do modo suporte pela faixa do admin (spec 010, S3).
import { z } from 'zod';
import type { Request } from './http.js';

const Left = z.object({ active: z.literal(false) });

export function supportStaffApi(request: Request) {
  return {
    // Nome próprio: `leaveSupport` é o da plataforma e os dois entram no mesmo client.
    staffLeaveSupport: () => request('/staff/support/leave', Left, { method: 'POST' }),
  };
}
