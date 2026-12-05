// Corte central da imagem (spec 007, V8).
import { IMAGE_SIZES, type ImageKind } from '@foodflow/contracts';

export type CropRect = { x: number; y: number; width: number; height: number };

/** Largura ÷ altura do tamanho final de cada tipo de imagem. */
export const aspectOf = (kind: ImageKind): number =>
  IMAGE_SIZES[kind].width / IMAGE_SIZES[kind].height;

/** O maior retângulo com a proporção pedida, no centro. */
export function cropRect(width: number, height: number, aspect: number): CropRect {
  const cropWidth = Math.min(width, Math.round(height * aspect));
  const cropHeight = Math.min(height, Math.round(width / aspect));
  return {
    x: Math.floor((width - cropWidth) / 2),
    y: Math.floor((height - cropHeight) / 2),
    width: cropWidth,
    height: cropHeight,
  };
}
