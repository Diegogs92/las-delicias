const LISTA_ESPERA_EVENT = 'lista-espera-refresh';

export const emitListaEsperaRefresh = () => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(LISTA_ESPERA_EVENT));
};

export const subscribeListaEsperaRefresh = (handler: () => void) => {
  if (typeof window === 'undefined') {
    return () => {};
  }

  window.addEventListener(LISTA_ESPERA_EVENT, handler);
  return () => window.removeEventListener(LISTA_ESPERA_EVENT, handler);
};
