import type { ReactNode } from 'react';
import './MenuLateral.css';

const ITENS = [
  {
    aba: 'dashboard',
    rotulo: 'Visão Geral',
    icone: <path d="M3 3h8v8H3zM13 3h8v5h-8zM13 12h8v9h-8zM3 15h8v6H3z" />,
  },
  {
    aba: 'consulta_estoque',
    rotulo: 'Consultar Produtos',
    icone: <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4" />,
  },
  {
    aba: 'cadastro_estoque',
    rotulo: 'Cadastrar Produto',
    icone: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8" />,
  },
  {
    aba: 'movimentacoes',
    rotulo: 'Entrada / Saída',
    icone: <path d="M7 20V4M3 8l4-4 4 4M17 4v16M13 16l4 4 4-4" />,
  },
  {
    aba: 'emprestimos',
    rotulo: 'Empréstimos',
    icone: <path d="M4 8h13l-4-4M20 16H7l4 4" />,
  },
  {
    aba: 'licencas',
    rotulo: 'Licenças',
    icone: <path d="M15 7a2 2 0 1 1 4 0 2 2 0 0 1-4 0zM21 2l-6.4 6.4A6 6 0 1 0 17 13l1-1v-2h2v-2h2V2z" />,
  },
  {
    aba: 'compras',
    rotulo: 'Lista de Compras',
    icone: <path d="M2 3h3l2.5 12h11L21 7H6M9 20h.01M17 20h.01" />,
  },
  {
    aba: 'relacao_ips',
    rotulo: 'Relação de IPs',
    icone: <path d="M4 4h16v11H4zM12 15v5M7 20h10" />,
  },
  {
    aba: 'backups',
    rotulo: 'Backups',
    icone: <path d="M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0" />,
  },
  {
    aba: 'historicos',
    rotulo: 'Históricos',
    icone: <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l4 2" />,
  },
] as const satisfies readonly { aba: string; rotulo: string; icone: ReactNode }[];

export type AbaDoMenu = (typeof ITENS)[number]['aba'];

interface MenuLateralProps {
  abaAtiva: string;
  onNavegar: (aba: AbaDoMenu) => void;
  problemasBackup: number;
  /** Licenças vencidas ou que renovam nos próximos 7 dias. */
  renovacoesLicencas: number;
}

export function MenuLateral({ abaAtiva, onNavegar, problemasBackup, renovacoesLicencas }: MenuLateralProps) {
  // as telas de histórico (historico_*) destacam o item "Históricos"
  const selecionada = abaAtiva.startsWith('historico') ? 'historicos' : abaAtiva;

  return (
    <nav className="menu-lateral">
      {ITENS.map(({ aba, rotulo, icone }) => (
        <button
          key={aba}
          type="button"
          className={`menu-item${selecionada === aba ? ' active' : ''}`}
          aria-current={selecionada === aba ? 'page' : undefined}
          onClick={() => onNavegar(aba)}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {icone}
          </svg>
          <span>{rotulo}</span>
          {aba === 'backups' && problemasBackup > 0 && (
            <span className="nav-problem-count" title="Backups com problema">
              {problemasBackup}
            </span>
          )}
          {aba === 'licencas' && renovacoesLicencas > 0 && (
            <span className="nav-problem-count" title="Licenças vencidas ou que renovam nos próximos 7 dias">
              {renovacoesLicencas}
            </span>
          )}
        </button>
      ))}
    </nav>
  );
}
