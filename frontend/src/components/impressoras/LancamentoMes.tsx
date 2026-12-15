import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import type { Feedback } from '../FeedbackMessage';
import { mensagemDeErro } from '../licencas/types';
import { formatarMoeda } from '../../utils/formatters';
import { ModalContrato } from './ModalContrato';
import { ModalLancamento } from './ModalLancamento';
import {
  agruparPorFatura, descreverMes, faturaDa, mesAtual, tituloDaFatura, type LinhaLancamento,
} from './types';

export function LancamentoMes({ onFeedback }: { onFeedback: (feedback: Feedback | null) => void }) {
  const [mes, setMes] = useState(mesAtual);
  const [linhas, setLinhas] = useState<LinhaLancamento[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [abertaId, setAbertaId] = useState<number | null>(null);
  const [contratoId, setContratoId] = useState<number | null>(null);
  const [setor, setSetor] = useState('');

  const carregar = useCallback(async () => {
    try {
      const resposta = await axios.get<LinhaLancamento[]>('/api/impressoras/lancamentos', { params: { mes } });
      setLinhas(resposta.data);
    } catch (error) {
      onFeedback({ type: 'error', text: mensagemDeErro(error, 'Não foi possível carregar o mês.') });
    } finally {
      setCarregando(false);
    }
  }, [mes, onFeedback]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const fechar = useCallback(() => setAbertaId(null), []);

  const trocarMes = (novo: string) => {
    if (!novo || novo === mes) return;
    onFeedback(null);
    setCarregando(true);
    setMes(novo);
  };

  const setores = [...new Set(linhas.map((linha) => linha.setor))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const grupos = agruparPorFatura(linhas).filter((grupo) => !setor || grupo.some((linha) => linha.setor === setor));
  const faturas = grupos.flatMap((grupo) => faturaDa(grupo) ?? []);
  const totalFaturado = faturas.reduce((soma, valor) => soma + valor, 0);
  const aberta = grupos.find((grupo) => grupo[0].impressora_id === abertaId);
  const doContrato = grupos.find((grupo) => grupo[0].impressora_id === contratoId);
  const fecharContrato = useCallback(() => setContratoId(null), []);

  return (
    <>
      <div className="impressoras-barra">
        <label className="filter-panel-field">
          <span>Mês</span>
          <input type="month" value={mes} onChange={(e) => trocarMes(e.target.value)} />
        </label>
        <label className="filter-panel-field">
          <span>Setor</span>
          <select value={setor} onChange={(e) => setSetor(e.target.value)}>
            <option value="">Todos</option>
            {setores.map((opcao) => <option key={opcao} value={opcao}>{opcao}</option>)}
          </select>
        </label>
        <div className="impressoras-total-mes">
          <span>Faturas de {descreverMes(mes)}{setor ? ` · ${setor}` : ''}</span>
          <strong>{formatarMoeda(totalFaturado)}</strong>
          <span>{faturas.length} de {grupos.length} informadas</span>
        </div>
      </div>

      {carregando ? (
        <p className="impressoras-vazio">Carregando...</p>
      ) : linhas.length === 0 ? (
        <p className="impressoras-vazio">Nenhuma impressora cadastrada.</p>
      ) : (
        <div className="impressoras-tabela">
          <table>
            <thead>
              <tr>
                <th>Fatura</th>
                <th className="num">Veio na fatura</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {grupos.map((grupo) => (
                <tr key={grupo[0].impressora_id} className="clicavel" onClick={() => setAbertaId(grupo[0].impressora_id)}>
                  <th scope="row">
                    {/* o botão deixa a linha acessível pelo teclado */}
                    <button type="button" className="impressoras-nome">{tituloDaFatura(grupo)}</button>
                    <small>
                      {grupo.length > 1 ? grupo.map((linha) => linha.nome).join(' · ') : grupo[0].setor}
                    </small>
                  </th>
                  <td className="num">{formatarMoeda(faturaDa(grupo), '—')}</td>
                  <td className="num">
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={(e) => { e.stopPropagation(); setContratoId(grupo[0].impressora_id); }}
                    >
                      Ver contrato
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="impressoras-nota">Clique na linha para lançar os contadores e o valor da fatura.</p>

      {doContrato && <ModalContrato grupo={doContrato} onClose={fecharContrato} />}

      {aberta && (
        <ModalLancamento
          key={`${aberta[0].impressora_id}-${mes}`}
          grupo={aberta}
          mes={mes}
          onClose={fechar}
          onAlterado={carregar}
        />
      )}
    </>
  );
}
