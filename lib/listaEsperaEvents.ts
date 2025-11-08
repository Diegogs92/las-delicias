const LISTA_ESPERA_EVENT = 'lista-espera-refresh';

export type ListaEsperaEventSource = 'manual' | 'realtime';

export const emitListaEsperaRefresh = (source: ListaEsperaEventSource = 'manual') => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(LISTA_ESPERA_EVENT, { detail: { source } }));
};

export const subscribeListaEsperaRefresh = (handler: (source: ListaEsperaEventSource) => void) => {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const listener = (event: Event) => {
    const customEvent = event as CustomEvent<{ source?: ListaEsperaEventSource }>;
    handler(customEvent.detail?.source ?? 'manual');
  };

  window.addEventListener(LISTA_ESPERA_EVENT, listener);
  return () => window.removeEventListener(LISTA_ESPERA_EVENT, listener);
};
