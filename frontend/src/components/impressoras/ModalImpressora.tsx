import { useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import { mensagemDeErro } from '../licencas/types';
import { converterMoeda } from '../orcamento/types';
import { formatarMoeda } from '../../utils/formatters';
import { descreverMes, mesAtual, type DadosImpressora, type DadosPreco, type Impressora, type Preco } from './types';
import '../estoque/FormEstoque.css';

interface ModalImpressoraProps {
  /** Sem impressora: cadastro novo. */
  impressora: Impressora | null;
  onClose: () => void;
  /** Um preço foi removido: recarrega sem fechar. */
  onAlterada: () => void;
  onSalva: (nome: string) => void;
}

const decimal = (valor: number | undefined) =>
  valor === undefined ? '' : valor.toLocaleString('pt-BR', { maximumFractionDigits: 5 });
const numero = (texto: string) => (texto.trim() ? converterMoeda(texto) : 0);
// franquias e contadores são inteiros: o ponto é separador de milhar
const paginas = (texto: string) => (texto.trim() ? Number(texto.replace(/[.\s]/g, '')) : null);

function textosDoPreco(preco: Preco | undefined) {
  return {
    inicio: preco?.inicio ?? mesAtual(),
    mensalidade: decimal(preco?.mensalidade),
    franquia_pb: decimal(preco?.franquia_pb),
    preco_pb: decimal(preco?.preco_pb),
    franquia_color: decimal(preco?.franquia_color),
    preco_color: decimal(preco?.preco_color),
  };
}

export function ModalImpressora({ impressora, onClose, onAlterada, onSalva }: ModalImpressoraProps) {
  const ultimo = impressora?.precos[impressora.precos.length - 1];
  const [dados, setDados] = useState({
    nome: impressora?.nome ?? '',
    setor: impressora?.setor ?? '',
    contrato: impressora?.contrato ?? '',
    vencimento: impressora?.vencimento ?? '',
    impostos: decimal(impressora?.impostos_percentual ?? 0),
    observacao: impressora?.observacao ?? '',
  });
  const [colorida, setColorida] = useState(impressora?.colorida ?? false);
  const [ativa, setAtiva] = useState(impressora?.ativa ?? true);
  const [compartilhada, setCompartilhada] = useState(impressora?.franquia_compartilhada ?? false);
  const [preco, setPreco] = useState(() => textosDoPreco(ultimo));
  const [inicialPb, setInicialPb] = useState('');
  const [inicialColor, setInicialColor] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const fecharComEsc = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', fecharComEsc);
    return () => document.removeEventListener('keydown', fecharComEsc);
  }, [onClose]);

  const salvar = async (evento: FormEvent) => {
    evento.preventDefault();
    const corpo: DadosImpressora = {
      nome: dados.nome,
      setor: dados.setor,
      contrato: dados.contrato || null,
      vencimento: dados.vencimento || null,
      colorida,
      impostos_percentual: numero(dados.impostos),
      ativa,
      franquia_compartilhada: compartilhada,
      observacao: dados.observacao || null,
    };
    const novoPreco: DadosPreco = {
      inicio: preco.inicio,
      mensalidade: numero(preco.mensalidade),
      franquia_pb: paginas(preco.franquia_pb) ?? 0,
      preco_pb: numero(preco.preco_pb),
      franquia_color: colorida ? paginas(preco.franquia_color) ?? 0 : 0,
      preco_color: colorida ? numero(preco.preco_color) : 0,
    };
    const iniciais = { contador_inicial_pb: paginas(inicialPb), contador_inicial_color: paginas(inicialColor) };
    const numeros = [corpo.impostos_percentual, ...Object.values(novoPreco), ...Object.values(iniciais)];
    if (numeros.some((valor) => Number.isNaN(valor))) {
      setErro('Há um número digitado errado.');
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      if (impressora) {
        await axios.put(`/api/impressoras/${impressora.id}`, corpo);
        if (JSON.stringify(textosDoPreco(ultimo)) !== JSON.stringify(preco)) {
          await axios.put(`/api/impressoras/${impressora.id}/precos`, novoPreco);
        }
      } else {
        await axios.post('/api/impressoras/', { ...corpo, preco: novoPreco, ...iniciais });
      }
      onSalva(corpo.nome);
    } catch (error) {
      setErro(mensagemDeErro(error, 'Não foi possível salvar a impressora.'));
      setSalvando(false);
    }
  };

  const removerPreco = async (alvo: Preco) => {
    if (!impressora) return;
    if (!window.confirm(`Remover o preço que vale desde ${descreverMes(alvo.inicio)}? Os meses são recalculados.`)) return;
    try {
      await axios.delete(`/api/impressoras/${impressora.id}/precos/${alvo.id}`);
      setPreco(textosDoPreco([...impressora.precos].reverse().find((p) => p.id !== alvo.id)));
      onAlterada();
    } catch (error) {
      setErro(mensagemDeErro(error, 'Não foi possível remover o preço.'));
    }
  };

  const campo = (chave: keyof typeof dados, rotulo: string, extra: object = {}) => (
    <label className="form-field">
      <span>{rotulo}</span>
      <input value={dados[chave]} onChange={(e) => setDados({ ...dados, [chave]: e.target.value })} {...extra} />
    </label>
  );
  const campoPreco = (chave: keyof typeof preco, rotulo: string, extra: object = {}) => (
    <label className="form-field">
      <span>{rotulo}</span>
      <input
        inputMode="decimal"
        value={preco[chave]}
        onChange={(e) => setPreco({ ...preco, [chave]: e.target.value })}
        {...extra}
      />
    </label>
  );

  return (
    <div className="modal-backdrop">
      <section className="edit-modal impressoras-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-impressora">
        <div className="edit-modal-header">
          <h2 id="titulo-impressora">{impressora ? 'Editar impressora' : 'Nova impressora'}</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar">×</button>
        </div>

        <form className="impressoras-form" onSubmit={salvar}>
          <div className="estoque-linha">
            {campo('nome', 'Nome / modelo', { required: true, autoFocus: true })}
            {campo('setor', 'Setor', { required: true })}
          </div>
          <div className="estoque-linha">
            {campo('contrato', 'Contrato')}
            {campo('vencimento', 'Vencimento', { type: 'date' })}
            {campo('impostos', 'Impostos retidos (%)', { inputMode: 'decimal' })}
          </div>
          <label className="impressoras-marcar">
            <input type="checkbox" checked={colorida} onChange={(e) => setColorida(e.target.checked)} />
            Impressora colorida
          </label>
          <label className="impressoras-marcar">
            <input type="checkbox" checked={compartilhada} onChange={(e) => setCompartilhada(e.target.checked)} />
            Vem na mesma fatura das outras do contrato, com a franquia somada
          </label>
          {compartilhada && (
            <p className="impressoras-nota">
              Informe a franquia total do contrato em uma impressora só e deixe zero nas outras.
            </p>
          )}
          {impressora && (
            <label className="impressoras-marcar">
              <input type="checkbox" checked={ativa} onChange={(e) => setAtiva(e.target.checked)} />
              Em uso (desmarcada, sai do lançamento e mantém o histórico)
            </label>
          )}

          <fieldset>
            <legend>Preço</legend>
            {impressora && (
              <p className="impressoras-nota">
                Para um reajuste, troque o mês em “Vale a partir de”. Os meses anteriores não mudam.
              </p>
            )}
            <div className="estoque-linha">
              {campoPreco('inicio', 'Vale a partir de', { type: 'month', required: true })}
              {campoPreco('mensalidade', 'Mensalidade (R$)')}
            </div>
            <div className="estoque-linha">
              {campoPreco('franquia_pb', 'Franquia P&B (páginas)')}
              {campoPreco('preco_pb', 'Preço por página P&B (R$)')}
            </div>
            {colorida && (
              <div className="estoque-linha">
                {campoPreco('franquia_color', 'Franquia color (páginas)')}
                {campoPreco('preco_color', 'Preço por página color (R$)')}
              </div>
            )}
            {impressora && impressora.precos.length > 1 && (
              <ul className="impressoras-precos">
                {impressora.precos.map((item) => (
                  <li key={item.id}>
                    <span>
                      Desde {descreverMes(item.inicio)}: {formatarMoeda(item.mensalidade)} · P&B {decimal(item.preco_pb)}
                      {impressora.colorida && ` · color ${decimal(item.preco_color)}`}
                    </span>
                    <button type="button" className="impressoras-link" onClick={() => removerPreco(item)}>remover</button>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>

          {!impressora && (
            <div className="estoque-linha">
              <label className="form-field">
                <span>Contador P&B atual</span>
                <input inputMode="numeric" value={inicialPb} onChange={(e) => setInicialPb(e.target.value)} />
              </label>
              {colorida && (
                <label className="form-field">
                  <span>Contador color atual</span>
                  <input inputMode="numeric" value={inicialColor} onChange={(e) => setInicialColor(e.target.value)} />
                </label>
              )}
            </div>
          )}

          <label className="form-field">
            <span>Observação</span>
            <textarea
              rows={2}
              value={dados.observacao}
              onChange={(e) => setDados({ ...dados, observacao: e.target.value })}
            />
          </label>

          {erro && <p className="impressoras-alerta" role="alert">{erro}</p>}

          <div className="impressoras-acoes">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={salvando}>
              {salvando ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
