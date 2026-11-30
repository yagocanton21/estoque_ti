import { useCallback, useEffect, useSyncExternalStore } from 'react';

function assinar(aoMudar: () => void) {
  window.addEventListener('hashchange', aoMudar);
  return () => window.removeEventListener('hashchange', aoMudar);
}

const lerHash = () => window.location.hash.replace(/^#\/?/, '');

/**
 * Tela atual guardada no endereço (#/compras): recarregar mantém a tela
 * e os botões de voltar e avançar do navegador funcionam.
 */
export function useAbaNaUrl<T extends string>(abas: readonly T[], padrao: T): [T, (aba: T) => void] {
  const hash = useSyncExternalStore(assinar, lerHash);
  const atual = abas.find((aba) => aba === hash) ?? padrao;

  const irPara = useCallback((aba: T) => {
    window.location.hash = `/${aba}`;
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [atual]);

  return [atual, irPara];
}
