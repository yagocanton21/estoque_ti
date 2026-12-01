import { useState } from 'react';
import { formatarUrlFoto } from './utils';

/** Foto do produto na coluna lateral; mostra um aviso quando não há foto ou o link falha. */
export function FotoProduto({ url, nome }: { url?: string | null; nome: string }) {
  const [urlComErro, setUrlComErro] = useState<string | null>(null);
  const endereco = formatarUrlFoto(url?.trim());

  if (!endereco || urlComErro === endereco) {
    return <div className="estoque-foto estoque-foto-vazia">{endereco ? 'Imagem inacessível' : 'Sem foto'}</div>;
  }

  return (
    <img
      className="estoque-foto"
      src={endereco}
      alt={nome}
      referrerPolicy="no-referrer"
      onError={() => setUrlComErro(endereco)}
    />
  );
}
