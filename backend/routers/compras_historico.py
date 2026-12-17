from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session
from database import get_db
from models.lista_compras import ListaCompras
from models.orcamento import Orcamento
from schemas.orcamento import (
    HistoricoOrcamentosResponse,
    ItemHistoricoOrcamento,
    PedidoHistoricoOrcamento,
    CotacaoDetalhe,
    EstatisticasHistorico,
    SugestaoItemCotado,
)
from typing import Optional
import math

router = APIRouter(prefix="/lista-compras", tags=["Lista de Compras"])


@router.get("/orcamentos/historico", response_model=HistoricoOrcamentosResponse)
def buscar_historico_orcamentos(
    termo: Optional[str] = Query(None, description="Nome ou parte do nome do produto"),
    item_id: Optional[int] = Query(None, description="ID do item vinculado no estoque"),
    pagina: int = Query(1, ge=1, description="Número da página (iniciando em 1)"),
    tamanho_pagina: int = Query(10, ge=1, le=100, description="Quantidade de pedidos por página"),
    limite: int = Query(500, ge=1, le=2000, description="Limite máximo de cotações para consolidação"),
    db: Session = Depends(get_db),
):
    """
    Busca o histórico de cotações de orçamentos para um produto,
    permitindo comparar preços históricos com ou sem cadastro no estoque,
    com suporte à paginação de pedidos.
    """
    termo_str = termo if isinstance(termo, str) else None
    item_id_int = item_id if isinstance(item_id, int) else None
    pagina_int = pagina if isinstance(pagina, int) else 1
    tamanho_pagina_int = tamanho_pagina if isinstance(tamanho_pagina, int) else 10
    limite_int = limite if isinstance(limite, int) else 500

    consulta = (
        db.query(Orcamento, ListaCompras)
        .join(ListaCompras, Orcamento.lista_compras_id == ListaCompras.id)
    )

    filtros = []
    if item_id_int is not None:
        filtros.append(ListaCompras.item_id == item_id_int)
    if termo_str and termo_str.strip():
        termo_limpo = f"%{termo_str.strip()}%"
        filtros.append(ListaCompras.nome.ilike(termo_limpo))

    if filtros:
        consulta = consulta.filter(or_(*filtros))

    # Ordena pelo mais recente
    consulta = consulta.order_by(Orcamento.data_cotacao.desc(), Orcamento.id.desc())
    resultados = consulta.limit(limite_int).all()

    cotacoes: list[ItemHistoricoOrcamento] = []
    pedidos_dict: dict[int, PedidoHistoricoOrcamento] = {}

    for orcamento, item in resultados:
        preco_unit = float(orcamento.preco_unitario)
        frete_val = float(orcamento.frete)
        preco_tot = round(preco_unit * item.quantidade + frete_val, 2)
        
        cotacoes.append(
            ItemHistoricoOrcamento(
                id=orcamento.id,
                orcamento_id=orcamento.id,
                lista_compras_id=orcamento.lista_compras_id,
                item_id=item.item_id,
                item_nome=item.nome,
                quantidade_comprada=item.quantidade,
                status_item=item.status,
                data_compra=item.data_compra,
                data_cotacao=orcamento.data_cotacao,
                fornecedor=orcamento.fornecedor,
                preco_unitario=preco_unit,
                frete=frete_val,
                preco_total=preco_tot,
                link=orcamento.link,
                selecionado=orcamento.selecionado,
            )
        )

        if item.id not in pedidos_dict:
            pedidos_dict[item.id] = PedidoHistoricoOrcamento(
                lista_compras_id=item.id,
                item_id=item.item_id,
                nome=item.nome,
                quantidade=item.quantidade,
                status=item.status,
                data_registro=orcamento.data_cotacao,
                data_compra=item.data_compra,
                fornecedor_vencedor=None,
                preco_unitario_vencedor=None,
                preco_total_vencedor=None,
                total_cotacoes=0,
                tem_pdf=item.tem_pdf,
                pdf_nome=item.pdf_nome,
                cotacoes=[],
            )

        detalhe = CotacaoDetalhe(
            id=orcamento.id,
            fornecedor=orcamento.fornecedor,
            preco_unitario=preco_unit,
            frete=frete_val,
            preco_total=preco_tot,
            link=orcamento.link,
            selecionado=orcamento.selecionado,
            data_cotacao=orcamento.data_cotacao,
        )
        pedidos_dict[item.id].cotacoes.append(detalhe)
        pedidos_dict[item.id].total_cotacoes += 1

        if orcamento.selecionado:
            pedidos_dict[item.id].fornecedor_vencedor = orcamento.fornecedor
            pedidos_dict[item.id].preco_unitario_vencedor = preco_unit
            pedidos_dict[item.id].preco_total_vencedor = preco_tot

    pedidos_lista = list(pedidos_dict.values())
    for p in pedidos_lista:
        if not p.fornecedor_vencedor and p.cotacoes:
            melhor = min(p.cotacoes, key=lambda c: c.preco_total)
            p.fornecedor_vencedor = melhor.fornecedor
            p.preco_unitario_vencedor = melhor.preco_unitario
            p.preco_total_vencedor = melhor.preco_total

    # Cálculo de estatísticas comparativas (apenas quando há filtro de termo ou item_id)
    tem_filtro = bool((termo_str and termo_str.strip()) or item_id_int is not None)
    if tem_filtro and cotacoes:
        menor_cotacao = min(cotacoes, key=lambda c: c.preco_unitario)
        menor_preco = menor_cotacao.preco_unitario
        fornecedor_menor = menor_cotacao.fornecedor

        # Última cotação vencedora / comprada
        ultima_vencedora = next((c for c in cotacoes if c.selecionado), None)
        ultimo_preco = ultima_vencedora.preco_unitario if ultima_vencedora else None
        ultimo_fornecedor = ultima_vencedora.fornecedor if ultima_vencedora else None
        data_ultima_compra = (
            (ultima_vencedora.data_compra or ultima_vencedora.data_cotacao)
            if ultima_vencedora
            else None
        )

        media_preco = round(sum(c.preco_unitario for c in cotacoes) / len(cotacoes), 2)
        estatisticas = EstatisticasHistorico(
            total_cotacoes=len(cotacoes),
            total_pedidos=len(pedidos_lista),
            menor_preco_unitario=menor_preco,
            fornecedor_menor_preco=fornecedor_menor,
            ultimo_preco_pago=ultimo_preco,
            ultimo_fornecedor_pago=ultimo_fornecedor,
            data_ultima_compra=data_ultima_compra,
            media_preco_unitario=media_preco,
        )
    else:
        estatisticas = EstatisticasHistorico(total_cotacoes=0, total_pedidos=0)

    total_pedidos = len(pedidos_lista)
    total_paginas = max(1, math.ceil(total_pedidos / tamanho_pagina_int))
    inicio = (pagina_int - 1) * tamanho_pagina_int
    fim = inicio + tamanho_pagina_int
    pedidos_paginados = pedidos_lista[inicio:fim]

    return HistoricoOrcamentosResponse(
        termo=termo_str,
        item_id=item_id_int,
        pagina=pagina_int,
        tamanho_pagina=tamanho_pagina_int,
        total_pedidos=total_pedidos,
        total_paginas=total_paginas,
        estatisticas=estatisticas,
        pedidos=pedidos_paginados,
        cotacoes=cotacoes,
    )


@router.get("/orcamentos/itens-cotados", response_model=list[SugestaoItemCotado])
def listar_itens_cotados_frequentes(
    limite: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """
    Retorna a lista dos itens que já foram cotados anteriormente,
    com contagem de cotações e última cotação.
    """
    itens = (
        db.query(
            ListaCompras.nome,
            ListaCompras.item_id,
            func.count(Orcamento.id).label("total_cotacoes"),
            func.max(Orcamento.data_cotacao).label("ultima_cotacao_em"),
        )
        .join(Orcamento, Orcamento.lista_compras_id == ListaCompras.id)
        .group_by(ListaCompras.nome, ListaCompras.item_id)
        .order_by(func.count(Orcamento.id).desc(), func.max(Orcamento.data_cotacao).desc())
        .limit(limite)
        .all()
    )

    sugestoes: list[SugestaoItemCotado] = []
    for nome, item_id, total_cotacoes, ultima_cotacao_em in itens:
        # Pega a última cotação desse item para obter fornecedor e preço
        ultima_cotacao = (
            db.query(Orcamento)
            .join(ListaCompras, Orcamento.lista_compras_id == ListaCompras.id)
            .filter(ListaCompras.nome == nome)
            .order_by(Orcamento.data_cotacao.desc(), Orcamento.id.desc())
            .first()
        )
        sugestoes.append(
            SugestaoItemCotado(
                nome=nome,
                item_id=item_id,
                total_cotacoes=total_cotacoes,
                ultima_cotacao_em=ultima_cotacao_em,
                ultimo_fornecedor=ultima_cotacao.fornecedor if ultima_cotacao else None,
                ultimo_preco=float(ultima_cotacao.preco_unitario) if ultima_cotacao else None,
            )
        )

    return sugestoes
