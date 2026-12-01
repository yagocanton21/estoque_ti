/**
 * Impede que a roda do mouse altere campos numéricos (quantidades, preços).
 * O campo perde o foco antes de o navegador aplicar o passo; a página rola normalmente.
 */
export function travarScrollNumerico(): void {
  document.addEventListener(
    'wheel',
    (evento) => {
      const campo = evento.target;
      if (campo instanceof HTMLInputElement && campo.type === 'number' && campo === document.activeElement) {
        campo.blur();
      }
    },
    { capture: true, passive: true },
  );
}
