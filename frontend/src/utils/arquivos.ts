import axios from 'axios';

/**
 * Downloads autenticados: o token vai no header (interceptor do axios), nunca na URL.
 */
async function obterBlob(url: string): Promise<string> {
  const resposta = await axios.get<Blob>(url, { responseType: 'blob' });
  return URL.createObjectURL(resposta.data);
}

export async function abrirArquivo(url: string): Promise<void> {
  const enderecoBlob = await obterBlob(url);
  window.open(enderecoBlob, '_blank');
  window.setTimeout(() => URL.revokeObjectURL(enderecoBlob), 60_000);
}

export async function baixarArquivo(url: string, nomeArquivo: string): Promise<void> {
  const enderecoBlob = await obterBlob(url);
  const link = document.createElement('a');
  link.href = enderecoBlob;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(enderecoBlob), 60_000);
}
