// Veio de modules/products/tone.ts (cardápio antigo, removido na spec 013).
// O tom da foto de reserva de uma categoria: a categoria não diz o que é, então o tom gira
// entre bebida, doce e pizza (provisório). Usado pelo card da lista e pela camada do produto.
export const PHOTO_TONES = ['drink', 'sweet', 'pizza'] as const;
export type PhotoTone = (typeof PHOTO_TONES)[number];

export const toneOfCategory = (index: number): PhotoTone =>
  PHOTO_TONES[index % PHOTO_TONES.length] ?? 'pizza';
