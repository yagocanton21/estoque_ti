import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { FeedbackMessage, type Feedback } from '../FeedbackMessage';
import { PainelTotais, type Total } from '../relacao-ips/PainelTotais';
import { formatarMoeda } from '../../utils/formatters';
import { ModalLicenca } from './ModalLicenca';
import { ModalDetalheLicenca } from './ModalDetalheLicenca';
import {
  FERRAMENTAS,
  FORMAS_PAGAMENTO,
  POR_CICLO,
  STATUS,
  TIPOS,
  descreverPagamento,
  descreverPrazo,
  formatarDataSimples,
  mensagemDeErro,
  situacaoRenovacao,
  type Assinatura,
  type DadosAssinatura,
  type NovoMembro,
  type ResumoLicencas,
} from './types';
import './Licencas.css';

interface LicencasProps {
  /** Avisa o App para atualizar o contador de renovações do menu. */
  onAtualizado: () => void;
}

type Formulario = { assinatura: Assinatura | null } | null;

const MEMBROS_VISIVEIS = 3;

export function Licencas({ onAtualizado }: LicencasProps) {
  const [assinaturas, setAssinaturas] = useState<Assinatura[]>([]);
  const [resumo, setResumo] = useState<ResumoLicencas | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busca, setBusca] = useState('');
  const [ferramenta, setFerramenta] = useState('');
  const [status, setStatus] = useState('');
  const [formaPagamento, setFormaPagamento] = useState('');
  const [formulario, setFormulario] = useState<Formulario>(null);
  const [detalheId, setDetalheId] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erroFormulario, setErroFormulario] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const emEnvioRef = useRef(false);
  const botaoNovoRef = useRef<HTMLButtonElement>(null);

  const filtrando = Boolean(busca.trim() || ferramenta || status || formaPagamento);

  // lista e totais recarregam juntos; a busca espera 300 ms
  useEffect(() => {
    const parametros = new URLSearchParams();
    if (busca.trim()) parametros.set('q', busca.trim());
    if (ferramenta) parametros.set('ferramenta', ferramenta);
    if (status) parametros.set('status', status);
    if (formaPagamento) parametros.set('forma_pagamento', formaPagamento);

    let cancelado = false;
    const timeout = window.setTimeout(() => {
      Promise.all([
        axios.get<Assinatura[]>(`/api/licencas/?${parametros}`),
        axios.get<ResumoLicencas>('/api/licencas/resumo'),
      ])
        .then(([lista, totais]) => {
          if (cancelado) return;
          setAssinaturas(lista.data);
          setResumo(totais.data);
        })
        .catch((error) => {
          console.error('Erro ao buscar licenças:', error);
          if (!cancelado) setFeedback({ type: 'error', text: 'Não foi possível carregar as licenças. Tente novamente.' });
        })
        .finally(() => {
          if (!cancelado) setCarregando(false);
        });
    }, 300);

    return () => {
      cancelado = true;
      window.clearTimeout(timeout);
    };
  }, [busca, ferramenta, status, formaPagamento, versao]);

  const recarregar = useCallback(() => {
    setCarregando(true);
    setVersao((v) => v + 1);
    onAtualizado();
  }, [onAtualizado]);

  const sugestoesPessoas = useMemo(() => {
    const nomes = new Map<string, string>();
    assinaturas.forEach((a) => a.membros.forEach((m) => nomes.set(m.pessoa.toLocaleLowerCase('pt-BR'), m.pessoa)));
    return [...nomes.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [assinaturas]);

  const abrirNovo = () => {
    setErroFormulario(null);
    setFeedback(null);
    setFormulario({ assinatura: null });
  };

  const fecharFormulario = () => {
    setFormulario(null);
    botaoNovoRef.current?.focus();
  };

  const salvar = async (dados: DadosAssinatura, membros: NovoMembro[]) => {
    if (emEnvioRef.current || !formulario) return;
    emEnvioRef.current = true;
    setSalvando(true);
    setErroFormulario(null);
    const editando = formulario.assinatura;
    try {
      if (editando) {
        await axios.put(`/api/licencas/${editando.id}`, dados);
      } else {
        await axios.post('/api/licencas/', { ...dados, membros });
      }
      setFormulario(null);
      // depois de editar, volta para o detalhe da mesma licença
      if (editando) setDetalheId(editando.id);
      setFeedback({ type: 'success', text: editando ? `“${dados.nome}” atualizada.` : `“${dados.nome}” cadastrada.` });
      recarregar();
    } catch (error) {
      console.error('Erro ao salvar licença:', error);
      setErroFormulario(mensagemDeErro(error, 'Não foi possível salvar a licença.'));
    } finally {
      emEnvioRef.current = false;
      setSalvando(false);
    }
  };

  const limparFiltros = () => {
    setBusca('');
    setFerramenta('');
    setStatus('');
    setFormaPagamento('');
  };

  const totais: Total[] = resumo
    ? [
        {
          rotulo: 'Custo mensal',
          valor: formatarMoeda(resumo.custo_mensal),
          cor: 'azul',
          icone: <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />,
        },
        {
          rotulo: 'Licenças ativas',
          valor: resumo.assinaturas_ativas,
          cor: 'verde',
          icone: <path d="M4 7h16v12H4zM8 7V5h8v2M4 12h16" />,
        },
        {
          rotulo: 'Pessoas',
          valor: resumo.pessoas_atendidas,
          cor: 'roxo',
          icone: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />,
        },
      ]
    : [];

  return (
    <>
      <div className="licencas-header">
        <div>
          <h1>Licenças</h1>
          <p>Assinaturas de ferramentas de IA: quem usa, quanto custa e como é paga.</p>
        </div>
        <button ref={botaoNovoRef} type="button" className="btn btn-primary" onClick={abrirNovo}>
          + Nova licença
        </button>
      </div>

      <FeedbackMessage feedback={feedback} onDismiss={() => setFeedback(null)} />

      {resumo && (
        <div className="licencas-totais">
          <PainelTotais numeros={totais} resultados={filtrando ? assinaturas.length : null} />
        </div>
      )}

      <div className="licencas-filtros">
        <input
          type="search"
          className="licencas-busca"
          value={busca}
          onChange={(e) => { setBusca(e.target.value); setCarregando(true); }}
          placeholder="Buscar por nome, plano, conta ou pessoa..."
          aria-label="Buscar licenças"
        />
        {([
          ['Ferramenta', ferramenta, setFerramenta, FERRAMENTAS, 'Todas'],
          ['Situação', status, setStatus, STATUS, 'Sem as canceladas'],
          ['Pagamento', formaPagamento, setFormaPagamento, FORMAS_PAGAMENTO, 'Todos'],
        ] as [string, string, (v: string) => void, Record<string, string>, string][]).map(([rotulo, valor, setValor, opcoes, todos]) => (
          <label key={rotulo} className="filter-panel-field licencas-filtro">
            <span>{rotulo}</span>
            <select value={valor} onChange={(e) => { setValor(e.target.value); setCarregando(true); }}>
              <option value="">{todos}</option>
              {Object.entries(opcoes).map(([chave, texto]) => (
                <option key={chave} value={chave}>{texto}</option>
              ))}
            </select>
          </label>
        ))}
        {filtrando && (
          <button type="button" className="btn btn-outline" onClick={limparFiltros}>
            Limpar
          </button>
        )}
      </div>

      <div className={`licencas-lista${carregando ? ' atualizando' : ''}`} aria-busy={carregando}>
        {carregando && assinaturas.length === 0 && !resumo ? (
          <p className="licencas-vazio">Carregando licenças...</p>
        ) : assinaturas.length === 0 ? (
          <div className="licencas-vazio">
            {filtrando ? (
              <p>Nenhuma licença encontrada com esses filtros.</p>
            ) : (
              <>
                <p>Nenhuma licença cadastrada.</p>
                <button type="button" className="btn btn-primary" onClick={abrirNovo}>
                  Cadastrar a primeira
                </button>
              </>
            )}
          </div>
        ) : (
          assinaturas.map((assinatura) => {
            const renovacao = situacaoRenovacao(assinatura);
            const visiveis = assinatura.membros.slice(0, MEMBROS_VISIVEIS);
            const restantes = assinatura.membros.length - visiveis.length;
            return (
              <button
                key={assinatura.id}
                type="button"
                className={`licenca-card licenca-${assinatura.ferramenta} licenca-card-${assinatura.status}`}
                onClick={() => setDetalheId(assinatura.id)}
              >
                <span className="licenca-card-nome">
                  <span className="licenca-ferramenta">{FERRAMENTAS[assinatura.ferramenta]} · {assinatura.plano}</span>
                  <strong>{assinatura.nome}</strong>
                </span>

                {assinatura.tipo === 'individual' ? (
                  <span className="licenca-card-membros">
                    <span className="licenca-ocupacao">Individual</span>
                    <span className="licenca-pessoas">{assinatura.conta_titular}</span>
                  </span>
                ) : (
                <span className="licenca-card-membros">
                  <span className="licenca-ocupacao">
                    {TIPOS[assinatura.tipo]} · {assinatura.membros.length}/{assinatura.vagas} {assinatura.vagas === 1 ? 'vaga' : 'vagas'}
                  </span>
                  <span className="licenca-pessoas">
                    {assinatura.membros.length === 0
                      ? 'Ninguém cadastrado'
                      : visiveis.map((m) => m.pessoa).join(', ') + (restantes > 0 ? ` +${restantes}` : '')}
                  </span>
                </span>
                )}

                <span className="licenca-card-valor">
                  <strong>{formatarMoeda(assinatura.valor)}{POR_CICLO[assinatura.ciclo]}</strong>
                  <small>{descreverPagamento(assinatura)}</small>
                </span>

                <span className={`licenca-card-renovacao licenca-renovacao-${renovacao}`}>
                  <span className="licenca-rotulo">Renova</span>
                  {assinatura.proxima_renovacao ? (
                    <>
                      {formatarDataSimples(assinatura.proxima_renovacao)}
                      <small>{descreverPrazo(assinatura.proxima_renovacao)}</small>
                    </>
                  ) : (
                    <small>sem data</small>
                  )}
                </span>

                <span className={`licenca-status licenca-status-${assinatura.status}`}>{STATUS[assinatura.status]}</span>
              </button>
            );
          })
        )}
      </div>

      {formulario && (
        <ModalLicenca
          assinatura={formulario.assinatura}
          salvando={salvando}
          erro={erroFormulario}
          sugestoesPessoas={sugestoesPessoas}
          onClose={fecharFormulario}
          onSalvar={salvar}
        />
      )}

      {detalheId !== null && !formulario && (
        <ModalDetalheLicenca
          assinaturaId={detalheId}
          sugestoesPessoas={sugestoesPessoas}
          onClose={() => setDetalheId(null)}
          onAlterada={recarregar}
          onEditar={(assinatura) => {
            setErroFormulario(null);
            setDetalheId(null);
            setFormulario({ assinatura });
          }}
          onExcluida={(nome) => {
            setDetalheId(null);
            setFeedback({ type: 'success', text: `“${nome}” excluída.` });
            recarregar();
          }}
        />
      )}
    </>
  );
}
