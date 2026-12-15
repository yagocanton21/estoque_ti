import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import type { Feedback } from '../FeedbackMessage';
import { mensagemDeErro } from '../licencas/types';
import { formatarMoeda, formatarNumero } from '../../utils/formatters';
import { ModalImpressora } from './ModalImpressora';
import { descreverMes, mesAtual, type Impressora, type Preco } from './types';

const porPagina = (valor: number) =>
  valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 5 });

function descreverPreco(preco: Preco, colorida: boolean): string {
  const franquia = preco.franquia_pb ? `franquia ${formatarNumero(preco.franquia_pb)}, excedente ` : 'P&B ';
  const color = colorida ? ` · color ${porPagina(preco.preco_color)}` : '';
  return `${franquia}${porPagina(preco.preco_pb)}${color}`;
}

export function CadastroImpressoras({ onFeedback }: { onFeedback: (feedback: Feedback | null) => void }) {
  const [impressoras, setImpressoras] = useState<Impressora[] | null>(null);
  // undefined: fechado; null: cadastro novo
  const [editandoId, setEditandoId] = useState<number | null | undefined>(undefined);

  const carregar = useCallback(async () => {
    try {
      const resposta = await axios.get<Impressora[]>('/api/impressoras/');
      setImpressoras(resposta.data);
    } catch (error) {
      onFeedback({ type: 'error', text: mensagemDeErro(error, 'Não foi possível carregar as impressoras.') });
    }
  }, [onFeedback]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const fechar = useCallback(() => setEditandoId(undefined), []);

  if (!impressoras) return <p className="impressoras-vazio">Carregando...</p>;

  return (
    <>
      <div className="impressoras-barra">
        <button type="button" className="btn btn-primary" onClick={() => setEditandoId(null)}>
          + Nova impressora
        </button>
      </div>

      <div className="impressoras-tabela">
        <table>
          <thead>
            <tr>
              <th>Impressora</th>
              <th>Contrato</th>
              <th>Vencimento</th>
              <th className="num">Mensalidade</th>
              <th>Cobrança por página</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {impressoras.map((impressora) => {
              const atual = [...impressora.precos].reverse().find((p) => p.inicio <= mesAtual()) ?? impressora.precos[0];
              return (
                <tr key={impressora.id} className={impressora.ativa ? undefined : 'desativada'}>
                  <th scope="row">
                    {impressora.nome}
                    <small>{impressora.setor}{impressora.ativa ? '' : ' · desativada'}</small>
                  </th>
                  <td>{impressora.contrato ?? '—'}</td>
                  <td>{impressora.vencimento ? impressora.vencimento.split('-').reverse().join('/') : '—'}</td>
                  <td className="num">{atual ? formatarMoeda(atual.mensalidade) : '—'}</td>
                  <td>
                    {atual ? descreverPreco(atual, impressora.colorida) : '—'}
                    {atual && <small>desde {descreverMes(atual.inicio)}</small>}
                  </td>
                  <td>
                    <button type="button" className="btn btn-outline" onClick={() => setEditandoId(impressora.id)}>
                      Editar
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editandoId !== undefined && (
        <ModalImpressora
          impressora={impressoras.find((i) => i.id === editandoId) ?? null}
          onClose={fechar}
          onAlterada={carregar}
          onSalva={(nome) => {
            fechar();
            onFeedback({ type: 'success', text: `“${nome}” salva.` });
            carregar();
          }}
        />
      )}
    </>
  );
}
