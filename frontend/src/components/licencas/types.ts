export type Ferramenta = 'claude' | 'chatgpt' | 'gemini' | 'copilot' | 'cursor' | 'office365' | 'internet' | 'outro';
export type TipoAssinatura = 'individual' | 'familia' | 'equipe';
export type Ciclo = 'mensal' | 'anual';
export type FormaPagamento = 'cartao_empresa' | 'cartao_pessoal_reembolso' | 'boleto' | 'pix' | 'outro';
export type StatusAssinatura = 'ativa' | 'teste' | 'suspensa' | 'cancelada';

export interface Membro {
  id: number;
  pessoa: string;
  conta_usada: string | null;
  desde: string | null;
  ativo: boolean;
  removido_em: string | null;
}

export interface DadosAssinatura {
  ferramenta: Ferramenta;
  nome: string;
  plano: string;
  tipo: TipoAssinatura;
  conta_titular: string;
  vagas: number;
  valor: number;
  /** Quando preenchido, a API calcula o valor (por vaga × vagas). */
  valor_por_vaga: number | null;
  ciclo: Ciclo;
  forma_pagamento: FormaPagamento;
  cartao_final: string | null;
  forma_pagamento_outra: string | null;
  responsavel_pagamento: string | null;
  /** Só anual. */
  proxima_renovacao: string | null;
  /** Só mensal: dia do mês da cobrança. */
  dia_cobranca: number | null;
  status: StatusAssinatura;
  observacao: string | null;
}

export interface Assinatura extends DadosAssinatura {
  id: number;
  criado_em: string;
  atualizado_em: string;
  custo_mensal: number;
  custo_por_pessoa: number | null;
  /** Calculada pela API: a data anual ou o próximo dia de cobrança do mensal. */
  proxima_cobranca: string | null;
  membros: Membro[];
}

export interface AssinaturaDetalhe extends Assinatura {
  membros_removidos: Membro[];
}

export interface NovoMembro {
  pessoa: string;
  conta_usada: string | null;
}

export interface ResumoLicencas {
  custo_mensal: number;
  assinaturas_ativas: number;
  pessoas_atendidas: number;
  vagas_total: number;
  vagas_livres: number;
  renovacoes_proximas: number;
  por_ferramenta: { ferramenta: Ferramenta; assinaturas: number; custo_mensal: number }[];
}

export const FERRAMENTAS: Record<Ferramenta, string> = {
  claude: 'Claude',
  chatgpt: 'ChatGPT',
  gemini: 'Gemini',
  copilot: 'Copilot',
  cursor: 'Cursor',
  office365: 'Office 365',
  internet: 'Internet',
  outro: 'Outra',
};

export const TIPOS: Record<TipoAssinatura, string> = {
  individual: 'Individual',
  familia: 'Grupo familiar',
  equipe: 'Equipe',
};

export const CICLOS: Record<Ciclo, string> = {
  mensal: 'Mensal',
  anual: 'Anual',
};

/** Sufixo do valor: "R$ 110,00/mês". */
export const POR_CICLO: Record<Ciclo, string> = {
  mensal: '/mês',
  anual: '/ano',
};

export const FORMAS_PAGAMENTO: Record<FormaPagamento, string> = {
  cartao_empresa: 'Cartão da empresa',
  cartao_pessoal_reembolso: 'Cartão pessoal (reembolso)',
  boleto: 'Boleto',
  pix: 'Pix',
  outro: 'Outra',
};

export const STATUS: Record<StatusAssinatura, string> = {
  ativa: 'Ativa',
  teste: 'Em teste',
  suspensa: 'Suspensa',
  cancelada: 'Cancelada',
};

export const DIAS_AVISO_RENOVACAO = 7;

export function pagaComCartao(forma: FormaPagamento): boolean {
  return forma.startsWith('cartao_');
}

export function descreverPagamento(
  assinatura: Pick<DadosAssinatura, 'forma_pagamento' | 'cartao_final' | 'forma_pagamento_outra'>,
): string {
  if (assinatura.forma_pagamento === 'outro' && assinatura.forma_pagamento_outra) return assinatura.forma_pagamento_outra;
  const forma = FORMAS_PAGAMENTO[assinatura.forma_pagamento];
  return assinatura.cartao_final ? `${forma} •••• ${assinatura.cartao_final}` : forma;
}

/** "2026-12-10" -> "10/12/2026". Datas sem hora não passam por fuso. */
export function formatarDataSimples(valor: string | null): string {
  if (!valor) return '-';
  const [ano, mes, dia] = valor.slice(0, 10).split('-');
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : '-';
}

/** Dias do calendário local até a data; negativo se já passou. */
export function diasAte(valor: string, hoje = new Date()): number {
  const [ano, mes, dia] = valor.slice(0, 10).split('-').map(Number);
  const alvo = new Date(ano, mes - 1, dia).getTime();
  const inicioHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
  return Math.round((alvo - inicioHoje) / 86_400_000);
}

export type SituacaoRenovacao = 'vencida' | 'proxima' | 'normal';

export function situacaoRenovacao(assinatura: Pick<Assinatura, 'proxima_cobranca' | 'status'>): SituacaoRenovacao {
  if (!assinatura.proxima_cobranca || assinatura.status === 'cancelada' || assinatura.status === 'suspensa') {
    return 'normal';
  }
  const dias = diasAte(assinatura.proxima_cobranca);
  if (dias < 0) return 'vencida';
  return dias <= DIAS_AVISO_RENOVACAO ? 'proxima' : 'normal';
}

/** "Todo dia 10" no mensal, "10/12/2027" no anual. */
export function descreverCobranca(assinatura: Pick<Assinatura, 'ciclo' | 'dia_cobranca' | 'proxima_renovacao'>): string | null {
  if (assinatura.ciclo === 'mensal') return assinatura.dia_cobranca ? `Todo dia ${assinatura.dia_cobranca}` : null;
  return assinatura.proxima_renovacao ? formatarDataSimples(assinatura.proxima_renovacao) : null;
}

export function descreverPrazo(valor: string): string {
  const dias = diasAte(valor);
  if (dias === 0) return 'hoje';
  if (dias === 1) return 'amanhã';
  if (dias === -1) return 'ontem';
  return dias > 0 ? `em ${dias} dias` : `há ${-dias} dias`;
}

/** Texto do erro da API. Erros de validação (422) chegam como lista. */
export function mensagemDeErro(error: any, padrao: string): string {
  const detalhe = error?.response?.data?.detail;
  if (typeof detalhe === 'string') return detalhe;
  if (Array.isArray(detalhe) && detalhe[0]?.msg) {
    return String(detalhe[0].msg).replace(/^Value error, /, '');
  }
  return padrao;
}

export function dadosDaAssinatura(assinatura: Assinatura): DadosAssinatura {
  const {
    ferramenta, nome, plano, tipo, conta_titular, vagas, valor, valor_por_vaga, ciclo, forma_pagamento,
    cartao_final, forma_pagamento_outra, responsavel_pagamento, proxima_renovacao, dia_cobranca, status, observacao,
  } = assinatura;
  return {
    ferramenta, nome, plano, tipo, conta_titular, vagas, valor, valor_por_vaga, ciclo, forma_pagamento,
    cartao_final, forma_pagamento_outra, responsavel_pagamento, proxima_renovacao, dia_cobranca, status, observacao,
  };
}
