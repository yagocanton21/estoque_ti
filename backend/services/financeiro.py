"""Valor parado no estoque e gasto mensal em compras."""
from datetime import date, timezone

from sqlalchemy import case, func, or_
from sqlalchemy.orm import Session, selectinload

from models.item import Item
from models.licenca import FUSO_BRASIL, hoje_no_brasil
from models.lista_compras import ListaCompras
from models.orcamento import Orcamento

MESES_NO_RESUMO = 6


def orcamento_vencedor(compra: ListaCompras) -> Orcamento | None:
    """A cotação escolhida; sem escolha, a de menor total."""
    if not compra.orcamentos:
        return None
    return min(
        compra.orcamentos,
        key=lambda o: (not o.selecionado, o.preco_unitario * compra.quantidade + o.frete),
    )


def preco_medio(quantidade_nova: int, preco_novo):
    """
    Média ponderada entre o que está no estoque e o que chegou, para usar num UPDATE
    de Item: a conta usa a quantidade e o preço de antes da entrada.
    Sem preço anterior ou sem estoque, vale o preço novo.
    """
    preco_novo = float(preco_novo)
    return case(
        (or_(Item.preco_unitario.is_(None), Item.quantidade <= 0), preco_novo),
        else_=func.round(
            # 1.0 evita a divisão inteira do SQLite
            (Item.preco_unitario * Item.quantidade * 1.0 + preco_novo * quantidade_nova)
            / (Item.quantidade + quantidade_nova),
            2,
        ),
    )


def _ultimos_meses(hoje: date, quantidade: int) -> list[str]:
    """"AAAA-MM" do mês atual para trás."""
    total = hoje.year * 12 + hoje.month - 1
    return [f"{(total - i) // 12}-{(total - i) % 12 + 1:02d}" for i in range(quantidade)]


def resumo_financeiro(db: Session) -> dict:
    valor_estoque = 0.0
    itens_sem_preco = 0
    for quantidade, preco in db.query(Item.quantidade, Item.preco_unitario):
        if preco is not None:
            valor_estoque += float(preco) * quantidade
        elif quantidade > 0:
            itens_sem_preco += 1

    meses = {
        mes: {"mes": mes, "total": 0.0, "compras": 0, "compras_sem_preco": 0}
        for mes in _ultimos_meses(hoje_no_brasil(), MESES_NO_RESUMO)
    }
    compras = (
        db.query(ListaCompras)
        .options(selectinload(ListaCompras.orcamentos))
        .filter(ListaCompras.status.in_(["comprado", "entregue"]), ListaCompras.data_compra.is_not(None))
    )
    for compra in compras:
        # data_compra é gravada em UTC; o mês vale no horário do Brasil
        data = compra.data_compra.replace(tzinfo=timezone.utc).astimezone(FUSO_BRASIL)
        grupo = meses.get(f"{data.year}-{data.month:02d}")
        if grupo is None:
            continue
        grupo["compras"] += 1
        vencedor = orcamento_vencedor(compra)
        if vencedor is None:
            grupo["compras_sem_preco"] += 1
        else:
            grupo["total"] += float(vencedor.preco_unitario * compra.quantidade + vencedor.frete)

    for grupo in meses.values():
        grupo["total"] = round(grupo["total"], 2)

    return {
        "valor_estoque": round(valor_estoque, 2),
        "itens_sem_preco": itens_sem_preco,
        "meses": list(meses.values()),
    }
