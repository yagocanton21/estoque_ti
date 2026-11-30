import { useEffect, useState } from 'react';
import axios from 'axios';
import { FormDadosPdf } from './FormDadosPdf';
import { gerarESalvarPdfOrcamento } from './geradorPdfOrcamento';
import {
  DADOS_PDF_PADRAO,
  converterMoeda,
  formatarMoeda,
  normalizarUrl,
  type ItemParaOrcamento,
} from './types';
import './ModalOrcamento.css';
import './ModalNovaCotacao.css';

interface ModalNovaCotacaoProps {
  /** Pedido que já está na lista e ainda não tem cotação. Sem ele, cria um pedido novo. */
  item?: ItemParaOrcamento | null;
  onClose: () => void;
  onSalvo: (tipo: 'success' | 'error', mensagem: string) => void;
}

const COTACAO_VAZIA = { fornecedor: '', preco: '', frete: '', link: '' };
type Campos = typeof COTACAO_VAZIA;

const estaPreenchida = (c: Campos) => Object.values(c).some((valor) => valor.trim());

export function ModalNovaCotacao({ item = null, onClose, onSalvo }: ModalNovaCotacaoProps) {
  const [nome, setNome] = useState(item?.nome ?? '');
  const [itemId, setItemId] = useState<number | null>(item?.item_id ?? null);
  const [quantidade, setQuantidade] = useState(item?.quantidade ?? 1);
  const [cotacoes, setCotacoes] = useState<Campos[]>(() => [COTACAO_VAZIA, COTACAO_VAZIA, COTACAO_VAZIA]);
  // null = a menor cotação é a vencedora
  const [escolhida, setEscolhida] = useState<number | null>(null);
  const [dadosPdf, setDadosPdf] = useState(DADOS_PDF_PADRAO);
  const [sugestoes, setSugestoes] = useState<{ id: number; nome: string }[]>([]);
  const [mostrarSugestoes, setMostrarSugestoes] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Sugestões de produtos do estoque
  useEffect(() => {
    const texto = nome.trim().replace(/\s+/g, ' ');
    if (item || itemId || !texto) return;

    let ativo = true;
    const timer = window.setTimeout(async () => {
      try {
        const res = await axios.get('/api/itens/buscar', { params: { q: texto, limit: 5 } });
        if (ativo) setSugestoes(res.data);
      } catch (err) {
        console.error('Erro ao buscar sugestões', err);
      }
    }, 300);

    return () => {
      ativo = false;
      window.clearTimeout(timer);
    };
  }, [nome, item, itemId]);

  const totais = cotacoes.map((c) => {
    const preco = converterMoeda(c.preco);
    const frete = c.frete.trim() ? converterMoeda(c.frete) : 0;
    return preco > 0 && frete >= 0 ? preco * quantidade + frete : null;
  });
  const menorIndice = totais.reduce<number | null>(
    (menor, total, indice) =>
      total !== null && (menor === null || total < (totais[menor] as number)) ? indice : menor,
    null,
  );
  const vencedora = escolhida !== null && totais[escolhida] !== null ? escolhida : menorIndice;

  const alterarCotacao = (indice: number, campo: keyof Campos, valor: string) => {
    setCotacoes((atuais) => atuais.map((c, i) => (i === indice ? { ...c, [campo]: valor } : c)));
  };

  const fechar = () => {
    if (salvando) return;
    if (cotacoes.some(estaPreenchida) && !window.confirm('Descartar a cotação preenchida?')) return;
    onClose();
  };

  const salvar = async (gerarPdf: boolean) => {
    if (nome.trim().length < 2) {
      setErro('Informe o nome do produto.');
      return;
    }
    if (!Number.isInteger(quantidade) || quantidade < 1) {
      setErro('Informe uma quantidade válida.');
      return;
    }
    if (!estaPreenchida(cotacoes[0])) {
      setErro('Preencha pelo menos a cotação 1.');
      return;
    }
    const invalida = cotacoes.findIndex(
      (c, i) => estaPreenchida(c) && (!c.fornecedor.trim() || totais[i] === null),
    );
    if (invalida >= 0) {
      setErro(`Cotação ${invalida + 1}: informe o fornecedor, um preço maior que zero e um frete válido.`);
      return;
    }
    if (gerarPdf && Object.values(dadosPdf).some((valor) => valor.trim().length < 2)) {
      setErro('Preencha todos os dados do PDF.');
      return;
    }

    const orcamentos = cotacoes.flatMap((c, i) =>
      estaPreenchida(c)
        ? [{
            fornecedor: c.fornecedor.trim(),
            preco_unitario: converterMoeda(c.preco),
            frete: c.frete.trim() ? converterMoeda(c.frete) : 0,
            link: normalizarUrl(c.link),
            selecionado: i === vencedora,
          }]
        : [],
    );

    setSalvando(true);
    setErro(null);
    let pedido: ItemParaOrcamento;
    try {
      const res = item
        ? await axios.post<ItemParaOrcamento>(`/api/lista-compras/${item.id}/cotacao`, { quantidade, orcamentos })
        : await axios.post<ItemParaOrcamento>('/api/lista-compras/cotacao', {
            nome: nome.trim().replace(/\s+/g, ' '),
            item_id: itemId,
            quantidade,
            orcamentos,
          });
      pedido = res.data;
    } catch (error) {
      console.error('Erro ao salvar cotação:', error);
      const detalhe = axios.isAxiosError(error) ? error.response?.data?.detail : null;
      setErro(typeof detalhe === 'string' ? detalhe : 'Não foi possível salvar a cotação.');
      setSalvando(false);
      return;
    }

    // a cotação já está salva: uma falha no PDF não pode levar a salvar de novo
    if (gerarPdf) {
      try {
        await gerarESalvarPdfOrcamento({ item: pedido, ...dadosPdf });
      } catch (error) {
        console.error('Erro ao gerar PDF:', error);
        onSalvo('error', `Cotação de “${pedido.nome}” salva, mas o PDF falhou. Gere novamente em “Orçamentos”.`);
        return;
      }
    }
    onSalvo('success', `Cotação de “${pedido.nome}” salva${gerarPdf ? ' e PDF baixado' : ''}.`);
  };

  const alterarDadoPdf = (campo: keyof typeof DADOS_PDF_PADRAO) => (valor: string) =>
    setDadosPdf((atuais) => ({ ...atuais, [campo]: valor }));

  return (
    <div className="modal-backdrop" role="presentation">
      <section
        className="edit-modal budget-modal quote-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quote-modal-title"
      >
        <div className="edit-modal-header">
          <div>
            <span>Lista de compras</span>
            <h2 id="quote-modal-title">{item ? `Cotação: ${item.nome}` : 'Nova cotação'}</h2>
          </div>
          <button className="modal-close" type="button" onClick={fechar} aria-label="Fechar">
            ×
          </button>
        </div>

        <form
          noValidate
          onSubmit={(evento) => {
            evento.preventDefault();
            salvar(false);
          }}
        >
          <div className="quote-product-row">
            {!item && (
              <div className="form-field quote-product-name">
                <label htmlFor="cotacao-produto">Produto</label>
                <input
                  id="cotacao-produto"
                  value={nome}
                  autoFocus
                  autoComplete="off"
                  maxLength={200}
                  placeholder="Ex: Teclado Mecânico"
                  onChange={(e) => {
                    setNome(e.target.value);
                    setItemId(null);
                    setMostrarSugestoes(true);
                    if (!e.target.value.trim()) setSugestoes([]);
                  }}
                  onBlur={() => window.setTimeout(() => setMostrarSugestoes(false), 200)}
                />
                {mostrarSugestoes && !itemId && sugestoes.length > 0 && (
                  <ul className="quote-suggestions">
                    {sugestoes.map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setNome(s.nome);
                            setItemId(s.id);
                            setMostrarSugestoes(false);
                          }}
                        >
                          {s.nome}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <label className="form-field quote-quantity">
              <span>Quantidade</span>
              <input
                type="number"
                min="1"
                value={quantidade || ''}
                onChange={(e) => setQuantidade(Number(e.target.value))}
              />
            </label>
          </div>

          <div className="quote-grid">
            {cotacoes.map((c, indice) => (
              <fieldset key={indice} className={`quote-block ${vencedora === indice ? 'is-winner' : ''}`}>
                <legend>
                  Cotação {indice + 1}
                  {indice > 0 && <small> (opcional)</small>}
                </legend>
                <label className="form-field">
                  <span>Fornecedor</span>
                  <input
                    value={c.fornecedor}
                    maxLength={200}
                    onChange={(e) => alterarCotacao(indice, 'fornecedor', e.target.value)}
                  />
                </label>
                <label className="form-field">
                  <span>Preço unitário (R$)</span>
                  <input
                    value={c.preco}
                    inputMode="decimal"
                    placeholder="118,00"
                    onChange={(e) => alterarCotacao(indice, 'preco', e.target.value)}
                  />
                </label>
                <label className="form-field">
                  <span>Frete (R$)</span>
                  <input
                    value={c.frete}
                    inputMode="decimal"
                    placeholder="0,00"
                    onChange={(e) => alterarCotacao(indice, 'frete', e.target.value)}
                  />
                </label>
                <label className="form-field">
                  <span>Link da loja</span>
                  <input
                    value={c.link}
                    placeholder="https://..."
                    onChange={(e) => alterarCotacao(indice, 'link', e.target.value)}
                  />
                </label>
                <div className="quote-total">
                  <span>Total</span>
                  <strong>{totais[indice] === null ? '—' : formatarMoeda(totais[indice])}</strong>
                </div>
                <label className="quote-winner">
                  <input
                    type="radio"
                    name="cotacao-vencedora"
                    checked={vencedora === indice}
                    disabled={totais[indice] === null}
                    onChange={() => setEscolhida(indice)}
                  />
                  <span>{vencedora === indice ? 'Vencedora' : 'Escolher'}</span>
                </label>
              </fieldset>
            ))}
          </div>

          <FormDadosPdf
            cidade={dadosPdf.cidade}
            setCidade={alterarDadoPdf('cidade')}
            solicitante={dadosPdf.solicitante}
            setSolicitante={alterarDadoPdf('solicitante')}
            destinatario={dadosPdf.destinatario}
            setDestinatario={alterarDadoPdf('destinatario')}
            assinatura={dadosPdf.assinatura}
            setAssinatura={alterarDadoPdf('assinatura')}
          />

          {erro && (
            <div className="budget-modal-error quote-error" role="alert">
              <span>{erro}</span>
            </div>
          )}

          <div className="edit-modal-actions">
            <button type="button" className="btn btn-outline" onClick={fechar} disabled={salvando}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-outline" disabled={salvando}>
              {salvando ? 'Salvando...' : 'Salvar'}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => salvar(true)} disabled={salvando}>
              Salvar e gerar PDF
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
