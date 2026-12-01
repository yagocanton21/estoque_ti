/**
 * Utilitários compartilhados de formatação para o Frontend.
 * Centraliza regras de fuso horário, formatação de datas e moeda.
 */

/**
 * Formata uma data/hora no padrão brasileiro (DD/MM/AAAA HH:mm:ss ou HH:mm).
 * Corrige strings ISO que chegam sem indicação de fuso (UTC) do banco.
 */
export function formatarData(valor?: string | null, fallback = 'Data desconhecida'): string {
  if (!valor) return fallback;

  try {
    const possuiFuso = /(?:Z|[+-]\d{2}:\d{2})$/.test(valor);
    const data = new Date(possuiFuso ? valor : `${valor}Z`);
    if (isNaN(data.getTime())) return fallback;

    return data.toLocaleString('pt-BR');
  } catch {
    return fallback;
  }
}

/**
 * Formata apenas a data no padrão brasileiro (DD/MM/AAAA).
 */
export function formatarDataCurta(valor?: string | null, fallback = '-'): string {
  if (!valor) return fallback;

  try {
    const possuiFuso = /(?:Z|[+-]\d{2}:\d{2})$/.test(valor);
    const data = new Date(possuiFuso ? valor : `${valor}Z`);
    if (isNaN(data.getTime())) return fallback;

    return data.toLocaleDateString('pt-BR');
  } catch {
    return fallback;
  }
}

/**
 * Há quanto tempo a data passou, contando dias do calendário ("hoje", "há 3 dias").
 */
export function formatarTempoDesde(valor?: string | null, agora = new Date()): string {
  if (!valor) return '';

  const possuiFuso = /(?:Z|[+-]\d{2}:\d{2})$/.test(valor);
  const data = new Date(possuiFuso ? valor : `${valor}Z`);
  if (isNaN(data.getTime())) return '';

  const meiaNoite = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((meiaNoite(agora) - meiaNoite(data)) / 86_400_000);
  if (dias <= 0) return 'hoje';
  return dias === 1 ? 'ontem' : `há ${dias} dias`;
}

/**
 * Formata valores numéricos como moeda brasileira (ex: R$ 1.250,50).
 */
export function formatarMoeda(valor?: number | null, fallback = 'R$ 0,00'): string {
  if (valor === undefined || valor === null || isNaN(valor)) {
    return fallback;
  }

  return valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

/**
 * Formata quantidades com separador de milhar (ex: 1.284).
 */
export function formatarNumero(valor: number): string {
  return valor.toLocaleString('pt-BR');
}
