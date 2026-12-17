import { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import type { HistoricoOrcamentosResponse, PedidoHistoricoOrcamento } from './types';
import { CardPedidoHistorico } from './CardPedidoHistorico';
import { ResumoPrecos } from './ResumoPrecos';
import { abrirArquivo } from '../../utils/arquivos';
import './HistoricoPrecosItem.css';

interface HistoricoPrecosItemProps {
  termoInicial?: string;
  itemId?: number | null;
  onReaproveitar?: (fornecedor: string, link: string | null) => void;
  mostrarBusca?: boolean;
  compacto?: boolean;
}

export function HistoricoPrecosItem({
  termoInicial = '',
  itemId = null,
  onReaproveitar,
  mostrarBusca = true,
  compacto = false,
}: HistoricoPrecosItemProps) {
  const [busca, setBusca] = useState(termoInicial);
  const [pagina, setPagina] = useState(1);
  const [dados, setDados] = useState<HistoricoOrcamentosResponse | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  
  // Controla quais pedidos estão expandidos (por ID de pedido)
  const [pedidosExpandidos, setPedidosExpandidos] = useState<Record<number, boolean>>({});

  const toggleExpandir = (pedidoId: number) => {
    setPedidosExpandidos((prev) => ({
      ...prev,
      [pedidoId]: !prev[pedidoId],
    }));
  };

  const carregarHistorico = useCallback(async (termo: string, id: number | null, pag: number = 1) => {
    setCarregando(true);
    setErro(null);
    try {
      const params = new URLSearchParams();
      if (termo.trim()) params.append('termo', termo.trim());
      if (id) params.append('item_id', String(id));
      params.append('pagina', String(pag));
      params.append('tamanho_pagina', '10');

      const res = await axios.get<HistoricoOrcamentosResponse>(
        `/api/lista-compras/orcamentos/historico?${params.toString()}`
      );
      setDados(res.data);
      // Se houver apenas 1 ou 2 pedidos, abre o primeiro automaticamente
      if (res.data.pedidos && res.data.pedidos.length === 1) {
        setPedidosExpandidos({ [res.data.pedidos[0].lista_compras_id]: true });
      }
    } catch (err: any) {
      console.error('Erro ao buscar histórico de orçamentos:', err);
      setErro('Não foi possível carregar o histórico de cotações.');
    } finally {
      setCarregando(false);
    }
  }, []);

  // Busca automática com debounce de 350ms ao digitar
  useEffect(() => {
    const timer = setTimeout(() => {
      setPagina(1);
      carregarHistorico(busca, itemId, 1);
    }, 350);

    return () => clearTimeout(timer);
  }, [busca, itemId, carregarHistorico]);

  const handleBuscar = (e: React.FormEvent) => {
    e.preventDefault();
    setPagina(1);
    carregarHistorico(busca, itemId, 1);
  };

  const mudarPagina = (novaPagina: number) => {
    setPagina(novaPagina);
    carregarHistorico(busca, itemId, novaPagina);
  };

  const handleVisualizarPdf = async (listaComprasId: number) => {
    try {
      await abrirArquivo(`/api/lista-compras/${listaComprasId}/pdf`);
    } catch (error) {
      console.error('Erro ao abrir PDF:', error);
      setErro('Não foi possível abrir o PDF.');
    }
  };

  const stats = dados?.estatisticas;
  const pedidos: PedidoHistoricoOrcamento[] = dados?.pedidos || [];
  // Só considera filtro ativo se a resposta do servidor realmente foi para um termo pesquisado ou itemId
  const temFiltroAtivo = Boolean((dados?.termo && dados.termo.trim()) || dados?.item_id);

  return (
    <div className={`price-history-container ${compacto ? 'compact' : ''}`}>
      {mostrarBusca && (
        <div className="price-history-search-bar">
          <form onSubmit={handleBuscar} className="price-search-form">
            <div className="price-search-input-wrapper">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="search-icon"
              >
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Pesquisar item no histórico (ex: Bateria 9v, SSD, Teclado...)"
                className="price-search-input"
              />
              {busca && (
                <button
                  type="button"
                  className="clear-search-btn"
                  onClick={() => {
                    setBusca('');
                    setPagina(1);
                    carregarHistorico('', null, 1);
                  }}
                  title="Limpar pesquisa"
                >
                  ×
                </button>
              )}
            </div>
            <button type="submit" className="btn btn-primary price-search-btn">
              Pesquisar
            </button>
          </form>
        </div>
      )}

      {erro && (
        <div className="price-history-error">
          <span>{erro}</span>
        </div>
      )}

      {carregando ? (
        <div className="price-history-loading">
          <span className="spinner"></span>
          <span>Buscando histórico de orçamentos e preços...</span>
        </div>
      ) : pedidos.length === 0 ? (
        <div className="price-history-empty">
          <svg
            width="36"
            height="36"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <h4>Nenhum pedido de compra encontrado</h4>
          <p>
            {busca.trim()
              ? `Não encontramos orçamentos registrados para "${busca.trim()}".`
              : 'Nenhum orçamento arquivado no momento.'}
          </p>
        </div>
      ) : (
        <>
          {/* Exibe os cards de comparação de preços apenas quando o servidor retornou dados filtrados por produto */}
          {temFiltroAtivo && stats && stats.total_cotacoes > 0 && (
            <ResumoPrecos stats={stats} totalPedidos={pedidos.length} />
          )}

          {/* Lista Consolidada de Pedidos (1 item por pedido) */}
          <div className="orders-history-list">
            <div className="orders-list-header">
              <span>{pedidos.length} {pedidos.length === 1 ? 'pedido de compra encontrado' : 'pedidos de compra encontrados'}</span>
              <small>Clique no item para ver as 3 cotações comparadas e o PDF</small>
            </div>

            {pedidos.map((pedido) => (
              <CardPedidoHistorico
                key={pedido.lista_compras_id}
                pedido={pedido}
                expandido={!!pedidosExpandidos[pedido.lista_compras_id]}
                onAlternar={() => toggleExpandir(pedido.lista_compras_id)}
                onVisualizarPdf={() => handleVisualizarPdf(pedido.lista_compras_id)}
                onReaproveitar={onReaproveitar}
              />
            ))}
          </div>

          {/* Paginação da Lista de Pedidos */}
          {dados && (dados.total_paginas ?? 1) > 1 && (
            <div className="inventory-pagination history-pagination">
              <button
                type="button"
                className="btn btn-outline"
                disabled={pagina <= 1}
                onClick={() => mudarPagina(pagina - 1)}
              >
                Anterior
              </button>
              <span className="pagination-info">
                Página {pagina} de {dados.total_paginas} ({dados.total_pedidos} {dados.total_pedidos === 1 ? 'pedido' : 'pedidos'})
              </span>
              <button
                type="button"
                className="btn btn-outline"
                disabled={pagina >= (dados.total_paginas ?? 1)}
                onClick={() => mudarPagina(pagina + 1)}
              >
                Próxima
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
