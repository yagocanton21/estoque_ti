import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import axios from 'axios';
import { mensagemDeErro } from '../licencas/types';
import { descreverContrato, tituloDaFatura, type LinhaLancamento } from './types';
import '../estoque/FormEstoque.css';

interface Arquivo { nome: string; tamanho: number }

/** PDFs do contrato de uma máquina: abrir, anexar e remover. */
function Pdfs({ impressoraId }: { impressoraId: number }) {
  const [arquivos, setArquivos] = useState<Arquivo[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const base = `/api/impressoras/${impressoraId}/contratos`;

  const carregar = useCallback(async () => {
    try {
      setArquivos((await axios.get<Arquivo[]>(base)).data);
    } catch (error) {
      setErro(mensagemDeErro(error, 'Não foi possível listar os PDFs.'));
    }
  }, [base]);

  useEffect(() => { carregar(); }, [carregar]);

  // a rota exige login, então o PDF vem pelo axios
  const buscar = async (nome: string) =>
    (await axios.get<Blob>(`${base}/${encodeURIComponent(nome)}`, { responseType: 'blob' })).data;

  const abrir = async (nome: string) => {
    try {
      window.open(URL.createObjectURL(await buscar(nome)), '_blank');
    } catch (error) {
      setErro(mensagemDeErro(error, 'Não foi possível abrir o PDF.'));
    }
  };

  const baixar = async (nome: string) => {
    try {
      const endereco = URL.createObjectURL(await buscar(nome));
      const link = document.createElement('a');
      link.href = endereco;
      link.download = nome;
      link.click();
      URL.revokeObjectURL(endereco);
    } catch (error) {
      setErro(mensagemDeErro(error, 'Não foi possível baixar o PDF.'));
    }
  };

  const enviar = async (evento: ChangeEvent<HTMLInputElement>) => {
    const arquivo = evento.target.files?.[0];
    evento.target.value = '';
    if (!arquivo) return;
    const dados = new FormData();
    dados.append('arquivo', arquivo);
    try {
      await axios.post(base, dados);
      setErro(null);
      await carregar();
    } catch (error) {
      setErro(mensagemDeErro(error, 'Não foi possível enviar o PDF.'));
    }
  };

  const remover = async (nome: string) => {
    if (!window.confirm(`Remover "${nome}"?`)) return;
    try {
      await axios.delete(`${base}/${encodeURIComponent(nome)}`);
      await carregar();
    } catch (error) {
      setErro(mensagemDeErro(error, 'Não foi possível remover o PDF.'));
    }
  };

  return (
    <div className="impressoras-pdfs">
      <h4>Documentos</h4>
      {arquivos.map((arquivo) => (
        <div key={arquivo.nome} className="impressoras-pdf">
          <div className="impressoras-pdf-nome">
            <strong>{arquivo.nome.replace(/\.pdf$/i, '')}</strong>
            <small>{(arquivo.tamanho / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} KB</small>
          </div>
          <button type="button" className="btn btn-outline" onClick={() => abrir(arquivo.nome)}>Abrir</button>
          <button type="button" className="btn btn-primary" onClick={() => baixar(arquivo.nome)}>Baixar</button>
          <button type="button" className="impressoras-link impressoras-apagar" onClick={() => remover(arquivo.nome)}>remover</button>
        </div>
      ))}
      {!arquivos.length && <p className="impressoras-contrato">Nenhum PDF anexado.</p>}
      <label className="btn btn-outline impressoras-anexar">
        + Anexar PDF
        <input type="file" accept="application/pdf,.pdf" hidden onChange={enviar} />
      </label>
      {erro && <p className="impressoras-alerta" role="alert">{erro}</p>}
    </div>
  );
}

/** Explica como o contrato de cada máquina da fatura cobra. */
export function ModalContrato({ grupo, onClose }: { grupo: LinhaLancamento[]; onClose: () => void }) {
  useEffect(() => {
    const fecharComEsc = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', fecharComEsc);
    return () => document.removeEventListener('keydown', fecharComEsc);
  }, [onClose]);

  return (
    <div className="modal-backdrop">
      <section className="edit-modal impressoras-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-contrato">
        <div className="edit-modal-header">
          <h2 id="titulo-contrato">Contrato · {tituloDaFatura(grupo)}</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar">×</button>
        </div>
        <div className="impressoras-form">
          {grupo.map((linha) => (
            <div key={linha.impressora_id}>
              {grupo.length > 1 && <h3 className="impressoras-maquina">{linha.nome}</h3>}
              <p className="impressoras-contrato">
                {linha.contrato ? `Contrato ${linha.contrato}` : 'Sem número de contrato'}
                {linha.vencimento ? ` · vence em ${new Date(`${linha.vencimento}T00:00`).toLocaleDateString('pt-BR')}` : ''}
              </p>
              {descreverContrato(linha).map((frase) => <p key={frase} className="impressoras-contrato">{frase}</p>)}
              {linha.observacao && <p className="impressoras-contrato">{linha.observacao}</p>}
              <Pdfs impressoraId={linha.impressora_id} />
            </div>
          ))}
          <div className="impressoras-acoes">
            <button type="button" className="btn btn-primary" onClick={onClose}>Fechar</button>
          </div>
        </div>
      </section>
    </div>
  );
}
