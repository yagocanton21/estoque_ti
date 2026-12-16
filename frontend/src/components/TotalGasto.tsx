import { useState } from 'react';
import { formatarMoeda } from '../utils/formatters';

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export interface Compra {
  quantidade: number;
  status: string;
  data_compra: string | null;
  orcamentos: Array<{ preco_unitario: number; frete: number; selecionado: boolean }>;
}

/** Regra da empresa: paga-se a cotação mais barata; uma escolha marcada à mão vale mais. */
export function cotacaoPaga<T extends Compra['orcamentos'][number]>(orcamentos: T[], quantidade: number): T | undefined {
  const total = (o: T) => o.preco_unitario * quantidade + o.frete;
  return orcamentos.find((o) => o.selecionado) ?? [...orcamentos].sort((a, b) => total(a) - total(b))[0];
}

/** Soma da cotação paga de cada compra (comprado ou entregue), por ano e mês. */
export function TotalGasto({ compras }: { compras: Compra[] }) {
  const [anoEscolhido, setAno] = useState<string | null>(null);

  const feitas = compras.filter((compra) => ['comprado', 'entregue'].includes(compra.status) && compra.data_compra);
  if (feitas.length === 0) return null;

  const anos = [...new Set(feitas.map((compra) => compra.data_compra!.slice(0, 4)))].sort().reverse();
  const ano = anoEscolhido && anos.includes(anoEscolhido) ? anoEscolhido : anos[0];

  const meses = Array<number>(12).fill(0);
  let semValor = 0;
  for (const compra of feitas) {
    if (!compra.data_compra!.startsWith(ano)) continue;
    const paga = cotacaoPaga(compra.orcamentos, compra.quantidade);
    if (!paga) {
      semValor += 1;
      continue;
    }
    meses[Number(compra.data_compra!.slice(5, 7)) - 1] += paga.preco_unitario * compra.quantidade + paga.frete;
  }

  return (
    <section className="card purchase-total">
      <div className="purchase-total-heading">
        <div>
          <span>Total gasto em {ano}</span>
          <strong>{formatarMoeda(meses.reduce((soma, valor) => soma + valor, 0))}</strong>
        </div>
        {anos.length > 1 && (
          <select value={ano} onChange={(e) => setAno(e.target.value)} aria-label="Ano">
            {anos.map((opcao) => <option key={opcao} value={opcao}>{opcao}</option>)}
          </select>
        )}
      </div>
      <ul>
        {MESES.map((nome, i) => meses[i] > 0 && (
          <li key={nome}>
            <span>{nome}</span>
            <strong>{formatarMoeda(meses[i])}</strong>
          </li>
        ))}
      </ul>
      {semValor > 0 && (
        <p>
          Fora da soma: {semValor} {semValor === 1 ? 'compra' : 'compras'} sem cotação cadastrada.
        </p>
      )}
    </section>
  );
}
