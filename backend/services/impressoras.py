"""Cálculo mensal das impressoras: páginas pela diferença de contador e valor pelo preço do mês."""
from models.impressora import Impressora, ImpressoraLeitura, ImpressoraPreco


def preco_do_mes(impressora: Impressora, mes: str) -> ImpressoraPreco | None:
    validos = [preco for preco in impressora.precos if preco.inicio <= mes]
    return max(validos, key=lambda preco: preco.inicio) if validos else None


def contador_anterior(impressora: Impressora, mes: str, campo: str) -> int | None:
    """Último contador informado antes do mês (meses sem leitura são pulados)."""
    anteriores = [l for l in impressora.leituras if l.mes < mes and getattr(l, campo) is not None]
    return getattr(max(anteriores, key=lambda l: l.mes), campo) if anteriores else None


def contador_posterior(impressora: Impressora, mes: str, campo: str) -> int | None:
    posteriores = [l for l in impressora.leituras if l.mes > mes and getattr(l, campo) is not None]
    return getattr(min(posteriores, key=lambda l: l.mes), campo) if posteriores else None


def _paginas(atual: int | None, anterior: int | None, desconto: int) -> int:
    if atual is None or anterior is None:
        return 0
    return max(0, atual - anterior - desconto)


def grupo_de(impressora: Impressora, todas: list[Impressora]) -> list[Impressora]:
    """Impressoras que dividem a franquia com esta (inclusive ela)."""
    if not (impressora.franquia_compartilhada and impressora.contrato):
        return [impressora]
    return [i for i in todas if i.franquia_compartilhada and i.contrato == impressora.contrato]


def _paginas_do_mes(impressora: Impressora, mes: str, cor: str) -> int:
    leitura = next((l for l in impressora.leituras if l.mes == mes and l.cobrar), None)
    if not leitura:
        return 0
    campo = f"contador_{cor}"
    return _paginas(getattr(leitura, campo), contador_anterior(impressora, mes, campo), getattr(leitura, f"desconto_{cor}"))


def _excedente(impressora: Impressora, mes: str, cor: str, paginas: int, grupo: list[Impressora]) -> float:
    """
    Valor das páginas além da franquia. No grupo, a franquia e as páginas são somadas
    e o excedente é rateado conforme o que cada impressora imprimiu.
    """
    membros = [(i, preco_do_mes(i, mes)) for i in grupo]
    membros = [(i, preco) for i, preco in membros if preco]
    if len(membros) < 2:
        preco = preco_do_mes(impressora, mes)
        return max(0, paginas - getattr(preco, f"franquia_{cor}")) * float(getattr(preco, f"preco_{cor}"))
    total = sum(_paginas_do_mes(i, mes, cor) for i, _ in membros)
    if not total:
        return 0.0
    franquia = sum(getattr(preco, f"franquia_{cor}") for _, preco in membros)
    # vale o preço por página de quem carrega a franquia do contrato
    principal = max((preco for _, preco in membros), key=lambda preco: getattr(preco, f"franquia_{cor}"))
    return max(0, total - franquia) * float(getattr(principal, f"preco_{cor}")) * paginas / total


def calcular(impressora: Impressora, leitura: ImpressoraLeitura, grupo: list[Impressora] | None = None) -> dict:
    paginas_pb = _paginas(leitura.contador_pb, contador_anterior(impressora, leitura.mes, "contador_pb"), leitura.desconto_pb)
    paginas_color = _paginas(
        leitura.contador_color, contador_anterior(impressora, leitura.mes, "contador_color"), leitura.desconto_color,
    )
    mensalidade = valor_pb = valor_color = extras = 0.0
    preco = preco_do_mes(impressora, leitura.mes)
    if leitura.cobrar:
        extras = float(leitura.extras)
        if preco:
            mensalidade = float(preco.mensalidade)
            grupo = grupo or [impressora]
            valor_pb = _excedente(impressora, leitura.mes, "pb", paginas_pb, grupo)
            valor_color = _excedente(impressora, leitura.mes, "color", paginas_color, grupo)
        if leitura.mensalidade_ajustada is not None:
            mensalidade = float(leitura.mensalidade_ajustada)
    bruto = mensalidade + valor_pb + valor_color + extras
    impostos = bruto * float(impressora.impostos_percentual) / 100
    return {
        "paginas_pb": paginas_pb,
        "paginas_color": paginas_color,
        "mensalidade": round(mensalidade, 2),
        "valor_pb": round(valor_pb, 2),
        "valor_color": round(valor_color, 2),
        "extras": round(extras, 2),
        "bruto": round(bruto, 2),
        "impostos": round(impostos, 2),
        "total": round(bruto - impostos, 2),
    }
