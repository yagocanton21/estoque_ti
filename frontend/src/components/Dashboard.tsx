import { useState, useEffect } from 'react';
import axios from 'axios';
import { FeedbackMessage, type Feedback } from './FeedbackMessage';
import { ResumoBackups } from './painel-backups/ResumoBackups';
import type { ResumoBackups as Resumo } from './painel-backups/types';
import { PainelTotais, type Total } from './relacao-ips/PainelTotais';
import { ResumoFinanceiro } from './ResumoFinanceiro';
import { AlertaBackupDiario } from './AlertaBackupDiario';
import './Dashboard.css';

interface Item {
  id: number;
  nome: string;
  quantidade: number;
  quantidade_minima: number;
}

interface ListaComprasItem {
  id: number;
  nome: string;
  quantidade: number;
  status: string;
}

interface DashboardProps {
  onNavigate: (tab: 'compras' | 'estoque_critico' | 'consulta_estoque' | 'cadastro_estoque' | 'movimentacoes' | 'backups') => void;
  resumoBackups: Resumo | null;
  erroBackups: boolean;
}

export function Dashboard({ onNavigate, resumoBackups, erroBackups }: DashboardProps) {
  const [itens, setItens] = useState<Item[]>([]);
  const [listaCompras, setListaCompras] = useState<ListaComprasItem[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>({ type: 'loading', text: 'Carregando informações do estoque...' });

  useEffect(() => {
    const carregarDados = async () => {
      try {
        const resItens = await axios.get('/api/itens/');
        setItens(resItens.data);

        const resLista = await axios.get('/api/lista-compras/');
        setListaCompras(resLista.data.filter((i: ListaComprasItem) => i.status === 'pendente' || i.status === 'comprado'));
        setCarregado(true);
        setFeedback(null);
      } catch (error) {
        console.error('Erro ao buscar dados do dashboard:', error);
        setFeedback({ type: 'error', text: 'Não foi possível carregar as informações. Verifique se a API está funcionando.' });
      }
    };

    carregarDados();
  }, []);

  const itensCriticos = itens
    .filter(i => i.quantidade <= i.quantidade_minima)
    .sort((a, b) => (b.quantidade_minima - b.quantidade) - (a.quantidade_minima - a.quantidade));
  const itensCriticosEmDestaque = itensCriticos.slice(0, 5);

  const problemasBackup = resumoBackups?.problemas;

  const totais: Total[] = [
    {
      rotulo: 'Produtos',
      valor: carregado ? itens.length : '–',
      cor: 'azul',
      icone: <path d="M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8" />,
      dica: 'Consultar produtos',
      onClick: () => onNavigate('consulta_estoque'),
    },
    {
      rotulo: 'Estoque baixo',
      valor: carregado ? itensCriticos.length : '–',
      cor: itensCriticos.length > 0 ? 'vermelho' : 'verde',
      icone: <path d="M12 3 2 20h20zM12 10v4M12 17h.01" />,
      dica: 'Ver estoque baixo',
      onClick: () => onNavigate('estoque_critico'),
    },
    {
      rotulo: 'Lista de compras',
      valor: carregado ? listaCompras.length : '–',
      cor: 'amarelo',
      icone: <path d="M3 4h2l2.5 12h11L21 8H6M9 20h.01M18 20h.01" />,
      dica: 'Ver lista de compras',
      onClick: () => onNavigate('compras'),
    },
    {
      rotulo: 'Backups com problema',
      valor: problemasBackup ?? '–',
      cor: problemasBackup ? 'vermelho' : 'verde',
      icone: <path d="M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0" />,
      dica: 'Ver backups',
      onClick: () => onNavigate('backups'),
    },
  ];

  return (
    <>
      <div className="dashboard-header">
        <div>
          <h1>Visão Geral</h1>
          <p>Situação atual do estoque, das compras e dos backups.</p>
        </div>
        <div className="dashboard-header-actions">
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('movimentacoes')}>
            Registrar entrada ou saída
          </button>
          <button type="button" className="btn btn-outline" onClick={() => onNavigate('cadastro_estoque')}>
            Cadastrar produto
          </button>
          <button type="button" className="btn btn-outline" onClick={() => onNavigate('consulta_estoque')}>
            Consultar produtos
          </button>
        </div>
      </div>

      <FeedbackMessage feedback={feedback} onDismiss={() => setFeedback(null)} />

      <AlertaBackupDiario />

      <div className="dashboard-totais">
        <PainelTotais numeros={totais} resultados={null} />
      </div>

      <ResumoFinanceiro />

      <div className="dashboard-panels">
        <section className="card dashboard-panel">
          <div className="dashboard-card-header">
            <h2>Estoque baixo</h2>
            <button type="button" className="btn btn-outline" onClick={() => onNavigate('estoque_critico')}>
              {itensCriticos.length > 5 ? `Ver todos os ${itensCriticos.length}` : 'Ver estoque'}
            </button>
          </div>

          <div className="dashboard-critical-list">
            {itensCriticos.length === 0 ? (
              <p className="dashboard-empty">
                {carregado ? 'Nenhum produto precisa de reposição no momento.' : 'Sem dados do estoque.'}
              </p>
            ) : (
              itensCriticosEmDestaque.map(item => {
                const faltam = item.quantidade_minima - item.quantidade;
                return (
                  <div key={item.id} className="dashboard-critical-item">
                    <div>
                      <h4>{item.nome}</h4>
                      <p>Atual: {item.quantidade} · Mínimo ideal: {item.quantidade_minima}</p>
                    </div>
                    <span className="badge badge-danger">{faltam > 0 ? `Faltam ${faltam}` : 'No limite'}</span>
                  </div>
                );
              })
            )}
          </div>
          {itensCriticos.length > 5 && (
            <p className="dashboard-critical-note">
              Mostrando os 5 itens mais urgentes de {itensCriticos.length} produtos com estoque baixo.
            </p>
          )}
        </section>

        <ResumoBackups resumo={resumoBackups} erro={erroBackups} onVerTodos={() => onNavigate('backups')} />
      </div>
    </>
  );
}
