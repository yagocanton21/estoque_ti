import type { EstatisticasIps } from './types';
import { PainelTotais, type Total } from './PainelTotais';

interface KpisMaquinasProps {
  estatisticas: EstatisticasIps | null;
  /** Total encontrado quando há busca ou filtro; null sem filtro. */
  resultados: number | null;
  /** Cartões de online, sem resposta e IPs repetidos. */
  rede: Total[];
}

export function KpisMaquinas({ estatisticas, resultados, rede }: KpisMaquinasProps) {
  if (!estatisticas) return null;

  const numeros: Total[] = [
    {
      rotulo: 'Máquinas',
      valor: estatisticas.total_maquinas,
      cor: 'azul',
      icone: <path d="M4 5h16v11H4zM2 20h20" />,
    },
    ...rede,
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

  return <PainelTotais numeros={numeros} resultados={resultados} />;
}
