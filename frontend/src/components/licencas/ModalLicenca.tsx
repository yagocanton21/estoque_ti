import { useEffect, useState } from 'react';
import { converterMoeda } from '../orcamento/types';
import {
  CICLOS,
  FERRAMENTAS,
  FORMAS_PAGAMENTO,
  STATUS,
  TIPOS,
  pagaComCartao,
  type Assinatura,
  type Ciclo,
  type DadosAssinatura,
  type Ferramenta,
  type FormaPagamento,
  type NovoMembro,
  type StatusAssinatura,
  type TipoAssinatura,
} from './types';
import '../estoque/FormEstoque.css';

interface ModalLicencaProps {
  /** Sem assinatura: cadastro novo, com a lista de membros. */
  assinatura: Assinatura | null;
  salvando: boolean;
  erro: string | null;
  sugestoesPessoas: string[];
  onClose: () => void;
  onSalvar: (dados: DadosAssinatura, membros: NovoMembro[]) => void;
}

const opcoes = <T extends string>(rotulos: Record<T, string>) =>
  (Object.entries(rotulos) as [T, string][]).map(([valor, rotulo]) => (
    <option key={valor} value={valor}>{rotulo}</option>
  ));

function valorParaTexto(valor: number | undefined): string {
  return valor === undefined ? '' : valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function ModalLicenca({ assinatura, salvando, erro, sugestoesPessoas, onClose, onSalvar }: ModalLicencaProps) {
  const editando = assinatura !== null;
  const [ferramenta, setFerramenta] = useState<Ferramenta>(assinatura?.ferramenta ?? 'claude');
  const [nome, setNome] = useState(assinatura?.nome ?? '');
  const [plano, setPlano] = useState(assinatura?.plano ?? '');
  const [tipo, setTipo] = useState<TipoAssinatura>(assinatura?.tipo ?? 'individual');
  const [vagas, setVagas] = useState(String(assinatura?.vagas ?? 1));
  const [contaTitular, setContaTitular] = useState(assinatura?.conta_titular ?? '');
  const [valor, setValor] = useState(valorParaTexto(assinatura?.valor));
  const [valorPorVaga, setValorPorVaga] = useState(valorParaTexto(assinatura?.valor_por_vaga ?? undefined));
  const [ciclo, setCiclo] = useState<Ciclo>(assinatura?.ciclo ?? 'mensal');
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>(assinatura?.forma_pagamento ?? 'cartao_empresa');
  const [cartaoFinal, setCartaoFinal] = useState(assinatura?.cartao_final ?? '');
  const [formaOutra, setFormaOutra] = useState(assinatura?.forma_pagamento_outra ?? '');
  const [responsavel, setResponsavel] = useState(assinatura?.responsavel_pagamento ?? '');
  const [renovacao, setRenovacao] = useState(assinatura?.proxima_renovacao ?? '');
  const [diaCobranca, setDiaCobranca] = useState(assinatura?.dia_cobranca ? String(assinatura.dia_cobranca) : '');
  const [status, setStatus] = useState<StatusAssinatura>(assinatura?.status ?? 'ativa');
  const [observacao, setObservacao] = useState(assinatura?.observacao ?? '');
  const [membros, setMembros] = useState<NovoMembro[]>([]);
  const [erroLocal, setErroLocal] = useState<string | null>(null);

  useEffect(() => {
    const fecharComEsc = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', fecharComEsc);
    return () => document.removeEventListener('keydown', fecharComEsc);
  }, [onClose]);

  const individual = tipo === 'individual';
  const totalVagas = individual ? 1 : Math.max(1, Number.parseInt(vagas, 10) || 1);
  const comCartao = pagaComCartao(formaPagamento);
  const semVagas = membros.length >= totalVagas;
  // com valor por vaga, o total é calculado e o campo Valor fica travado
  const porVaga = !individual && valorPorVaga.trim() ? converterMoeda(valorPorVaga) : null;
  const totalCalculado =
    porVaga !== null && Number.isFinite(porVaga) && porVaga > 0
      ? Math.round(Math.round(porVaga * 100) * totalVagas) / 100
      : null;

  const trocarTipo = (novo: TipoAssinatura) => {
    setTipo(novo);
    // licença individual não tem lista de quem usa: a pessoa vai no nome
    if (novo === 'individual') {
      setVagas('1');
      setMembros([]);
    } else if (membros.length === 0) {
      setMembros([{ pessoa: '', conta_usada: null }]);
    }
  };

  const trocarForma = (nova: FormaPagamento) => {
    setFormaPagamento(nova);
    if (!pagaComCartao(nova)) setCartaoFinal('');
  };

  const alterarMembro = (indice: number, campo: keyof NovoMembro, texto: string) => {
    setMembros((atuais) => atuais.map((membro, i) => (i === indice ? { ...membro, [campo]: texto } : membro)));
  };

  const enviar = (evento: React.FormEvent) => {
    evento.preventDefault();
    if (porVaga !== null && totalCalculado === null) {
      setErroLocal('O valor por vaga deve ser maior que zero. Ex: 110,88');
      return;
    }
    const numero = totalCalculado ?? converterMoeda(valor);
    if (!Number.isFinite(numero) || numero <= 0) {
      setErroLocal('Informe um valor maior que zero. Ex: 110,00');
      return;
    }
    const membrosPreenchidos = (individual ? [] : membros)
      .map((membro) => ({ pessoa: membro.pessoa.trim(), conta_usada: membro.conta_usada?.trim() || null }))
      .filter((membro) => membro.pessoa);
    if (membrosPreenchidos.length > totalVagas) {
      setErroLocal(`Há ${membrosPreenchidos.length} membros para ${totalVagas} vagas.`);
      return;
    }

    setErroLocal(null);
    onSalvar(
      {
        ferramenta,
        nome: nome.trim(),
        plano: plano.trim(),
        tipo,
        conta_titular: contaTitular.trim(),
        vagas: totalVagas,
        valor: Math.round(numero * 100) / 100,
        valor_por_vaga: porVaga !== null ? Math.round(porVaga * 100) / 100 : null,
        ciclo,
        forma_pagamento: formaPagamento,
        cartao_final: comCartao && cartaoFinal.trim() ? cartaoFinal.trim() : null,
        forma_pagamento_outra: formaPagamento === 'outro' ? formaOutra.trim() || null : null,
        responsavel_pagamento: responsavel.trim() || null,
        proxima_renovacao: ciclo === 'anual' ? renovacao || null : null,
        dia_cobranca: ciclo === 'mensal' && diaCobranca ? Number(diaCobranca) : null,
        status,
        observacao: observacao.trim() || null,
      },
      membrosPreenchidos,
    );
  };

  const mensagem = erroLocal ?? erro;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="edit-modal licenca-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="licenca-modal-titulo"
        onMouseDown={(evento) => evento.stopPropagation()}
      >
        <div className="edit-modal-header">
          <div>
            <h2 id="licenca-modal-titulo">{editando ? 'Editar licença' : 'Nova licença'}</h2>
          </div>
          <button className="modal-close" type="button" onClick={onClose} aria-label="Fechar">
            ×
          </button>
        </div>

        <form onSubmit={enviar} className="licenca-form">
          <fieldset className="licenca-grupo">
            <legend>Ferramenta</legend>
            <div className="estoque-linha">
              <label className="form-field" htmlFor="licenca-ferramenta">
                <span>Ferramenta</span>
                <select id="licenca-ferramenta" value={ferramenta} onChange={(e) => setFerramenta(e.target.value as Ferramenta)}>
                  {opcoes(FERRAMENTAS)}
                </select>
              </label>
              <label className="form-field" htmlFor="licenca-plano">
                <span>Plano</span>
                <input
                  id="licenca-plano"
                  value={plano}
                  onChange={(e) => setPlano(e.target.value)}
                  placeholder="Ex: Pro, Max 5x, Plus, Family"
                  required
                  maxLength={80}
                  autoComplete="off"
                />
              </label>
            </div>
            <label className="form-field" htmlFor="licenca-nome">
              <span>Nome da licença</span>
              <input
                id="licenca-nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Claude Code - Gabriel"
                required
                minLength={2}
                maxLength={150}
                autoFocus={!editando}
                autoComplete="off"
              />
            </label>
            <div className="estoque-linha">
              <label className="form-field" htmlFor="licenca-tipo">
                <span>Tipo</span>
                <select id="licenca-tipo" value={tipo} onChange={(e) => trocarTipo(e.target.value as TipoAssinatura)}>
                  {opcoes(TIPOS)}
                </select>
              </label>
              {!individual && (
              <label className="form-field" htmlFor="licenca-vagas">
                <span>Vagas</span>
                <input
                  id="licenca-vagas"
                  type="number"
                  min={1}
                  max={500}
                  value={vagas}
                  onChange={(e) => setVagas(e.target.value)}
                  required
                />
              </label>
              )}
            </div>
            <label className="form-field" htmlFor="licenca-titular">
              <span>Conta titular</span>
              <input
                id="licenca-titular"
                value={contaTitular}
                onChange={(e) => setContaTitular(e.target.value)}
                placeholder="E-mail ou login da conta dona da assinatura"
                required
                minLength={2}
                maxLength={150}
                autoComplete="off"
              />
            </label>
          </fieldset>

          <fieldset className="licenca-grupo">
            <legend>Custo e pagamento</legend>
            {!individual && (
              <label className="form-field" htmlFor="licenca-valor-vaga">
                <span>Valor por vaga (R$, opcional)</span>
                <input
                  id="licenca-valor-vaga"
                  value={valorPorVaga}
                  onChange={(e) => setValorPorVaga(e.target.value)}
                  inputMode="decimal"
                  placeholder="110,88"
                  autoComplete="off"
                />
                <small>Preenchido, o valor total é calculado pelas vagas.</small>
              </label>
            )}
            <div className="estoque-linha">
              <label className="form-field" htmlFor="licenca-valor">
                <span>Valor (R$)</span>
                <input
                  id="licenca-valor"
                  value={totalCalculado !== null ? valorParaTexto(totalCalculado) : valor}
                  readOnly={totalCalculado !== null}
                  onChange={(e) => setValor(e.target.value)}
                  inputMode="decimal"
                  placeholder="110,00"
                  required
                  autoComplete="off"
                />
              </label>
              <label className="form-field" htmlFor="licenca-ciclo">
                <span>Cobrança</span>
                <select id="licenca-ciclo" value={ciclo} onChange={(e) => setCiclo(e.target.value as Ciclo)}>
                  {opcoes(CICLOS)}
                </select>
              </label>
            </div>
            <div className="estoque-linha">
              <label className="form-field" htmlFor="licenca-forma">
                <span>Forma de pagamento</span>
                <select id="licenca-forma" value={formaPagamento} onChange={(e) => trocarForma(e.target.value as FormaPagamento)}>
                  {opcoes(FORMAS_PAGAMENTO)}
                </select>
              </label>
              {formaPagamento === 'outro' && (
                <label className="form-field" htmlFor="licenca-forma-outra">
                  <span>Qual?</span>
                  <input
                    id="licenca-forma-outra"
                    value={formaOutra}
                    onChange={(e) => setFormaOutra(e.target.value)}
                    placeholder="Ex: cartão do dono"
                    required
                    maxLength={100}
                    autoComplete="off"
                  />
                </label>
              )}
              {comCartao && (
                <label className="form-field" htmlFor="licenca-cartao">
                  <span>Final do cartão (opcional)</span>
                  <input
                    id="licenca-cartao"
                    value={cartaoFinal}
                    onChange={(e) => setCartaoFinal(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    inputMode="numeric"
                    pattern="\d{4}"
                    title="Os 4 últimos dígitos"
                    placeholder="4321"
                    autoComplete="off"
                  />
                </label>
              )}
            </div>
            <div className="estoque-linha">
              <label className="form-field" htmlFor="licenca-responsavel">
                <span>Responsável pelo pagamento (opcional)</span>
                <input
                  id="licenca-responsavel"
                  value={responsavel}
                  onChange={(e) => setResponsavel(e.target.value)}
                  maxLength={150}
                  autoComplete="off"
                />
              </label>
              {ciclo === 'mensal' ? (
                <label className="form-field" htmlFor="licenca-dia">
                  <span>Dia da cobrança (opcional)</span>
                  <input
                    id="licenca-dia"
                    type="number"
                    min={1}
                    max={31}
                    value={diaCobranca}
                    onChange={(e) => setDiaCobranca(e.target.value)}
                    placeholder="Ex: 10"
                  />
                </label>
              ) : (
                <label className="form-field" htmlFor="licenca-renovacao">
                  <span>Próxima renovação (opcional)</span>
                  <input
                    id="licenca-renovacao"
                    type="date"
                    value={renovacao}
                    onChange={(e) => setRenovacao(e.target.value)}
                  />
                </label>
              )}
            </div>
            <label className="form-field" htmlFor="licenca-status">
              <span>Situação</span>
              <select id="licenca-status" value={status} onChange={(e) => setStatus(e.target.value as StatusAssinatura)}>
                {opcoes(STATUS)}
              </select>
            </label>
          </fieldset>

          {!editando && !individual && (
            <fieldset className="licenca-grupo">
              <legend>
                Quem usa <small>{membros.length}/{totalVagas} {totalVagas === 1 ? 'vaga' : 'vagas'}</small>
              </legend>
              {membros.map((membro, indice) => (
                <div key={indice} className="licenca-membro-linha">
                  <input
                    value={membro.pessoa}
                    onChange={(e) => alterarMembro(indice, 'pessoa', e.target.value)}
                    placeholder="Nome de quem usa"
                    aria-label={`Nome do membro ${indice + 1}`}
                    list="licenca-sugestoes-pessoas"
                    maxLength={150}
                    autoComplete="off"
                  />
                  <input
                    value={membro.conta_usada ?? ''}
                    onChange={(e) => alterarMembro(indice, 'conta_usada', e.target.value)}
                    placeholder="Conta usada (opcional)"
                    aria-label={`Conta usada pelo membro ${indice + 1}`}
                    maxLength={150}
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    className="btn btn-outline licenca-remover-linha"
                    onClick={() => setMembros((atuais) => atuais.filter((_, i) => i !== indice))}
                    aria-label={`Tirar o membro ${indice + 1}`}
                  >
                    ×
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="btn btn-outline licenca-adicionar"
                onClick={() => setMembros((atuais) => [...atuais, { pessoa: '', conta_usada: null }])}
                disabled={semVagas}
                title={semVagas ? 'Todas as vagas estão ocupadas' : undefined}
              >
                + Adicionar membro
              </button>
            </fieldset>
          )}

          <label className="form-field" htmlFor="licenca-observacao">
            <span>Observação (opcional)</span>
            <textarea
              id="licenca-observacao"
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              maxLength={1000}
            />
            <small>Não coloque senhas aqui. Use o gerenciador de senhas.</small>
          </label>

          <datalist id="licenca-sugestoes-pessoas">
            {sugestoesPessoas.map((pessoa) => (
              <option key={pessoa} value={pessoa} />
            ))}
          </datalist>

          {mensagem && <p className="licenca-erro" role="alert">{mensagem}</p>}

          <div className="edit-modal-actions licenca-modal-acoes">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={salvando}>
              {salvando ? 'Salvando...' : editando ? 'Salvar alterações' : 'Cadastrar licença'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
