// Envio direto da imagem (decisão 117): ticket da API e POST na URL assinada.
import { api } from '../boot/api';
import { ImagePrepError } from './prepare-image';

export const UPLOAD_ERROR_MESSAGE = 'Não foi possível enviar a imagem. Tente de novo.';

export type UploadDeps = { fetch?: typeof fetch };

/**
 * Devolve a chave temporária. Esta é a única chamada do admin fora do api-client:
 * vai para outra origem (o bucket) e a resposta não é JSON.
 */
export async function uploadImage(blob: Blob, deps: UploadDeps = {}): Promise<string> {
  const send = deps.fetch ?? globalThis.fetch.bind(globalThis);
  const ticket = await api.requestImageUpload({ contentType: blob.type as 'image/webp' });
  // O S3 exige o arquivo por último; os campos seguem a ordem do ticket.
  const form = new FormData();
  for (const [name, value] of Object.entries(ticket.fields)) form.append(name, value);
  form.append('file', blob);
  let response: Response;
  try {
    // Sem Content-Type: o navegador põe o boundary.
    response = await send(ticket.url, { method: 'POST', body: form });
  } catch {
    throw new ImagePrepError(UPLOAD_ERROR_MESSAGE);
  }
  if (!response.ok) throw new ImagePrepError(UPLOAD_ERROR_MESSAGE);
  return ticket.key;
}
