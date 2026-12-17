import type { EstatisticasHistorico } from './types';
import { formatarMoeda } from './types';
import { formatarData } from '../../utils/formatters';

interface ResumoPrecosProps {
  stats: EstatisticasHistorico;
  totalPedidos: number;
}

/** Cards de menor preço, última compra e preço médio do produto pesquisado. */
export function ResumoPrecos({ stats, totalPedidos }: ResumoPrecosProps) {
  return (
    <div className="price-history-kpis">
      <div className="price-kpi-card best-price">
        <span className="kpi-title">Menor Preço Unitário</span>
        <strong className="kpi-value">
          {stats.menor_preco_unitario != null
            ? formatarMoeda(stats.menor_preco_unitario)
            : '-'}
        </strong>
        <small className="kpi-sub">
          Fornecedor: <strong>{stats.fornecedor_menor_preco || 'N/D'}</strong>
        </small>
      </div>

      <div className="price-kpi-card last-price">
        <span className="kpi-title">Última Compra / Escolhido</span>
        <strong className="kpi-value">
          {stats.ultimo_preco_pago != null
            ? formatarMoeda(stats.ultimo_preco_pago)
            : '-'}
        </strong>
        <small className="kpi-sub">
          {stats.ultimo_fornecedor_pago ? (
            <>
              {stats.ultimo_fornecedor_pago}
              {stats.data_ultima_compra && (
                <span> em {formatarData(stats.data_ultima_compra)}</span>
              )}
            </>
          ) : (
            'Nenhum item marcado como comprado'
          )}
        </small>
      </div>

      <div className="price-kpi-card average-price">
        <span className="kpi-title">Preço Médio Histórico</span>
        <strong className="kpi-value">
          {stats.media_preco_unitario != null
            ? formatarMoeda(stats.media_preco_unitario)
            : '-'}
        </strong>
        <small className="kpi-sub">
          {totalPedidos} {totalPedidos === 1 ? 'pedido' : 'pedidos'} ({stats.total_cotacoes} cotações)
        </small>
      </div>
    </div>
  );
}
