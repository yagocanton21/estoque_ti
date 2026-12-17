import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import type { Feedback } from '../FeedbackMessage';
import type { Maquina, EstatisticasIps } from './types';
import type { FiltroSituacao } from './statusRede';

/** Lista de máquinas do servidor: filtros, paginação e carregamento. */
export function useMaquinas(setFeedback: (feedback: Feedback) => void) {
  const [maquinas, setMaquinas] = useState<Maquina[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [limit, setLimit] = useState(25);

  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState<FiltroSituacao | null>(null);
  const [setorSelecionado, setSetorSelecionado] = useState('');
  const [setoresDisponiveis, setSetoresDisponiveis] = useState<string[]>([]);
  const [soSelecionado, setSoSelecionado] = useState('');
  const [officeSelecionado, setOfficeSelecionado] = useState('');
  const [antivirusSelecionado, setAntivirusSelecionado] = useState('');
  const [opcoesFiltro, setOpcoesFiltro] = useState<{
    sistemas_operacionais: string[];
    offices: string[];
    antivirus: string[];
  }>({
    sistemas_operacionais: [],
    offices: [],
    antivirus: [],
  });
  const [estatisticas, setEstatisticas] = useState<EstatisticasIps | null>(null);
  const [carregando, setCarregando] = useState(true);

  const carregarMetadados = useCallback(async () => {
    try {
      const [resSetores, resStats, resFiltros] = await Promise.all([
        axios.get('/api/relacao-ips/setores'),
        axios.get('/api/relacao-ips/estatisticas'),
        axios.get('/api/relacao-ips/filtros'),
      ]);
      setSetoresDisponiveis(resSetores.data);
      setEstatisticas(resStats.data);
      setOpcoesFiltro(resFiltros.data);
    } catch (err) {
      console.error('Erro ao carregar metadados de IPs:', err);
    }
  }, []);

  const carregarMaquinas = useCallback(
    async (
      pagina: number = page,
      termoBusca: string = busca,
      setor: string = setorSelecionado,
      itensPorPagina: number = limit
    ) => {
      setCarregando(true);
      try {
        const skip = (pagina - 1) * itensPorPagina;
        const params = new URLSearchParams();
        params.append('skip', String(skip));
        params.append('limit', String(itensPorPagina));
        if (termoBusca.trim()) params.append('q', termoBusca.trim());
        if (setor.trim()) params.append('setor', setor.trim());
        if (soSelecionado) params.append('sistema_operacional', soSelecionado);
        if (officeSelecionado) params.append('office', officeSelecionado);
        if (antivirusSelecionado) params.append('antivirus', antivirusSelecionado);
        if (situacao) params.append('situacao', situacao);

        const res = await axios.get(`/api/relacao-ips/?${params.toString()}`);
        setMaquinas(res.data.items);
        setTotal(res.data.total);
        setTotalPages(res.data.total_paginas);
      } catch (err) {
        console.error('Erro ao listar máquinas:', err);
        setFeedback({ type: 'error', text: 'Não foi possível carregar a relação de IPs e máquinas.' });
      } finally {
        setCarregando(false);
      }
    },
    [page, busca, setorSelecionado, soSelecionado, officeSelecionado, antivirusSelecionado, situacao, limit, setFeedback]
  );

  useEffect(() => {
    carregarMetadados();
  }, [carregarMetadados]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      carregarMaquinas(page, busca, setorSelecionado);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [page, busca, setorSelecionado, soSelecionado, officeSelecionado, antivirusSelecionado, carregarMaquinas]);

  const filtrosAtivos = [setorSelecionado, soSelecionado, officeSelecionado, antivirusSelecionado].filter(Boolean).length;
  const temFiltro = Boolean(busca.trim()) || filtrosAtivos > 0 || situacao !== null;

  const limparFiltros = () => {
    setBusca('');
    setSetorSelecionado('');
    setSoSelecionado('');
    setOfficeSelecionado('');
    setAntivirusSelecionado('');
    setSituacao(null);
    setPage(1);
  };

  return {
    maquinas,
    total,
    carregando,
    estatisticas,
    page,
    setPage,
    totalPages,
    limit,
    setLimit,
    situacao,
    setSituacao,
    temFiltro,
    limparFiltros,
    carregarMaquinas,
    carregarMetadados,
    // props do FiltrosMaquinas
    filtros: {
      busca,
      setBusca,
      filtrosAtivos,
      setoresDisponiveis,
      setorSelecionado,
      setSetorSelecionado,
      opcoesFiltro,
      soSelecionado,
      setSoSelecionado,
      officeSelecionado,
      setOfficeSelecionado,
      antivirusSelecionado,
      setAntivirusSelecionado,
    },
  };
}
