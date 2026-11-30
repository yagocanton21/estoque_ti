import type { EstatisticasIps } from './types';

interface KpisMaquinasProps {
  estatisticas: EstatisticasIps | null;
  /** Total encontrado quando há busca ou filtro; null sem filtro. */
  resultados: number | null;
}

export function KpisMaquinas({ estatisticas, resultados }: KpisMaquinasProps) {
  if (!estatisticas) return null;

  const numeros = [
    {
      rotulo: 'Máquinas',
      valor: estatisticas.total_maquinas,
      cor: 'azul',
      icone: <path d="M4 5h16v11H4zM2 20h20" />,
    },
    {
      rotulo: 'IPs atribuídos',
      valor: estatisticas.total_com_ip,
      cor: 'verde',
      icone: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />,
    },
    {
      rotulo: 'Usuários no AD',
      valor: estatisticas.total_com_ad,
      cor: 'amarelo',
      icone: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />,
    },
    {
      rotulo: 'Setores',
      valor: estatisticas.total_setores,
      cor: 'roxo',
      icone: <path d="M5 21V4h10v17M15 9h4v12M3 21h18M8 8h4M8 12h4M8 16h4" />,
    },
  ];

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
