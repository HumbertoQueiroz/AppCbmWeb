import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Carrega dados e (opcionalmente) atualiza a cada `interval` ms, pausando
 * quando a aba está oculta e recarregando ao voltar. Mantém o último resultado
 * durante as atualizações para a tela não piscar.
 *
 * - `enabled: false` não consulta a API (ex.: filtro com data inválida).
 * - `stale` é verdadeiro quando `data` vem de uma consulta anterior (os `deps` mudaram
 *   e a nova ainda não deu certo): a tela não deve mostrá-lo como resultado da nova busca.
 */
export function useFetch(loader, deps, { interval = 0, onData, enabled = true } = {}) {
  const depsKey = JSON.stringify(deps);
  const [state, setState] = useState({ data: null, error: null, loading: enabled, updatedAt: null, dataKey: null });
  const loaderRef = useRef(loader);
  const onDataRef = useRef(onData);
  const keyRef = useRef(depsKey);
  const enabledRef = useRef(enabled);
  loaderRef.current = loader;
  onDataRef.current = onData;
  keyRef.current = depsKey;
  enabledRef.current = enabled;

  const run = useCallback(async (signal) => {
    const startedKey = keyRef.current;
    try {
      const data = await loaderRef.current(signal);
      if (signal && signal.aborted) return;
      setState({ data, error: null, loading: false, updatedAt: new Date(), dataKey: startedKey });
      if (onDataRef.current) onDataRef.current(data);
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      setState((previous) => ({ ...previous, error, loading: false }));
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setState((previous) => ({ ...previous, loading: false, error: null }));
      return undefined;
    }
    const controller = new AbortController();
    setState((previous) => ({ ...previous, loading: previous.data === null, error: null }));
    run(controller.signal);

    let timer = null;
    if (interval > 0) {
      timer = setInterval(() => {
        if (document.visibilityState === 'visible') run(controller.signal);
      }, interval);
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible' && interval > 0) run(controller.signal);
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      controller.abort();
      if (timer) clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, interval, enabled, run]);

  const reload = useCallback(() => (enabledRef.current ? run(undefined) : Promise.resolve()), [run]);
  const { dataKey, ...visible } = state;
  return { ...visible, stale: state.data !== null && dataKey !== depsKey, reload };
}
