import { useEffect, useState } from 'react';
import axios from 'axios';
import type { Feedback } from '../FeedbackMessage';
import { mensagemDeErro } from '../licencas/types';
import { PainelTotais } from '../relacao-ips/PainelTotais';
import { formatarMoeda, formatarNumero } from '../../utils/formatters';
import { MESES, type LinhaResumo, type Resumo } from './types';

const semCentavos = (valor: number) => Math.round(valor).toLocaleString('pt-BR');

export function ResumoAno({ onFeedback }: { onFeedback: (feedback: Feedback | null) => void }) {
  const [ano, setAno] = useState<number | null>(null);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [verFaturas, setVerFaturas] = useState(false);
  const [setor, setSetor] = useState('');
  const [mes, setMes] = useState('');

  useEffect(() => {
    axios
      .get<Resumo>('/api/impressoras/resumo', { params: ano ? { ano } : {} })
      .then((resposta) => setResumo(resposta.data))
      .catch((error) => onFeedback({ type: 'error', text: mensagemDeErro(error, 'Não foi possível carregar o resumo.') }));
  }, [ano, onFeedback]);

  if (!resumo) return <p className="impressoras-vazio">Carregando...</p>;
  if (resumo.impressoras.length === 0) return <p className="impressoras-vazio">Nenhum lançamento ainda.</p>;

  const indice = mes === '' ? null : Number(mes);
  const listaSetores = [...new Set(resumo.impressoras.map((linha) => linha.setor))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const valoresDe = (linha: LinhaResumo) => (verFaturas ? linha.faturas : linha.totais);
  const linhas = resumo.impressoras
    .filter((linha) => !setor || linha.setor === setor)
    .filter((linha) => indice === null || valoresDe(linha)[indice] !== null);

  const valoresMes = MESES.map((_, i) => linhas.reduce((soma, linha) => soma + (valoresDe(linha)[i] ?? 0), 0));
  const totalTabela = indice === null
    ? linhas.reduce((soma, linha) => soma + (verFaturas ? linha.faturado : linha.total), 0)
    : valoresMes[indice];
  const custo = linhas.reduce((soma, linha) => soma + (indice === null ? linha.total : linha.totais[indice] ?? 0), 0);
  const paginas = linhas.reduce((soma, linha) => soma + linha.paginas, 0);
  const mesesComCusto = valoresMes.filter((valor) => valor > 0).length;
  // as barras comparam os setores no período escolhido
  const setores = Object.entries(
    resumo.impressoras.reduce<Record<string, number>>((soma, linha) => {
      const valor = indice === null ? linha.total : linha.totais[indice] ?? 0;
      if (valor > 0) soma[linha.setor] = (soma[linha.setor] ?? 0) + valor;
      return soma;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const periodo = indice === null ? String(resumo.ano) : `${MESES[indice]}/${resumo.ano}`;
  const colunas = indice === null ? MESES.map((_, i) => i) : [indice];

  return (
    <>
      <div className="impressoras-barra">
        {resumo.anos.length > 1 && (
          <label className="filter-panel-field">
            <span>Ano</span>
            <select value={resumo.ano} onChange={(e) => setAno(Number(e.target.value))}>
              {resumo.anos.map((opcao) => <option key={opcao} value={opcao}>{opcao}</option>)}
            </select>
          </label>
        )}
        <label className="filter-panel-field">
          <span>Mês</span>
          <select value={mes} onChange={(e) => setMes(e.target.value)}>
            <option value="">Ano todo</option>
            {MESES.map((nome, i) => <option key={nome} value={i}>{nome}</option>)}
          </select>
        </label>
        <label className="filter-panel-field">
          <span>Setor</span>
          <select value={setor} onChange={(e) => setSetor(e.target.value)}>
            <option value="">Todos</option>
            {listaSetores.map((opcao) => <option key={opcao} value={opcao}>{opcao}</option>)}
          </select>
        </label>
      </div>

      <div className="impressoras-totais">
        <PainelTotais
          resultados={null}
          numeros={[
            {
              rotulo: `Custo em ${periodo}${setor ? ` · ${setor}` : ''}`,
              valor: formatarMoeda(custo),
              cor: 'azul',
              icone: <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />,
            },
            ...(indice === null ? [
              {
                rotulo: 'Média por mês',
                valor: formatarMoeda(mesesComCusto ? custo / mesesComCusto : 0),
                cor: 'verde' as const,
                icone: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
              },
              {
                rotulo: 'Páginas no ano',
                valor: paginas,
                cor: 'roxo' as const,
                icone: <path d="M6 2h9l5 5v15H6zM14 2v6h6" />,
              },
            ] : []),
          ]}
        />
      </div>

      <section className="card impressoras-setores">
        <h2>Custo por setor · {periodo}</h2>
        {setores.map(([setor, total]) => (
          <div key={setor} className="impressoras-barra-setor">
            <span>{setor}</span>
            <span className="impressoras-trilho">
              <span style={{ width: `${(total / setores[0][1]) * 100}%` }} />
            </span>
            <strong>{formatarMoeda(total)}</strong>
          </div>
        ))}
      </section>

      <div className="impressoras-titulo-tabela">
        <h2>{verFaturas ? 'Faturas por mês, em reais' : 'Custo por mês, em reais'}</h2>
        {[false, true].map((faturas) => (
          <button
            key={String(faturas)}
            type="button"
            className={`btn ${verFaturas === faturas ? 'btn-primary' : 'btn-outline'}`}
            aria-pressed={verFaturas === faturas}
            onClick={() => setVerFaturas(faturas)}
          >
            {faturas ? 'Faturas' : 'Calculado'}
          </button>
        ))}
      </div>
      <div className="impressoras-tabela">
        <table className="impressoras-ano">
          <thead>
            <tr>
              <th>Impressora</th>
              {colunas.map((i) => <th key={MESES[i]} className="num">{MESES[i]}</th>)}
              {indice === null && <th className="num">Total em R$</th>}
              {indice === null && <th className="num">Páginas impressas</th>}
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha) => (
              <tr key={linha.impressora_id}>
                <th scope="row">
                  {linha.nome}
                  <small>{linha.setor}{linha.ativa ? '' : ' · desativada'}</small>
                </th>
                {colunas.map((i) => {
                  const valor = valoresDe(linha)[i];
                  return (
                    <td key={MESES[i]} className="num" title={valor === null ? undefined : formatarMoeda(valor)}>
                      {valor === null ? '—' : indice === null ? semCentavos(valor) : formatarMoeda(valor)}
                    </td>
                  );
                })}
                {indice === null && <td className="num"><strong>{formatarMoeda(verFaturas ? linha.faturado : linha.total)}</strong></td>}
                {indice === null && <td className="num">{formatarNumero(linha.paginas)}</td>}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              {colunas.map((i) => (
                <td key={MESES[i]} className="num" title={formatarMoeda(valoresMes[i])}>
                  {indice === null ? semCentavos(valoresMes[i]) : formatarMoeda(valoresMes[i])}
                </td>
              ))}
              {indice === null && <td className="num"><strong>{formatarMoeda(totalTabela)}</strong></td>}
              {indice === null && <td className="num">{formatarNumero(paginas)}</td>}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="impressoras-nota">Valores mensais em reais, sem centavos. Passe o mouse para ver o valor exato.</p>
    </>
  );
}
