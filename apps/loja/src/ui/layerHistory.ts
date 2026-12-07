// O voltar do navegador fecha a camada aberta (spec 003, seção 8).

/** Ao abrir: empilha uma entrada no histórico. Devolve a função que a desfaz ao fechar. */
export function pushLayerEntry(onBack: () => void): () => void {
  // A cópia do state mantém as chaves do vue-router; a URL não muda.
  history.pushState({ ...(history.state as object | null), ffLayer: true }, '');

  function onPopState() {
    if ((history.state as { ffLayer?: boolean } | null)?.ffLayer === true) return;
    window.removeEventListener('popstate', onPopState);
    onBack();
  }
  window.addEventListener('popstate', onPopState);

  return () => {
    // O ouvinte sai antes do back(), para ele não fechar outra camada.
    window.removeEventListener('popstate', onPopState);
    if ((history.state as { ffLayer?: boolean } | null)?.ffLayer === true) history.back();
  };
}
