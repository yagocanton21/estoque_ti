import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { FeedbackMessage, type Feedback } from './FeedbackMessage';
import { CampoQuantidade } from './estoque/CampoQuantidade';
import { FotoProduto } from './estoque/FotoProduto';
import './estoque/FormEstoque.css';
import './Movimentacoes.css';

interface Produto {
  id: number;
  nome: string;
  quantidade: number;
  marca: string | null;
  modelo: string | null;
  quantidade_minima: number | null;
  foto_url?: string | null;
}

type TipoMovimentacao = 'entrada' | 'saida' | 'ajuste';

const TIPOS: { valor: TipoMovimentacao; rotulo: string; descricao: string }[] = [
  { valor: 'saida', rotulo: 'Saída', descricao: 'Produtos foram retirados' },
  { valor: 'entrada', rotulo: 'Entrada', descricao: 'Produtos chegaram' },
  { valor: 'ajuste', rotulo: 'Ajuste', descricao: 'A contagem real está diferente' },
];

export function Movimentacoes() {
  const [busca, setBusca] = useState('');
  const [sugestoes, setSugestoes] = useState<Produto[]>([]);
  const [termoRespondido, setTermoRespondido] = useState('');
  const [produtoSelecionado, setProdutoSelecionado] = useState<Produto | null>(null);
  const [tipo, setTipo] = useState<TipoMovimentacao>('saida');
  const [quantidade, setQuantidade] = useState(1);
  const [novaQuantidade, setNovaQuantidade] = useState(0);
  const [motivo, setMotivo] = useState('');
  const [entreguePara, setEntreguePara] = useState('');
  const [observacao, setObservacao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const emEnvioRef = useRef(false);

  useEffect(() => {
    if (busca.length <= 1 || produtoSelecionado) return;

    let ativo = true;
    const timeout = window.setTimeout(() => {
      axios.get(`/api/itens/buscar?q=${encodeURIComponent(busca)}`)
        .then((resposta) => {
          // ignora a resposta de um termo que já mudou
          if (!ativo) return;
          setSugestoes(resposta.data);
          setTermoRespondido(busca);
        })
        .catch((error) => {
          console.error('Erro ao procurar produtos:', error);
          setFeedback({ type: 'error', text: 'Não foi possível procurar produtos. Tente novamente.' });
        });
    }, 300);

    return () => {
      ativo = false;
      window.clearTimeout(timeout);
    };
  }, [busca, produtoSelecionado]);

  const registrarMovimentacao = async (evento: React.FormEvent) => {
    evento.preventDefault();
    // Bloqueio síncrono e imediato contra duplo clique
    if (emEnvioRef.current || salvando) return;

    if (!produtoSelecionado) {
      setFeedback({ type: 'error', text: 'Digite o nome e selecione um produto na lista de resultados.' });
      return;
    }

    if (tipo === 'ajuste') {
      if (motivo.trim().length < 3) {
        setFeedback({ type: 'error', text: 'Explique o motivo do ajuste com pelo menos 3 caracteres.' });
        return;
      }
      if (novaQuantidade === produtoSelecionado.quantidade) {
        setFeedback({ type: 'error', text: 'A nova quantidade é igual ao saldo atual. Nenhum ajuste é necessário.' });
        return;
      }
      const confirmado = window.confirm(
        `Confirmar ajuste de “${produtoSelecionado.nome}” de ${produtoSelecionado.quantidade} para ${novaQuantidade}?`,
      );
      if (!confirmado) return;
    }

    emEnvioRef.current = true;
    setSalvando(true);
    setFeedback({ type: 'loading', text: tipo === 'ajuste' ? 'Registrando ajuste...' : 'Registrando movimentação...' });

    // Gera chave de idempotência única para esta submissão
    const chaveIdempotencia = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : `mov_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    try {
      if (tipo === 'ajuste') {
        await axios.post(
          '/api/movimentacoes/ajuste',
          {
            item_id: produtoSelecionado.id,
            nova_quantidade: novaQuantidade,
            motivo,
            chave_idempotencia: chaveIdempotencia,
          },
          {
            headers: { 'Idempotency-Key': chaveIdempotencia },
          },
        );
        setFeedback({
          type: 'success',
          text: `Estoque de “${produtoSelecionado.nome}” ajustado de ${produtoSelecionado.quantidade} para ${novaQuantidade}.`,
        });
      } else {
        await axios.post(
          '/api/movimentacoes/',
          {
            item_id: produtoSelecionado.id,
            tipo,
            quantidade,
            entregue_para: tipo === 'saida' && entreguePara.trim() ? entreguePara : null,
            observacao: observacao.trim() ? observacao : null,
            chave_idempotencia: chaveIdempotencia,
          },
          {
            headers: { 'Idempotency-Key': chaveIdempotencia },
          },
        );
        setFeedback({
          type: 'success',
          text: `${tipo === 'entrada' ? 'Entrada' : 'Saída'} de ${quantidade} unidade(s) de “${produtoSelecionado.nome}” registrada com sucesso.`,
        });
      }
      setProdutoSelecionado(null);
      setBusca('');
      setSugestoes([]);
      setQuantidade(1);
      setNovaQuantidade(0);
      setMotivo('');
      setEntreguePara('');
      setObservacao('');
    } catch (error: any) {
      console.error('Erro ao registrar movimentação:', error);
      setFeedback({ type: 'error', text: error.response?.data?.detail || 'Não foi possível registrar. Confira os dados e tente novamente.' });
    } finally {
      emEnvioRef.current = false;
      setSalvando(false);
    }
  };

  const selecionarProduto = (produto: Produto) => {
    setProdutoSelecionado(produto);
    setNovaQuantidade(produto.quantidade);
    setBusca(produto.nome);
    setSugestoes([]);
    setFeedback(null);
  };

  const trocarProduto = () => {
    setProdutoSelecionado(null);
    setBusca('');
    setSugestoes([]);
    setNovaQuantidade(0);
    setEntreguePara('');
    setObservacao('');
  };

  const saldoAtual = produtoSelecionado?.quantidade ?? 0;
  const saldoDepois = tipo === 'ajuste' ? novaQuantidade : tipo === 'entrada' ? saldoAtual + quantidade : saldoAtual - quantidade;
  const diferenca = saldoDepois - saldoAtual;
  const minimo = produtoSelecionado?.quantidade_minima ?? 0;

  return (
    <>
      <div className="page-introduction">
        <h1>Movimentar Estoque</h1>
        <p>Registre entradas, saídas ou corrija o saldo após uma contagem física.</p>
      </div>

      <FeedbackMessage feedback={feedback} onDismiss={() => setFeedback(null)} flutuante />

      <div className="movimento-tipos" role="group" aria-label="O que aconteceu?">
        {TIPOS.map(({ valor, rotulo, descricao }) => (
          <button
            key={valor}
            type="button"
            className={`movimento-tipo movimento-tipo-${valor}`}
            aria-pressed={tipo === valor}
            onClick={() => setTipo(valor)}
          >
            <strong>{rotulo}</strong>
            <span>{descricao}</span>
          </button>
        ))}
      </div>

      <form onSubmit={registrarMovimentacao} className="estoque-form">
        <div className="estoque-form-campos estoque-bloco">
          <div className="product-picker">
            <div className="form-field">
              <label htmlFor="movimento-produto">Produto</label>
              <div className="product-picker-input">
                <input
                  id="movimento-produto"
                  type="text"
                  value={busca}
                  onChange={(evento) => {
                    const valor = evento.target.value;
                    setBusca(valor);
                    if (valor.length <= 1) setSugestoes([]);
                  }}
                  disabled={produtoSelecionado !== null}
                  placeholder="Ex: Mouse"
                  required
                  autoComplete="off"
                />
                {produtoSelecionado && (
                  <button type="button" onClick={trocarProduto} className="btn btn-outline">Trocar produto</button>
                )}
              </div>
              {!produtoSelecionado && <small>Digite pelo menos duas letras e selecione o produto na lista.</small>}
            </div>

            {!produtoSelecionado && busca.length > 1 && termoRespondido === busca && sugestoes.length === 0 && (
              <p className="product-sem-resultado" role="status">Nenhum produto encontrado.</p>
            )}

            {sugestoes.length > 0 && (
              <div className="product-suggestions" role="listbox" aria-label="Produtos encontrados">
                {sugestoes.map((produto) => (
                  <button key={produto.id} type="button" role="option" onClick={() => selecionarProduto(produto)}>
                    <strong>{produto.nome}</strong>
                    <span>{produto.quantidade} unidade(s) no estoque</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {tipo === 'ajuste' ? (
            <>
              <CampoQuantidade
                id="movimento-nova-quantidade"
                rotulo="Quantidade encontrada na contagem"
                valor={novaQuantidade}
                onChange={setNovaQuantidade}
                ajuda="Informe o total que existe fisicamente agora."
              />

              <label className="form-field" htmlFor="movimento-motivo">
                <span>Motivo do ajuste</span>
                <textarea
                  id="movimento-motivo"
                  value={motivo}
                  onChange={(evento) => setMotivo(evento.target.value)}
                  placeholder="Ex: Diferença encontrada no inventário mensal"
                  required
                  minLength={3}
                  maxLength={300}
                  rows={3}
                />
                <small>Obrigatório. Esse texto ficará salvo no histórico.</small>
              </label>
            </>
          ) : (
            <>
              <CampoQuantidade
                id="movimento-quantidade"
                rotulo="Quantidade"
                valor={quantidade}
                minimo={1}
                onChange={setQuantidade}
              />

              {tipo === 'saida' && (
                <label className="form-field" htmlFor="movimento-entregue-para">
                  <span>Entregue para</span>
                  <input
                    id="movimento-entregue-para"
                    type="text"
                    value={entreguePara}
                    onChange={(evento) => setEntreguePara(evento.target.value)}
                    placeholder="Ex: João da Silva - Sala 3"
                    maxLength={100}
                  />
                  <small>Opcional. Registre quem retirou ou para quem foi entregue.</small>
                </label>
              )}

              <label className="form-field" htmlFor="movimento-observacao">
                <span>Observação</span>
                <textarea
                  id="movimento-observacao"
                  value={observacao}
                  onChange={(evento) => setObservacao(evento.target.value)}
                  placeholder="Ex: Utilizado no projeto X"
                  rows={2}
                  maxLength={300}
                />
                <small>Opcional. Adicione detalhes extras sobre esta movimentação.</small>
              </label>
            </>
          )}

        </div>

        <aside className="estoque-form-lateral estoque-bloco estoque-lateral" aria-label="Resumo" aria-live="polite">
          <h2>Resumo</h2>
          {produtoSelecionado ? (
            <>
              <FotoProduto url={produtoSelecionado.foto_url} nome={produtoSelecionado.nome} />
              <div>
                <p className="estoque-lateral-nome">{produtoSelecionado.nome}</p>
                <p className="estoque-lateral-detalhe">
                  {[produtoSelecionado.marca, produtoSelecionado.modelo].filter(Boolean).join(' • ') || 'Marca e modelo não informados'}
                </p>
              </div>
              <dl className="estoque-numeros">
                <div>
                  <dt>Estoque atual</dt>
                  <dd>{saldoAtual}</dd>
                </div>
                <div>
                  <dt>{TIPOS.find((t) => t.valor === tipo)?.rotulo}</dt>
                  <dd>{diferenca > 0 ? `+${diferenca}` : diferenca}</dd>
                </div>
                <div>
                  <dt>Estoque depois</dt>
                  <dd className="estoque-numero-destaque">{saldoDepois}</dd>
                </div>
              </dl>
              {saldoDepois < 0 ? (
                <p className="movimento-aviso">A saída é maior que o estoque atual.</p>
              ) : (
                saldoDepois < minimo && <p className="movimento-aviso">Ficará abaixo do mínimo ({minimo}).</p>
              )}
            </>
          ) : (
            <p className="estoque-lateral-vazio">Selecione um produto para ver o estoque atual e como ele ficará.</p>
          )}
        </aside>

        <div className="estoque-form-acoes">
          <button type="submit" className="btn btn-primary" disabled={salvando}>
            {salvando ? 'Registrando...' : tipo === 'ajuste' ? 'Confirmar Ajuste de Estoque' : `Registrar ${tipo === 'entrada' ? 'Entrada' : 'Saída'}`}
          </button>
        </div>
      </form>
    </>
  );
}
