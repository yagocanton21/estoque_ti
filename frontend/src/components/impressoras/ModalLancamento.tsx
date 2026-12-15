import { useCallback, useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import { mensagemDeErro } from '../licencas/types';
import { converterMoeda } from '../orcamento/types';
import { formatarNumero } from '../../utils/formatters';
import { descreverMes, lancada, tituloDaFatura, type Leitura, type LinhaLancamento } from './types';
import '../estoque/FormEstoque.css';

type Campo = 'contador_pb' | 'contador_color' | 'desconto_pb' | 'desconto_color' | 'mensalidade_ajustada';
type Rascunho = Record<Campo, string>;
type Cor = 'pb' | 'color';
/** Da fatura inteira: ficam gravados na primeira impressora do grupo. */
type DaFatura = { valor_fatura: string; extras: string };

const emReais = (valor: number) => valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 });

function rascunhoDe({ leitura }: LinhaLancamento): Rascunho {
  const texto = (valor: number | null | undefined) => (valor === null || valor === undefined ? '' : String(valor));
  const ajustada = leitura?.mensalidade_ajustada;
  return {
    contador_pb: texto(leitura?.contador_pb),
    contador_color: texto(leitura?.contador_color),
    desconto_pb: leitura?.desconto_pb ? String(leitura.desconto_pb) : '',
    desconto_color: leitura?.desconto_color ? String(leitura.desconto_color) : '',
    mensalidade_ajustada: ajustada === null || ajustada === undefined ? '' : emReais(ajustada),
  };
}

function daFatura(grupo: LinhaLancamento[]): DaFatura {
  const extras = grupo.reduce((soma, linha) => soma + (linha.leitura?.extras ?? 0), 0);
  const fatura = grupo.flatMap((linha) => linha.leitura?.valor_fatura ?? []);
  return {
    valor_fatura: fatura.length ? emReais(fatura.reduce((soma, valor) => soma + valor, 0)) : '',
    extras: extras ? emReais(extras) : '',
  };
}

/** Contadores aceitam "1.234"; devolve NaN quando não é número inteiro. */
function inteiro(texto: string): number | null {
  const limpo = texto.replace(/[.\s]/g, '');
  if (!limpo) return null;
  return /^\d+$/.test(limpo) ? Number(limpo) : NaN;
}

const reais = (texto: string) => (texto.trim() ? converterMoeda(texto) : null);

function montarLeitura(rascunho: Rascunho, fatura: DaFatura | null, observacao: string | null): Leitura | null {
  const leitura: Leitura = {
    contador_pb: inteiro(rascunho.contador_pb),
    contador_color: inteiro(rascunho.contador_color),
    desconto_pb: inteiro(rascunho.desconto_pb) ?? 0,
    desconto_color: inteiro(rascunho.desconto_color) ?? 0,
    mensalidade_ajustada: reais(rascunho.mensalidade_ajustada),
    extras: fatura ? reais(fatura.extras) ?? 0 : 0,
    valor_fatura: fatura ? reais(fatura.valor_fatura) : null,
    observacao,
  };
  return Object.values(leitura).some((valor) => Number.isNaN(valor)) ? null : leitura;
}

interface ModalLancamentoProps {
  /** Impressoras da fatura (uma só, ou as que dividem a franquia). */
  grupo: LinhaLancamento[];
  mes: string;
  onClose: () => void;
  /** Lançamento salvo ou apagado: recarrega o mês. */
  onAlterado: () => Promise<void>;
}

export function ModalLancamento({ grupo, mes, onClose, onAlterado }: ModalLancamentoProps) {
  const [rascunhos, setRascunhos] = useState(() => grupo.map(rascunhoDe));
  const [fatura, setFatura] = useState(() => daFatura(grupo));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const originais = grupo.map(rascunhoDe);
  const alterado = JSON.stringify([originais, daFatura(grupo)]) !== JSON.stringify([rascunhos, fatura]);
  const salvo = lancada(grupo);
  const url = (linha: LinhaLancamento) => `/api/impressoras/${linha.impressora_id}/leituras/${mes}`;

  const fechar = useCallback(() => {
    if (alterado && !window.confirm('Há valores não salvos. Fechar mesmo assim?')) return;
    onClose();
  }, [alterado, onClose]);

  useEffect(() => {
    const fecharComEsc = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') fechar();
    };
    document.addEventListener('keydown', fecharComEsc);
    return () => document.removeEventListener('keydown', fecharComEsc);
  }, [fechar]);

  const salvar = async (evento: FormEvent) => {
    evento.preventDefault();
    const leituras = grupo.map((linha, i) =>
      montarLeitura(rascunhos[i], i === 0 ? fatura : null, linha.leitura?.observacao ?? null));
    if (leituras.some((leitura) => !leitura)) {
      setErro('Há um número digitado errado.');
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      for (const [i, linha] of grupo.entries()) {
        await axios.put(url(linha), leituras[i]);
      }
      await onAlterado();
    } catch (error) {
      setErro(mensagemDeErro(error, 'Não foi possível salvar.'));
      await onAlterado();
    } finally {
      setSalvando(false);
    }
  };

  const apagar = async () => {
    if (!window.confirm(`Apagar o lançamento de ${tituloDaFatura(grupo)} em ${descreverMes(mes)}?`)) return;
    try {
      for (const linha of grupo) {
        if (linha.leitura) await axios.delete(url(linha));
      }
      await onAlterado();
      onClose();
    } catch (error) {
      setErro(mensagemDeErro(error, 'Não foi possível apagar o lançamento.'));
    }
  };

  const entrada = (rotulo: string, valor: string, mudar: (valor: string) => void, dica = '', extra: object = {}) => (
    <label className="form-field">
      <span>{rotulo}</span>
      <input inputMode="decimal" value={valor} placeholder={dica} onChange={(e) => mudar(e.target.value)} {...extra} />
    </label>
  );
  const campo = (i: number, nome: Campo, rotulo: string, dica = '', extra: object = {}) =>
    entrada(rotulo, rascunhos[i][nome], (valor) =>
      setRascunhos(rascunhos.map((r, j) => (j === i ? { ...r, [nome]: valor } : r))), dica, extra);

  const contador = (linha: LinhaLancamento, i: number, cor: Cor) => {
    const anterior = linha[`anterior_${cor}`];
    const atual = inteiro(rascunhos[i][`contador_${cor}`]);
    let ajuda = anterior === null ? 'Sem contador do mês anterior' : `Mês anterior estava em ${formatarNumero(anterior)}`;
    if (anterior !== null && atual !== null && !Number.isNaN(atual)) {
      const paginas = atual - anterior - (inteiro(rascunhos[i][`desconto_${cor}`]) || 0);
      ajuda += atual < anterior ? ' · menor que o do mês anterior, confira' : ` → ${formatarNumero(Math.max(0, paginas))} páginas impressas neste mês`;
    }
    return (
      <div>
        {campo(i, `contador_${cor}`, cor === 'pb' ? 'Contador P&B' : 'Contador color', '', { autoFocus: i === 0 && cor === 'pb' })}
        <small className="impressoras-ajuda">{ajuda}</small>
      </div>
    );
  };

  return (
    <div className="modal-backdrop">
      <section className="edit-modal impressoras-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-lancamento">
        <div className="edit-modal-header">
          <h2 id="titulo-lancamento">{tituloDaFatura(grupo)} · {descreverMes(mes)}</h2>
          <button type="button" className="modal-close" onClick={fechar} aria-label="Fechar">×</button>
        </div>

        <form className="impressoras-form" onSubmit={salvar}>
          {grupo.map((linha, i) => (
            <div key={linha.impressora_id}>
              {grupo.length > 1 && <h3 className="impressoras-maquina">{linha.nome}</h3>}
              <div className="estoque-linha">
                {contador(linha, i, 'pb')}
                {linha.colorida && contador(linha, i, 'color')}
              </div>
            </div>
          ))}
          {entrada('Quanto veio na fatura (R$)', fatura.valor_fatura, (valor) => setFatura({ ...fatura, valor_fatura: valor }))}

          {erro && <p className="impressoras-alerta" role="alert">{erro}</p>}

          <div className="impressoras-acoes">
            {salvo && (
              <button type="button" className="impressoras-link impressoras-apagar" onClick={apagar}>
                apagar lançamento
              </button>
            )}
            <button type="button" className="btn btn-outline" onClick={fechar}>Fechar</button>
            <button type="submit" className="btn btn-primary" disabled={salvando || (!alterado && salvo)}>
              {salvando ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
