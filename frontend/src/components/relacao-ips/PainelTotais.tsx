import type { ReactNode } from 'react';
import { formatarNumero } from '../../utils/formatters';
import './KpisMaquinas.css';

export interface Total {
  rotulo: string;
  valor: number | string;
  cor: 'azul' | 'verde' | 'vermelho' | 'amarelo' | 'roxo';
  icone: ReactNode;
  /** Com onClick, o cartão vira um botão de filtro. */
  onClick?: () => void;
  ativo?: boolean;
  /** Texto ao passar o mouse, quando o clique não é um filtro. */
  dica?: string;
}

interface PainelTotaisProps {
  numeros: Total[];
  /** Total encontrado quando há busca ou filtro; null sem filtro. */
  resultados: number | null;
}

export function PainelTotais({ numeros, resultados }: PainelTotaisProps) {
  return (
    <>
      {resultados !== null && (
        <span className="kpi-results" role="status">
          <strong>{resultados}</strong> {resultados === 1 ? 'resultado' : 'resultados'}
        </span>
      )}
      <div className="kpi-panel">
        {numeros.map(({ rotulo, valor, cor, icone, onClick, ativo, dica }) => {
          const conteudo = (
            <>
              <span className="kpi-icon" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {icone}
                </svg>
              </span>
              <span className="kpi-text">
                <span className="kpi-label">{rotulo}</span>
                <strong className="kpi-number">{typeof valor === 'number' ? formatarNumero(valor) : valor}</strong>
              </span>
            </>
          );
          return onClick ? (
            <button
              key={rotulo}
              type="button"
              className={`kpi-item kpi-${cor}`}
              onClick={onClick}
              aria-pressed={ativo}
              title={dica ?? (ativo ? 'Remover filtro' : `Mostrar somente: ${rotulo}`)}
            >
              {conteudo}
            </button>
          ) : (
            <div key={rotulo} className={`kpi-item kpi-${cor}`}>
              {conteudo}
            </div>
          );
        })}
      </div>
    </>
  );
}
