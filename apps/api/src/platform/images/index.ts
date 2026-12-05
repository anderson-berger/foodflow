// API pública do armazenamento de imagens: os módulos importam só daqui.
export { confirmUpload, IMAGE_CACHE_CONTROL } from './confirm-upload.js';
export { appendImageDiscarded } from './image-discarded.js';
export type { ImageContentType, ImageStorage } from './image-storage.js';
export { finalKey, imageUrl, incomingKey } from './keys.js';
