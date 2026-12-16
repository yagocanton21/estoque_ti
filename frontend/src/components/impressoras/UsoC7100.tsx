import { formatarNumero } from '../../utils/formatters';
import { MESES, type Resumo } from './types';

// combinado da empresa: a C-7100 (II), mais nova, fica com pelo menos essa parte das páginas
const META_II = 70;

/** Divisão das páginas entre as duas C-7100, no ano e mês a mês. */
export function UsoC7100({ resumo, mes }: { resumo: Resumo; mes: number | null }) {
  const antiga = resumo.impressoras.find((linha) => /C-?7100 \(I\)/i.test(linha.nome));
  const nova = resumo.impressoras.find((linha) => /C-?7100 \(II\)/i.test(linha.nome));
  if (!antiga || !nova) return null;

  // só compara meses em que as duas foram lançadas, senão a porcentagem engana
  const meses = MESES.flatMap((nome, i) => {
    const i1 = antiga.paginas_mes[i];
    const i2 = nova.paginas_mes[i];
    if (i1 === null || i2 === null || i1 + i2 === 0 || (mes !== null && mes !== i)) return [];
    return [{ rotulo: `${nome}/${resumo.ano}`, i1, i2 }];
  });
  if (meses.length === 0) return null;

  const periodos = mes !== null ? meses : [
    {
      rotulo: `Ano ${resumo.ano}`,
      i1: meses.reduce((soma, m) => soma + m.i1, 0),
      i2: meses.reduce((soma, m) => soma + m.i2, 0),
    },
    ...meses,
  ];

  return (
    <section className="card impressoras-setores">
      <h2>Uso das C-7100 · meta de {META_II}% na II</h2>
      {periodos.map(({ rotulo, i1, i2 }) => {
        const parte = (i2 / (i1 + i2)) * 100;
        // arredonda para baixo: 69,6% não pode aparecer como 70% fora da meta
        const porcento = Math.floor(parte);
        return (
          <div
            key={rotulo}
            className={`impressoras-uso ${parte >= META_II ? 'na-meta' : 'fora-da-meta'}`}
            title={`I: ${formatarNumero(i1)} páginas · II: ${formatarNumero(i2)} páginas`}
          >
            <span>{rotulo}</span>
            <span className="impressoras-trilho">
              <span style={{ width: `${parte}%` }} />
              <i style={{ left: `${META_II}%` }} />
            </span>
            <strong>I {100 - porcento}% · II {porcento}%</strong>
          </div>
        );
      })}
      <p className="impressoras-uso-nota">
        Barra: parte da II. Verde atingiu a meta, vermelho ficou abaixo. Entram só meses com as duas lançadas.
      </p>
    </section>
  );
}
