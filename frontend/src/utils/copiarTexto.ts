// navigator.clipboard só existe em HTTPS ou localhost. Na rede interna o sistema
// é aberto por HTTP, então é preciso copiar por um campo temporário.
export async function copiarTexto(texto: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch {
      // segue para o método alternativo
    }
  }

  const focoAnterior = document.activeElement as HTMLElement | null;
  const campo = document.createElement('textarea');
  campo.value = texto;
  campo.setAttribute('readonly', '');
  campo.style.position = 'fixed';
  campo.style.opacity = '0';
  // Junto do elemento em foco para não ser barrado pelo foco preso de um modal.
  (focoAnterior?.parentElement ?? document.body).appendChild(campo);
  campo.select();
  try {
    return document.execCommand('copy');
  } finally {
    campo.remove();
    focoAnterior?.focus();
  }
}
