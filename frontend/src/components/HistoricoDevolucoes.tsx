import { useEffect, useState } from 'react';
import axios from 'axios';
import { FeedbackMessage, type Feedback } from './FeedbackMessage';
import { formatarDataCurta } from '../utils/formatters';
import './emprestimos/EmprestimosAtivos.css';

interface EmprestimoItem {
  id: number;
  item_nome: string;
  pessoa: string;
  quantidade: number;
  data_emprestimo: string;
  devolvido: boolean;
  data_devolucao: string | null;
}

interface HistoricoDevolucoesProps {
  onNavigate: (tab: string) => void;
}

export function HistoricoDevolucoes({ onNavigate }: HistoricoDevolucoesProps) {
  const [emprestimos, setEmprestimos] = useState<EmprestimoItem[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [carregando, setCarregando] = useState(true);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const itemsPerPage = 10;

  useEffect(() => {
    const carregarHistorico = async () => {
      try {
        const resposta = await axios.get('/api/emprestimos/');
        setEmprestimos(resposta.data);
      } catch (error) {
        console.error('Erro ao buscar histórico de devoluções:', error);
        setFeedback({ type: 'error', text: 'Não foi possível carregar o histórico de devoluções.' });
      } finally {
        setCarregando(false);
      }
    };

    carregarHistorico();
  }, []);

  const historico = emprestimos.filter((emprestimo) => emprestimo.devolvido);
  const totalPages = Math.ceil(historico.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginaAtual = historico.slice(startIndex, startIndex + itemsPerPage);

  return (
    <>
      <div className="emprestimos-header">
        <div>
          <h1>Histórico de Devoluções</h1>
          <p>
            {historico.length} {historico.length === 1 ? 'devolução registrada' : 'devoluções registradas'}
          </p>
        </div>
        <div className="emprestimos-header-acoes">
          <button type="button" className="btn btn-outline" onClick={() => onNavigate('emprestimos')}>
            Voltar para Empréstimos
          </button>
        </div>
      </div>

      <FeedbackMessage feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="emprestimos-lista">
        {carregando ? (
          <p className="emprestimos-vazio">Carregando histórico...</p>
        ) : historico.length === 0 ? (
          <p className="emprestimos-vazio">Nenhuma devolução foi registrada ainda.</p>
        ) : (
          <>
            <div className="emprestimo-linha emprestimos-titulos" aria-hidden="true">
              <span>Item</span>
              <span>Pessoa</span>
              <span>Qtd.</span>
              <span>Retirado em</span>
              <span>Devolvido em</span>
            </div>
            {paginaAtual.map((emprestimo) => (
              <div key={emprestimo.id} className="emprestimo-linha emprestimo-item emprestimo-devolvido">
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
                  <span>
                    <span className="emprestimo-rotulo">Retirado em: </span>
                    {formatarDataCurta(emprestimo.data_emprestimo)}
                  </span>
                </span>
                <span className="emprestimo-data emprestimo-data-fim">
                  <span>
                    <span className="emprestimo-rotulo">Devolvido em: </span>
                    {formatarDataCurta(emprestimo.data_devolucao)}
                  </span>
                </span>
              </div>
            ))}
          </>
        )}
      </div>

      {totalPages > 1 && (
        <div className="inventory-pagination">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setCurrentPage((pagina) => Math.max(pagina - 1, 1))}
            disabled={currentPage === 1}
          >
            Anterior
          </button>
          <span>Página <strong>{currentPage}</strong> de <strong>{totalPages}</strong></span>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setCurrentPage((pagina) => Math.min(pagina + 1, totalPages))}
            disabled={currentPage === totalPages}
          >
            Próxima
          </button>
        </div>
      )}
    </>
  );
}
