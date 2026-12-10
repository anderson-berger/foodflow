// Data e hora como o operador lê: dia/mês/ano e hora, no fuso do navegador.
export const formatDateTime = (iso: string): string =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
