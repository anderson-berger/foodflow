import L from 'leaflet';

// O Geoman lê o `L` global ao ser carregado; publicamos o Leaflet antes dele.
(globalThis as typeof globalThis & { L?: typeof L }).L = L;

export { L };
