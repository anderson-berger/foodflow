// Prepara a imagem no navegador: corta, reduz e recodifica (decisão 118).
import { IMAGE_MAX_BYTES, IMAGE_SIZES, type ImageKind } from '@foodflow/contracts';
import { aspectOf, cropRect } from './crop';

export const INPUT_MAX_BYTES = 15 * 1024 * 1024;

export class ImagePrepError extends Error {
  override name = 'ImagePrepError';
}

export function checkInputFile(file: Pick<File, 'size'>): void {
  if (file.size > INPUT_MAX_BYTES) {
    throw new ImagePrepError('A imagem passa de 15 MB. Envie uma menor.');
  }
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

async function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const webp = await toBlob(canvas, 'image/webp', quality);
  if (webp && webp.type === 'image/webp') return webp;
  // O navegador não sabe WebP (Safari antigo): cai para JPEG.
  const jpeg = await toBlob(canvas, 'image/jpeg', quality);
  if (!jpeg) throw new ImagePrepError('Não foi possível reduzir esta imagem. Tente outra.');
  return jpeg;
}

export async function prepareImage(file: File, kind: ImageKind): Promise<Blob> {
  checkInputFile(file);
  let bitmap: ImageBitmap;
  try {
    // 'from-image' endireita a foto de celular em pé.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new ImagePrepError('Este formato não abre neste navegador. Envie JPG ou PNG.');
  }
  try {
    const size = IMAGE_SIZES[kind];
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const crop = cropRect(bitmap.width, bitmap.height, aspectOf(kind));
    canvas
      .getContext('2d')!
      .drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, size.width, size.height);
    let blob = await encode(canvas, 0.85);
    if (blob.size > IMAGE_MAX_BYTES) blob = await encode(canvas, 0.7);
    if (blob.size > IMAGE_MAX_BYTES) {
      throw new ImagePrepError('Não foi possível reduzir esta imagem. Tente outra.');
    }
    return blob;
  } finally {
    bitmap.close();
  }
}
