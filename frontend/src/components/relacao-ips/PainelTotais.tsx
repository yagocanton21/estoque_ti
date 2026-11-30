import type { ReactNode } from 'react';
import './KpisMaquinas.css';

export interface Total {
  rotulo: string;
  valor: number;
  cor: 'azul' | 'verde' | 'amarelo' | 'roxo';
  icone: ReactNode;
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
      <dl className="kpi-panel">
        {numeros.map(({ rotulo, valor, cor, icone }) => (
          <div key={rotulo} className={`kpi-item kpi-${cor}`}>
            <span className="kpi-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {icone}
              </svg>
            </span>
            <div>
              <dt>{rotulo}</dt>
              <dd>{valor}</dd>
            </div>
          </div>
        ))}
      </dl>
    </>
  );
}
