import type { PedidoHistoricoOrcamento } from './types';
import { formatarMoeda } from './types';
import { formatarData } from '../../utils/formatters';

interface CardPedidoHistoricoProps {
  pedido: PedidoHistoricoOrcamento;
  expandido: boolean;
  onAlternar: () => void;
  onVisualizarPdf: () => void;
  onReaproveitar?: (fornecedor: string, link: string | null) => void;
}

/** Um pedido do histórico: resumo clicável e, aberto, as cotações comparadas. */
export function CardPedidoHistorico({
  pedido,
  expandido,
  onAlternar,
  onVisualizarPdf,
  onReaproveitar,
}: CardPedidoHistoricoProps) {
  const isEntregue = pedido.status === 'entregue';
  const isComprado = pedido.status === 'comprado';

  return (
    <div className={`order-history-card ${expandido ? 'is-expanded' : ''}`}>
      {/* Cabeçalho do Pedido - Clicável */}
      <div
        className="order-card-header"
        onClick={onAlternar}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onAlternar();
          }
        }}
        title="Clique para ver as cotações detalhadas e o PDF"
      >
        <div className="order-main-info">
          <div className="order-date-status">
            <span className="order-date">
              {formatarData(pedido.data_compra || pedido.data_registro)}
            </span>
            <span
              className={`order-status-badge ${
                isEntregue
                  ? 'status-delivered'
                  : isComprado
                  ? 'status-bought'
                  : 'status-pending'
              }`}
            >
              {isEntregue ? 'Entregue' : isComprado ? 'A caminho' : 'Pendente'}
            </span>
          </div>

          <div className="order-product-row">
            <h4 className="order-product-name">{pedido.nome}</h4>
            <span className="order-quantity-tag">
              {pedido.quantidade} {pedido.quantidade === 1 ? 'unidade' : 'unidades'}
            </span>
          </div>
        </div>

        <div className="order-summary-side">
          <div className="order-winner-preview">
            <span className="winner-label">Opção Escolhida:</span>
            <strong className="winner-supplier">
              {pedido.fornecedor_vencedor || 'Não selecionada'}
            </strong>
            <span className="winner-price">
              {pedido.preco_total_vencedor != null
                ? formatarMoeda(pedido.preco_total_vencedor)
                : '-'}
            </span>
          </div>

          <div className="order-badges-group">
            <span className="order-quotes-count">
              {pedido.total_cotacoes} {pedido.total_cotacoes === 1 ? 'cotação' : 'cotações'}
            </span>

            {pedido.tem_pdf ? (
              <span className="order-pdf-badge has-pdf" title="Possui PDF de orçamento salvo">
                📄 PDF Disponível
              </span>
            ) : (
              <span className="order-pdf-badge no-pdf" title="Sem PDF anexado">
                Sem PDF
              </span>
            )}

            <span className="order-chevron-icon" aria-hidden="true">
              {expandido ? '▲' : '▼'}
            </span>
          </div>
        </div>
      </div>

      {/* Painel Expansível: Mostra as 3 Cotações e Ações */}
      {expandido && (
        <div className="order-details-panel">
          <div className="order-details-header">
            <h5>Comparativo das Cotações deste Pedido</h5>
            <div className="order-details-actions">
              {pedido.tem_pdf && (
                <button
                  type="button"
                  onClick={onVisualizarPdf}
                  className="btn btn-primary btn-view-pdf"
                  title="Visualizar e baixar PDF oficial do orçamento"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                    <line x1="16" y1="13" x2="8" y2="13"></line>
                    <line x1="16" y1="17" x2="8" y2="17"></line>
                  </svg>
                  <span>Visualizar PDF do Orçamento</span>
                </button>
              )}
            </div>
          </div>

          {/* Grid das 3 cotações lado a lado */}
          <div className="order-quotes-grid">
            {pedido.cotacoes.map((cot, idx) => (
              <div
                key={cot.id}
                className={`quote-card-item ${cot.selecionado ? 'is-winner' : ''}`}
              >
                <div className="quote-card-top">
                  <span className="quote-option-num">Opção {idx + 1}</span>
                  {cot.selecionado && (
                    <span className="quote-winner-badge">✓ Vencedor</span>
                  )}
                </div>

                <h4 className="quote-supplier-title">{cot.fornecedor}</h4>

                <div className="quote-values-stack">
                  <div className="quote-value-line">
                    <span>Preço Unitário:</span>
                    <strong>{formatarMoeda(cot.preco_unitario)}</strong>
                  </div>
                  <div className="quote-value-line">
                    <span>Frete:</span>
                    <span>
                      {cot.frete === 0 ? 'Grátis' : formatarMoeda(cot.frete)}
                    </span>
                  </div>
                  <div className="quote-value-line total">
                    <span>Total ({pedido.quantidade} un.):</span>
                    <strong>{formatarMoeda(cot.preco_total)}</strong>
                  </div>
                </div>

                <div className="quote-card-bottom">
                  {cot.link && (
                    <a
                      href={cot.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-store-link"
                      title="Abrir página da loja"
                    >
                      Abrir loja ↗
                    </a>
                  )}

                  {onReaproveitar && (
                    <button
                      type="button"
                      className="btn-reuse-quote"
                      onClick={() => onReaproveitar(cot.fornecedor, cot.link)}
                      title="Usar este fornecedor e link na nova cotação"
                    >
                      Reaproveitar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
