export interface Preco {
  id: number;
  inicio: string;
  mensalidade: number;
  franquia_pb: number;
  preco_pb: number;
  franquia_color: number;
  preco_color: number;
}

export type DadosPreco = Omit<Preco, 'id'>;

export interface DadosImpressora {
  nome: string;
  setor: string;
  contrato: string | null;
  vencimento: string | null;
  colorida: boolean;
  impostos_percentual: number;
  ativa: boolean;
  franquia_compartilhada: boolean;
  observacao: string | null;
}

export interface Impressora extends DadosImpressora {
  id: number;
  precos: Preco[];
}

export interface Leitura {
  contador_pb: number | null;
  contador_color: number | null;
  desconto_pb: number;
  desconto_color: number;
  extras: number;
  mensalidade_ajustada: number | null;
  observacao: string | null;
  valor_fatura: number | null;
}

export interface Calculo {
  paginas_pb: number;
  paginas_color: number;
  mensalidade: number;
  valor_pb: number;
  valor_color: number;
  extras: number;
  bruto: number;
  impostos: number;
  total: number;
}

export interface LinhaLancamento {
  impressora_id: number;
  nome: string;
  setor: string;
  colorida: boolean;
  ativa: boolean;
  contrato: string | null;
  vencimento: string | null;
  observacao: string | null;
  franquia_compartilhada: boolean;
  anterior_pb: number | null;
  anterior_color: number | null;
  mensalidade_contrato: number | null;
  preco: Preco | null;
  impostos_percentual: number;
  leitura: (Leitura & { cobrar: boolean }) | null;
  calculo: Calculo | null;
}

export interface LinhaResumo {
  impressora_id: number;
  nome: string;
  setor: string;
  ativa: boolean;
  totais: (number | null)[];
  total: number;
  paginas: number;
  paginas_mes: (number | null)[];
  faturas: (number | null)[];
  faturado: number;
}

export interface Resumo {
  ano: number;
  anos: number[];
  impressoras: LinhaResumo[];
  totais_mes: number[];
  total: number;
  faturas_mes: number[];
  faturado: number;
  paginas: number;
}

export const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** "2026-10" vira "Out/2026". */
export function descreverMes(mes: string): string {
  const [ano, numero] = mes.split('-');
  return `${MESES[Number(numero) - 1]}/${ano}`;
}

export function mesAtual(): string {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
}

/** Uma linha por fatura: impressoras que dividem a franquia vêm juntas, a principal primeiro. */
export function agruparPorFatura(linhas: LinhaLancamento[]): LinhaLancamento[][] {
  const grupos = new Map<string, LinhaLancamento[]>();
  for (const linha of linhas) {
    const chave = linha.franquia_compartilhada && linha.contrato
      ? `contrato-${linha.contrato}`
      : `impressora-${linha.impressora_id}`;
    grupos.set(chave, [...(grupos.get(chave) ?? []), linha]);
  }
  return [...grupos.values()].map((grupo) => [...grupo].sort((a, b) => a.impressora_id - b.impressora_id));
}

export const tituloDaFatura = (grupo: LinhaLancamento[]) =>
  grupo.length > 1 ? `Contrato ${grupo[0].contrato}` : grupo[0].nome;

export const lancada = (grupo: LinhaLancamento[]) => grupo.every((linha) => linha.leitura?.cobrar);

export const calculadoDa = (grupo: LinhaLancamento[]) =>
  grupo.reduce((soma, linha) => soma + (linha.calculo?.total ?? 0), 0);

/** Soma do que foi informado como fatura; null quando nada foi informado. */
export function faturaDa(grupo: LinhaLancamento[]): number | null {
  const valores = grupo.flatMap((linha) => linha.leitura?.valor_fatura ?? []);
  return valores.length ? valores.reduce((soma, valor) => soma + valor, 0) : null;
}

const reais = (valor: number) => `R$ ${valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
const porPagina = (valor: number) => `R$ ${valor.toLocaleString('pt-BR', { maximumFractionDigits: 5 })}`;
const paginas = (valor: number) => valor.toLocaleString('pt-BR');

/** Como o contrato da máquina cobra, uma frase por assunto. */
export function descreverContrato(linha: LinhaLancamento): string[] {
  const { preco } = linha;
  if (!preco) return ['Sem preço cadastrado para este mês.'];

  const frases: string[] = [];
  const cores = linha.colorida
    ? ([['P&B', preco.franquia_pb, preco.preco_pb], ['color', preco.franquia_color, preco.preco_color]] as const)
    : ([['P&B', preco.franquia_pb, preco.preco_pb]] as const);

  if (preco.mensalidade > 0) {
    const incluso = cores.filter(([, franquia]) => franquia > 0)
      .map(([nome, franquia]) => `${paginas(franquia)} páginas ${nome}`);
    frases.push(`Mensalidade de ${reais(preco.mensalidade)}${incluso.length ? `, com ${incluso.join(' e ')} incluídas` : ''}.`);
  } else {
    frases.push('Sem mensalidade: paga só o que imprimir.');
  }
  for (const [nome, franquia, valor] of cores) {
    if (valor > 0) frases.push(`${franquia > 0 ? 'Acima da franquia' : 'Cada página'} ${nome}: ${porPagina(valor)}.`);
  }
  if (linha.franquia_compartilhada) {
    frases.push(`A franquia é somada com as outras máquinas do contrato ${linha.contrato}, em uma fatura só.`);
  }
  if (linha.impostos_percentual > 0) {
    frases.push(`Retenção de ${linha.impostos_percentual.toLocaleString('pt-BR')}% sobre o total.`);
  }
  return frases;
}
