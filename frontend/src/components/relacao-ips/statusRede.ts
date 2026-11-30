import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';

export type Categoria = 'maquina' | 'equipamento';
export type Situacao = 'online' | 'offline' | 'desconhecido' | 'sem_ip';
export type FiltroSituacao = 'online' | 'offline' | 'conflito';

export interface Conflito {
  ip: string;
  categoria: Categoria;
  id: number;
  nome: string;
}

export interface StatusRegistro {
  categoria: Categoria;
  id: number;
  tipo_id: number | null;
  situacao: Situacao;
  ultima_resposta_em: string | null;
  conflitos: Conflito[];
}

interface RespostaStatus {
  intervalo_minutos: number;
  verificado_em: string | null;
  registros: StatusRegistro[];
}

const INTERVALO_ATUALIZACAO_MS = 60_000;

/** Situação da rede, atualizada a cada minuto (a API faz os pings no intervalo dela). */
export function useStatusRede(categoria: Categoria, tipoId: number | null = null) {
  const [dados, setDados] = useState<RespostaStatus | null>(null);

  const recarregar = useCallback(async () => {
    try {
      const res = await axios.get<RespostaStatus>('/api/rede/status');
      setDados(res.data);
    } catch (err) {
      // sem o status a lista continua funcionando, só sem os indicadores
      console.error('Erro ao consultar a situação da rede:', err);
    }
  }, []);

  useEffect(() => {
    const primeira = window.setTimeout(recarregar, 0);
    const timer = window.setInterval(recarregar, INTERVALO_ATUALIZACAO_MS);
    return () => {
      window.clearTimeout(primeira);
      window.clearInterval(timer);
    };
  }, [recarregar]);

  return useMemo(() => {
    const registros = (dados?.registros ?? []).filter(
      (r) => r.categoria === categoria && (tipoId === null || r.tipo_id === tipoId),
    );
    return {
      porId: new Map(registros.map((r) => [r.id, r])),
      totais: {
        online: registros.filter((r) => r.situacao === 'online').length,
        offline: registros.filter((r) => r.situacao === 'offline').length,
        conflito: registros.filter((r) => r.conflitos.length > 0).length,
      },
      verificadoEm: dados?.verificado_em ?? null,
      recarregar,
    };
  }, [dados, categoria, tipoId, recarregar]);
}
