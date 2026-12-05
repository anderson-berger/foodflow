// /api/staff/appearance e o pedido de envio de imagem (spec 007, seção 8).
import {
  Appearance,
  ImageUploadTicket,
  type ConfirmImageInput,
  type ImageUploadRequest,
  type PutThemeInput,
} from '@foodflow/contracts';
import type { Request } from './http.js';

const base = '/staff/appearance';

export function appearanceStaffApi(request: Request) {
  return {
    getAppearance: () => request(base, Appearance),
    putAppearanceTheme: (input: PutThemeInput) =>
      request(`${base}/theme`, Appearance, { method: 'PUT', body: input }),
    putAppearanceImage: (slot: 'logo' | 'cover', input: ConfirmImageInput) =>
      request(`${base}/${slot}`, Appearance, { method: 'PUT', body: input }),
    deleteAppearanceImage: (slot: 'logo' | 'cover') =>
      request(`${base}/${slot}`, Appearance, { method: 'DELETE' }),
    requestImageUpload: (input: ImageUploadRequest) =>
      request('/staff/images/uploads', ImageUploadTicket, { method: 'POST', body: input }),
  };
}
