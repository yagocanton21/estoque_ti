import type { Total } from './PainelTotais';
import type { FiltroSituacao } from './statusRede';

/** Cartões clicáveis do painel que filtram a lista pela situação na rede. */
export function totaisDaRede(
  totais: Record<FiltroSituacao, number>,
  ativo: FiltroSituacao | null,
  alternar: (filtro: FiltroSituacao | null) => void,
): Total[] {
  const cartoes = [
    { filtro: 'online', rotulo: 'Online', cor: 'verde', icone: <path d="M20 6 9 17l-5-5" /> },
    { filtro: 'offline', rotulo: 'Sem resposta', cor: 'vermelho', icone: <path d="M18 6 6 18M6 6l12 12" /> },
    {
      filtro: 'conflito',
      rotulo: 'IPs repetidos',
      cor: 'amarelo',
      icone: <path d="M12 3 2 20h20zM12 10v4M12 17h.01" />,
    },
  ] as const;

  return cartoes.map(({ filtro, ...cartao }) => ({
    ...cartao,
    valor: totais[filtro],
    ativo: ativo === filtro,
    onClick: () => alternar(ativo === filtro ? null : filtro),
  }));
}
