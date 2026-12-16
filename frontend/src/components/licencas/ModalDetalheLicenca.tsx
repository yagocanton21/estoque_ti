import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { formatarDataCurta, formatarMoeda } from '../../utils/formatters';
import {
  FERRAMENTAS,
  POR_CICLO,
  STATUS,
  TIPOS,
  dadosDaAssinatura,
  descreverPagamento,
  descreverCobranca,
  descreverPrazo,
  mensagemDeErro,
  situacaoRenovacao,
  type Assinatura,
  type AssinaturaDetalhe,
  type Membro,
} from './types';

// busca sem diferenciar maiúscula nem acento
const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

// cabe na janela sem rolar: desconta o que não é lista e divide pela altura da linha
const pessoasQueCabem = () => Math.min(10, Math.max(5, Math.floor((window.innerHeight - 400) / 40)));

interface ModalDetalheLicencaProps {
  assinaturaId: number;
  sugestoesPessoas: string[];
  onClose: () => void;
  onEditar: (assinatura: Assinatura) => void;
  /** Avisa a lista que algo mudou. */
  onAlterada: () => void;
  onExcluida: (nome: string) => void;
}

export function ModalDetalheLicenca({
  assinaturaId,
  sugestoesPessoas,
  onClose,
  onEditar,
  onAlterada,
  onExcluida,
}: ModalDetalheLicencaProps) {
  const [assinatura, setAssinatura] = useState<AssinaturaDetalhe | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(pessoasQueCabem);
  const [novaPessoa, setNovaPessoa] = useState('');
  const [novaConta, setNovaConta] = useState('');
  const [edicao, setEdicao] = useState<{ id: number; pessoa: string; conta: string } | null>(null);
  const emEnvioRef = useRef(false);

  const carregar = useCallback(async () => {
    try {
      const resposta = await axios.get<AssinaturaDetalhe>(`/api/licencas/${assinaturaId}`);
      setAssinatura(resposta.data);
    } catch (error) {
      setErro(mensagemDeErro(error, 'Não foi possível carregar a licença.'));
    }
  }, [assinaturaId]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    const fecharComEsc = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', fecharComEsc);
    return () => document.removeEventListener('keydown', fecharComEsc);
  }, [onClose]);

  useEffect(() => {
    const ajustar = () => setPorPagina(pessoasQueCabem());
    window.addEventListener('resize', ajustar);
    return () => window.removeEventListener('resize', ajustar);
  }, []);

  // uma ação por vez; recarrega o detalhe e avisa a lista no fim
  const executar = async (acao: () => Promise<unknown>, padraoErro: string) => {
    if (emEnvioRef.current) return false;
    emEnvioRef.current = true;
    setOcupado(true);
    setErro(null);
    try {
      await acao();
      await carregar();
      onAlterada();
      return true;
    } catch (error) {
      setErro(mensagemDeErro(error, padraoErro));
      return false;
    } finally {
      emEnvioRef.current = false;
      setOcupado(false);
    }
  };

  const adicionarMembro = async (evento: React.FormEvent) => {
    evento.preventDefault();
    const pessoa = novaPessoa.trim();
    if (pessoa.length < 2) {
      setErro('Informe o nome da pessoa com pelo menos 2 caracteres.');
      return;
    }
    const ok = await executar(
      () => axios.post(`/api/licencas/${assinaturaId}/membros`, { pessoa, conta_usada: novaConta.trim() || null }),
      'Não foi possível adicionar o membro.',
    );
    if (ok) {
      setNovaPessoa('');
      setNovaConta('');
    }
  };

  const salvarMembro = async (evento: React.FormEvent, membro: Membro) => {
    evento.preventDefault();
    if (!edicao) return;
    const pessoa = edicao.pessoa.trim();
    if (pessoa.length < 2) {
      setErro('Informe o nome da pessoa com pelo menos 2 caracteres.');
      return;
    }
    const ok = await executar(
      // "desde" vai junto para a edição não apagar a data
      () => axios.put(`/api/licencas/${assinaturaId}/membros/${membro.id}`, {
        pessoa,
        conta_usada: edicao.conta.trim() || null,
        desde: membro.desde,
      }),
      'Não foi possível salvar o membro.',
    );
    if (ok) setEdicao(null);
  };

  const removerMembro = (id: number, pessoa: string) => {
    if (!confirm(`Remover ${pessoa} desta licença?`)) return;
    executar(() => axios.delete(`/api/licencas/${assinaturaId}/membros/${id}`), 'Não foi possível remover o membro.');
  };

  const mudarStatus = (status: 'ativa' | 'cancelada') => {
    if (!assinatura) return;
    if (status === 'cancelada' && !confirm(`Cancelar a licença “${assinatura.nome}”? Os membros continuam registrados.`)) return;
    executar(
      () => axios.put(`/api/licencas/${assinaturaId}`, { ...dadosDaAssinatura(assinatura), status }),
      'Não foi possível alterar a situação.',
    );
  };

  const excluir = async () => {
    if (!assinatura || emEnvioRef.current) return;
    if (!confirm(`Excluir “${assinatura.nome}” e todos os membros? Use só para cadastros errados. Para parar de pagar, cancele.`)) return;
    emEnvioRef.current = true;
    setOcupado(true);
    try {
      await axios.delete(`/api/licencas/${assinaturaId}`);
      onExcluida(assinatura.nome);
    } catch (error) {
      setErro(mensagemDeErro(error, 'Não foi possível excluir a licença.'));
    } finally {
      emEnvioRef.current = false;
      setOcupado(false);
    }
  };

  const vagasLivres = assinatura ? assinatura.vagas - assinatura.membros.length : 0;
  const renovacao = assinatura ? situacaoRenovacao(assinatura) : 'normal';

  const termo = semAcento(busca.trim());
  const membrosVisiveis = (assinatura?.membros ?? []).filter((membro) =>
    semAcento(`${membro.pessoa} ${membro.conta_usada ?? ''}`).includes(termo),
  );
  const totalPaginas = Math.max(1, Math.ceil(membrosVisiveis.length / porPagina));
  // remover a última pessoa de uma página volta para a anterior
  const paginaAtual = Math.min(pagina, totalPaginas);
  const membrosDaPagina = membrosVisiveis.slice((paginaAtual - 1) * porPagina, paginaAtual * porPagina);

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className={`edit-modal licenca-modal${assinatura && assinatura.tipo !== 'individual' ? ' licenca-modal-largo' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="licenca-detalhe-titulo"
        onMouseDown={(evento) => evento.stopPropagation()}
      >
        <div className="edit-modal-header">
          <div className="licenca-detalhe-titulo">
            <span>{assinatura ? `${FERRAMENTAS[assinatura.ferramenta]} · ${assinatura.plano}` : 'Licença'}</span>
            <h2 id="licenca-detalhe-titulo">{assinatura?.nome ?? 'Carregando...'}</h2>
          </div>
          <button className="modal-close" type="button" onClick={onClose} aria-label="Fechar">
            ×
          </button>
        </div>

        {erro && <p className="licenca-erro" role="alert">{erro}</p>}

        {assinatura && (
          <>
            <div className={assinatura.tipo === 'individual' ? undefined : 'licenca-colunas'}>
              <dl className="licenca-dados">
                <div>
                  <dt>Situação</dt>
                  <dd><span className={`licenca-status licenca-status-${assinatura.status}`}>{STATUS[assinatura.status]}</span></dd>
                </div>
                <div>
                  <dt>Tipo</dt>
                  <dd>{TIPOS[assinatura.tipo]}</dd>
                </div>
                <div>
                  <dt>Valor</dt>
                  <dd>
                    {formatarMoeda(assinatura.valor)}{POR_CICLO[assinatura.ciclo]}
                    {assinatura.ciclo === 'anual' && <small>{formatarMoeda(assinatura.custo_mensal)}/mês em média</small>}
                  </dd>
                </div>
                {assinatura.tipo !== 'individual' && (
                <div>
                  <dt>Custo por pessoa</dt>
                  <dd>{assinatura.custo_por_pessoa === null ? 'Ninguém cadastrado' : `${formatarMoeda(assinatura.custo_por_pessoa)}/mês`}</dd>
                </div>
                )}
                <div>
                  <dt>Pagamento</dt>
                  <dd>{descreverPagamento(assinatura)}</dd>
                </div>
                <div>
                  <dt>Responsável</dt>
                  <dd>{assinatura.responsavel_pagamento || '-'}</dd>
                </div>
                <div>
                  <dt>Próxima renovação</dt>
                  <dd className={`licenca-renovacao-${renovacao}`}>
                    {descreverCobranca(assinatura) ?? '-'}
                    {assinatura.proxima_cobranca && <small>{descreverPrazo(assinatura.proxima_cobranca)}</small>}
                  </dd>
                </div>
                <div>
                  <dt>Conta titular</dt>
                  <dd>{assinatura.conta_titular}</dd>
                </div>
                {assinatura.observacao && (
                  <div className="licenca-dados-largo">
                    <dt>Observação</dt>
                    <dd className="licenca-observacao">{assinatura.observacao}</dd>
                  </div>
                )}
              </dl>

              {assinatura.tipo !== 'individual' && (
              <section className="licenca-membros" aria-labelledby="licenca-membros-titulo">
                <h3 id="licenca-membros-titulo">
                  Quem usa <small>{assinatura.membros.length}/{assinatura.vagas} {assinatura.vagas === 1 ? 'vaga' : 'vagas'}</small>
                </h3>
                {assinatura.membros.length > 0 && (
                  <input
                    type="search"
                    className="licencas-busca"
                    value={busca}
                    onChange={(e) => { setBusca(e.target.value); setPagina(1); }}
                    placeholder="Buscar por nome ou conta..."
                    aria-label="Buscar quem usa"
                  />
                )}
                {assinatura.membros.length === 0 ? (
                  <p className="licenca-sem-membros">Ninguém cadastrado. Digite abaixo o nome de quem usa esta licença e clique em Adicionar.</p>
                ) : membrosVisiveis.length === 0 ? (
                  <p className="licenca-sem-membros">Ninguém encontrado.</p>
                ) : (
                  <ul>
                    {membrosDaPagina.map((membro) => (
                      <li key={membro.id}>
                        {edicao?.id === membro.id ? (
                          <form className="licenca-membro-linha licenca-membro-edicao" onSubmit={(e) => salvarMembro(e, membro)}>
                            <input
                              value={edicao.pessoa}
                              onChange={(e) => setEdicao({ ...edicao, pessoa: e.target.value })}
                              aria-label="Nome de quem usa"
                              maxLength={150}
                              autoComplete="off"
                              autoFocus
                            />
                            <input
                              value={edicao.conta}
                              onChange={(e) => setEdicao({ ...edicao, conta: e.target.value })}
                              placeholder="Conta usada (opcional)"
                              aria-label="Conta usada"
                              maxLength={150}
                              autoComplete="off"
                            />
                            <span className="licenca-membro-botoes">
                              <button type="submit" className="btn btn-primary licenca-remover-membro" disabled={ocupado}>
                                Salvar
                              </button>
                              <button type="button" className="btn btn-outline licenca-remover-membro" onClick={() => setEdicao(null)} disabled={ocupado}>
                                Cancelar
                              </button>
                            </span>
                          </form>
                        ) : (
                          <>
                            <div>
                              <strong>{membro.pessoa}</strong>
                              {membro.conta_usada && <small>{membro.conta_usada}</small>}
                            </div>
                            <span className="licenca-membro-botoes">
                              <button
                                type="button"
                                className="btn btn-outline licenca-remover-membro"
                                onClick={() => {
                                  setErro(null);
                                  setEdicao({ id: membro.id, pessoa: membro.pessoa, conta: membro.conta_usada ?? '' });
                                }}
                                disabled={ocupado}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline licenca-remover-membro"
                                onClick={() => removerMembro(membro.id, membro.pessoa)}
                                disabled={ocupado}
                              >
                                Remover
                              </button>
                            </span>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                {totalPaginas > 1 && (
                  <nav className="licencas-paginas licenca-membros-paginas" aria-label="Páginas de quem usa">
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setPagina(paginaAtual - 1)} disabled={paginaAtual === 1}>
                      Anterior
                    </button>
                    <span>Página {paginaAtual} de {totalPaginas}</span>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setPagina(paginaAtual + 1)} disabled={paginaAtual === totalPaginas}>
                      Próxima
                    </button>
                  </nav>
                )}

                {vagasLivres > 0 && (
                  <form className="licenca-membro-linha" onSubmit={adicionarMembro}>
                    <input
                      value={novaPessoa}
                      onChange={(e) => setNovaPessoa(e.target.value)}
                      placeholder="Nome de quem usa"
                      aria-label="Nome do novo membro"
                      list="licenca-detalhe-pessoas"
                      maxLength={150}
                      autoComplete="off"
                    />
                    <input
                      value={novaConta}
                      onChange={(e) => setNovaConta(e.target.value)}
                      placeholder="Conta usada (opcional)"
                      aria-label="Conta usada pelo novo membro"
                      maxLength={150}
                      autoComplete="off"
                    />
                    <button type="submit" className="btn btn-primary" disabled={ocupado}>
                      Adicionar
                    </button>
                    <datalist id="licenca-detalhe-pessoas">
                      {sugestoesPessoas.map((pessoa) => (
                        <option key={pessoa} value={pessoa} />
                      ))}
                    </datalist>
                  </form>
                )}

                {assinatura.membros_removidos.length > 0 && (
                  <details className="licenca-removidos">
                    <summary>Removidos ({assinatura.membros_removidos.length})</summary>
                    <ul>
                      {assinatura.membros_removidos.map((membro) => (
                        <li key={membro.id}>
                          <span>{membro.pessoa}</span>
                          <small>removido em {formatarDataCurta(membro.removido_em)}</small>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </section>
              )}

              <div className="edit-modal-actions">
                <button type="button" className="btn btn-outline danger-outline-button" onClick={excluir} disabled={ocupado}>
                  Excluir
                </button>
                <div className="edit-modal-primary-actions">
                  {assinatura.status === 'cancelada' ? (
                    <button type="button" className="btn btn-outline" onClick={() => mudarStatus('ativa')} disabled={ocupado}>
                      Reativar
                    </button>
                  ) : (
                    <button type="button" className="btn btn-outline" onClick={() => mudarStatus('cancelada')} disabled={ocupado}>
                      Cancelar licença
                    </button>
                  )}
                  <button type="button" className="btn btn-primary" onClick={() => onEditar(assinatura)} disabled={ocupado}>
                    Editar
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
