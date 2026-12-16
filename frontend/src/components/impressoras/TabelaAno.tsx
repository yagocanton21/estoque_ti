import { Fragment, useState } from 'react';
import { formatarMoeda, formatarNumero } from '../../utils/formatters';
import { MESES, type LinhaResumo } from './types';

const DESATIVADAS = 'desativadas';

interface Props {
  linhas: LinhaResumo[];
  verFaturas: boolean;
  /** mês escolhido no filtro; null = ano todo */
  mes: number | null;
}

/** Uma linha por impressora, da mais cara para a mais barata; o mês a mês abre no clique. */
export function TabelaAno({ linhas, verFaturas, mes }: Props) {
  const [abertas, setAbertas] = useState<(number | string)[]>([]);

  const alternar = (chave: number | string) =>
    setAbertas((atual) => (atual.includes(chave) ? atual.filter((item) => item !== chave) : [...atual, chave]));

  const valoresDe = (linha: LinhaResumo) => (verFaturas ? linha.faturas : linha.totais);
  const valorDe = (linha: LinhaResumo) => {
    if (mes !== null) return valoresDe(linha)[mes] ?? 0;
    return verFaturas ? linha.faturado : linha.total;
  };
  const paginasDe = (linha: LinhaResumo) => (mes === null ? linha.paginas : linha.paginas_mes[mes] ?? 0);
  const soma = (lista: LinhaResumo[], de: (linha: LinhaResumo) => number) =>
    lista.reduce((total, linha) => total + de(linha), 0);
  // a média considera só os meses em que a máquina teve valor
  const media = (lista: LinhaResumo[]) => {
    const meses = MESES.filter((_, i) => lista.some((linha) => valoresDe(linha)[i] !== null)).length;
    return meses ? soma(lista, valorDe) / meses : 0;
  };

  const ordenadas = [...linhas].sort((a, b) => valorDe(b) - valorDe(a));
  const ativas = ordenadas.filter((linha) => linha.ativa);
  const desativadas = ordenadas.filter((linha) => !linha.ativa);

  const celulas = (lista: LinhaResumo[]) => (
    <>
      <td className="num"><strong>{formatarMoeda(soma(lista, valorDe))}</strong></td>
      {mes === null && <td className="num">{formatarMoeda(media(lista))}</td>}
      <td className="num">{formatarNumero(soma(lista, paginasDe))}</td>
    </>
  );

  const botao = (chave: number | string, texto: string) => (
    <button type="button" className="impressoras-nome" aria-expanded={abertas.includes(chave)}>
      <span aria-hidden="true">{abertas.includes(chave) ? '▾' : '▸'}</span> {texto}
    </button>
  );

  const linhaDe = (linha: LinhaResumo) => {
    const aberta = mes === null && abertas.includes(linha.impressora_id);
    return (
      <Fragment key={linha.impressora_id}>
        <tr
          className={mes === null ? 'clicavel' : undefined}
          onClick={mes === null ? () => alternar(linha.impressora_id) : undefined}
        >
          <th scope="row">
            {mes === null ? botao(linha.impressora_id, linha.nome) : linha.nome}
            <small>{linha.setor}</small>
          </th>
          {celulas([linha])}
        </tr>
        {aberta && (
          <tr>
            <td colSpan={4}>
              <ul className="impressoras-meses">
                {MESES.map((nome, i) => {
                  const valor = valoresDe(linha)[i];
                  const paginas = linha.paginas_mes[i];
                  return (
                    <li key={nome}>
                      <span>{nome}</span>
                      <strong>{formatarMoeda(valor, '—')}</strong>
                      <small>{paginas === null ? '' : `${formatarNumero(paginas)} págs`}</small>
                    </li>
                  );
                })}
              </ul>
            </td>
          </tr>
        )}
      </Fragment>
    );
  };

  return (
    <div className="impressoras-tabela">
      <table>
        <thead>
          <tr>
            <th>Impressora</th>
            <th className="num">{mes === null ? 'Total no ano' : `Total em ${MESES[mes]}`}</th>
            {mes === null && <th className="num">Média por mês</th>}
            <th className="num">Páginas</th>
          </tr>
        </thead>
        <tbody>
          {ativas.map(linhaDe)}
          {desativadas.length > 0 && (
            <tr className="clicavel desativada" onClick={() => alternar(DESATIVADAS)}>
              <th scope="row">{botao(DESATIVADAS, `Desativadas (${desativadas.length})`)}</th>
              {celulas(desativadas)}
            </tr>
          )}
          {abertas.includes(DESATIVADAS) && desativadas.map(linhaDe)}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            {celulas(linhas)}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
