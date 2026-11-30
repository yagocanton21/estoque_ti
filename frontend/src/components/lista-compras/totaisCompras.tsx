import type { Total } from '../relacao-ips/PainelTotais';
import { formatarMoeda } from '../../utils/formatters';

export type FiltroStatus = 'todos' | 'pendente' | 'comprado';

export interface MetricasCompras {
  total_pendentes: number;
  total_comprados: number;
  total_entregues: number;
  valor_total_estimado: number;
}

/** Cartões do topo. Pendentes e A caminho filtram a lista; clicar de novo remove o filtro. */
export function totaisDeCompras(
  metricas: MetricasCompras,
  filtro: FiltroStatus,
  onFiltrar: (filtro: FiltroStatus) => void,
): Total[] {
  const alternar = (status: FiltroStatus) => () => onFiltrar(filtro === status ? 'todos' : status);

  return [
    {
      rotulo: 'Pendentes',
      valor: metricas.total_pendentes,
      cor: 'amarelo',
      icone: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2" />,
      onClick: alternar('pendente'),
      ativo: filtro === 'pendente',
    },
    {
      rotulo: 'A caminho',
      valor: metricas.total_comprados,
      cor: 'azul',
      icone: <path d="M2 5h12v11H2zM14 9h4l4 4v3h-8M6 19h.01M18 19h.01" />,
      onClick: alternar('comprado'),
      ativo: filtro === 'comprado',
    },
    {
      rotulo: 'Valor estimado',
      valor: formatarMoeda(metricas.valor_total_estimado),
      cor: 'verde',
      icone: <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />,
    },
    {
      rotulo: 'Entregues',
      valor: metricas.total_entregues,
      cor: 'roxo',
      icone: <path d="M21 11v1a9 9 0 1 1-5.3-8.2M22 4 12 14l-3-3" />,
    },
  ];
}
