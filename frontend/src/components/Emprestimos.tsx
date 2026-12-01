import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { FeedbackMessage, type Feedback } from './FeedbackMessage';
import { formatarDataCurta, formatarTempoDesde } from '../utils/formatters';
import { ModalNovoEmprestimo, type NovoEmprestimo } from './emprestimos/ModalNovoEmprestimo';
import './emprestimos/EmprestimosAtivos.css';

interface EmprestimoItem {
  id: number;
  item_nome: string;
  pessoa: string;
  quantidade: number;
  data_emprestimo: string;
  devolvido: boolean;
}

interface EmprestimosProps {
  onNavigate: (tab: string) => void;
}

export function Emprestimos({ onNavigate }: EmprestimosProps) {
  const [emprestimos, setEmprestimos] = useState<EmprestimoItem[]>([]);
  const [cadastrando, setCadastrando] = useState(false);
  const [erroCadastro, setErroCadastro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [page, setPage] = useState(1);
  const emEnvioRef = useRef(false);
  const botaoNovoRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [page]);
  const [total, setTotal] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [devolvendoId, setDevolvendoId] = useState<number | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const itemsPerPage = 10;

  async function carregarDados(pagina = page, termoBusca = busca) {
    setCarregando(true);
    try {
      const parametros = new URLSearchParams({
        skip: String((pagina - 1) * itemsPerPage),
        limit: String(itemsPerPage),
      });
      if (termoBusca.trim()) parametros.set('q', termoBusca.trim());

      const resposta = await axios.get(`/api/emprestimos/ativos/paginado?${parametros}`);
      const novoTotal = resposta.data.total;
      const ultimaPagina = Math.max(1, Math.ceil(novoTotal / itemsPerPage));

      setTotal(novoTotal);
      if (pagina > ultimaPagina) {
        setPage(ultimaPagina);
      } else {
        setEmprestimos(resposta.data.items);
      }
    } catch (error) {
      console.error('Erro ao buscar empréstimos:', error);
      setFeedback({ type: 'error', text: 'Não foi possível carregar os empréstimos. Tente novamente.' });
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const parametros = new URLSearchParams({
        skip: String((page - 1) * itemsPerPage),
        limit: String(itemsPerPage),
      });
      if (busca.trim()) parametros.set('q', busca.trim());

      axios.get(`/api/emprestimos/ativos/paginado?${parametros}`)
        .then((resposta) => {
          setEmprestimos(resposta.data.items);
          setTotal(resposta.data.total);
        })
        .catch((error) => {
          console.error('Erro ao buscar empréstimos:', error);
          setFeedback({ type: 'error', text: 'Não foi possível carregar os empréstimos. Tente novamente.' });
        })
        .finally(() => setCarregando(false));
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [page, busca]);

  const registrarEmprestimo = async (dados: NovoEmprestimo) => {
    if (emEnvioRef.current || salvando) return;

    if (dados.item_nome.length < 2 || dados.pessoa.length < 2) {
      setErroCadastro('Informe o produto e a pessoa com pelo menos 2 caracteres.');
      return;
    }

    emEnvioRef.current = true;
    setSalvando(true);
    setErroCadastro(null);
    try {
      await axios.post('/api/emprestimos/', dados);
      fecharCadastro();
      setPage(1);
      carregarDados(1);
      setFeedback({ type: 'success', text: `Empréstimo de “${dados.item_nome}” para ${dados.pessoa} registrado com sucesso.` });
    } catch (error: any) {
      console.error('Erro ao registrar empréstimo:', error);
      const detalhe = error.response?.data?.detail;
      // erros de validação chegam como lista, não como texto
      setErroCadastro(typeof detalhe === 'string' ? detalhe : 'Não foi possível registrar o empréstimo.');
    } finally {
      emEnvioRef.current = false;
      setSalvando(false);
    }
  };

  // devolve o foco ao botão que abriu a janela
  const fecharCadastro = () => {
    setCadastrando(false);
    botaoNovoRef.current?.focus();
  };

  const abrirCadastro = () => {
    setErroCadastro(null);
    setFeedback(null);
    setCadastrando(true);
  };

  const devolverEmprestimo = async (id: number) => {
    if (emEnvioRef.current || devolvendoId !== null) return;
    if (!confirm('Confirmar a devolução deste produto ou equipamento?')) return;

    emEnvioRef.current = true;
    setDevolvendoId(id);
    setFeedback({ type: 'loading', text: 'Registrando devolução...' });
    try {
      await axios.put(`/api/emprestimos/${id}/devolver`);
      carregarDados();
      setFeedback({ type: 'success', text: 'Devolução registrada com sucesso.' });
    } catch (error: any) {
      console.error('Erro ao registrar devolução:', error);
      setFeedback({ type: 'error', text: error.response?.data?.detail || 'Não foi possível registrar a devolução.' });
    } finally {
      emEnvioRef.current = false;
      setDevolvendoId(null);
    }
  };

  const totalPages = Math.ceil(total / itemsPerPage);

  return (
    <>
      <div className="emprestimos-header">
        <div>
          <h1>Empréstimos</h1>
          <p>
            {total} {total === 1 ? 'empréstimo ativo' : 'empréstimos ativos'}
            {busca.trim() && ' na busca'}
          </p>
        </div>
        <div className="emprestimos-header-acoes">
          <button type="button" className="btn btn-outline" onClick={() => onNavigate('historico_devolucoes')}>
            Histórico de devoluções
          </button>
          <button ref={botaoNovoRef} type="button" className="btn btn-primary" onClick={abrirCadastro}>
            + Novo empréstimo
          </button>
        </div>
      </div>

      <FeedbackMessage feedback={feedback} onDismiss={() => setFeedback(null)} />

      <input
        type="search"
        className="emprestimos-busca"
        value={busca}
        onChange={(evento) => {
          setBusca(evento.target.value);
          setPage(1);
          setCarregando(true);
        }}
        placeholder="Buscar por produto, equipamento ou pessoa..."
        aria-label="Buscar empréstimos ativos"
      />

      <div className={`emprestimos-lista${carregando ? ' atualizando' : ''}`} aria-busy={carregando}>
        {carregando && emprestimos.length === 0 ? (
          <p className="emprestimos-vazio">Carregando empréstimos...</p>
        ) : emprestimos.length === 0 ? (
          <p className="emprestimos-vazio">
            {busca.trim() ? `Nenhum empréstimo encontrado para “${busca.trim()}”.` : 'Nenhum empréstimo ativo no momento.'}
          </p>
        ) : (
          <>
            <div className="emprestimo-linha emprestimos-titulos" aria-hidden="true">
              <span>Item</span>
              <span>Pessoa</span>
              <span>Qtd.</span>
              <span>Retirado em</span>
              <span>Ação</span>
            </div>
            {emprestimos.map((emprestimo) => (
              <div key={emprestimo.id} className="emprestimo-linha emprestimo-item">
                <h3>{emprestimo.item_nome}</h3>
                <span className="emprestimo-pessoa">
                  <span className="emprestimo-rotulo">Pessoa: </span>
                  {emprestimo.pessoa}
                </span>
                <span className="emprestimo-quantidade">
                  <span className="emprestimo-rotulo">Qtd.: </span>
                  {emprestimo.quantidade}
                </span>
                <span className="emprestimo-data">
                  {formatarDataCurta(emprestimo.data_emprestimo)}
                  <small>{formatarTempoDesde(emprestimo.data_emprestimo)}</small>
                </span>
                <button
                  type="button"
                  className="btn emprestimo-devolver"
                  onClick={() => devolverEmprestimo(emprestimo.id)}
                  disabled={devolvendoId === emprestimo.id}
                >
                  {devolvendoId === emprestimo.id ? 'Registrando...' : 'Devolver'}
                </button>
              </div>
            ))}
          </>
        )}
      </div>

      {totalPages > 1 && (
        <div className="inventory-pagination">
          <button className="btn btn-outline" disabled={page === 1} onClick={() => { setCarregando(true); setPage((pagina) => pagina - 1); }}>
            Anterior
          </button>
          <span>Página <strong>{page}</strong> de <strong>{totalPages}</strong></span>
          <button className="btn btn-outline" disabled={page === totalPages} onClick={() => { setCarregando(true); setPage((pagina) => pagina + 1); }}>
            Próxima
          </button>
        </div>
      )}

      {cadastrando && (
        <ModalNovoEmprestimo
          salvando={salvando}
          erro={erroCadastro}
          onClose={fecharCadastro}
          onSalvar={registrarEmprestimo}
        />
      )}
    </>
  );
}
