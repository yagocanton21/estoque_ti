from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func, or_, update
from sqlalchemy.orm import Session, selectinload
from database import get_db
from models.item import Item
from models.lista_compras import ListaCompras
from models.movimentacao import Movimentacao
from schemas.lista_compras import (
    ListaComprasCreate,
    ListaComprasUpdate,
    ListaComprasResponse,
    PaginatedListaComprasResponse,
    CotacaoCreate,
    NovaCotacaoCreate,
)
from schemas.orcamento import (
    OrcamentoCreate,
    OrcamentoUpdate,
    OrcamentoResponse,
)
from models.orcamento import Orcamento
from services.financeiro import orcamento_vencedor, preco_medio
from datetime import datetime, timezone
from typing import Literal, Optional

router = APIRouter(prefix="/lista-compras", tags=["Lista de Compras"])


def consulta_com_orcamentos(db: Session):
    return db.query(ListaCompras).options(selectinload(ListaCompras.orcamentos))


def desmarcar_outros_orcamentos(
    db: Session,
    lista_compras_id: int,
    exceto_id: int | None = None,
) -> None:
    consulta = db.query(Orcamento).filter(
        Orcamento.lista_compras_id == lista_compras_id,
        Orcamento.selecionado.is_(True),
    )
    if exceto_id is not None:
        consulta = consulta.filter(Orcamento.id != exceto_id)
    consulta.update({Orcamento.selecionado: False}, synchronize_session=False)


@router.get("/", response_model=list[ListaComprasResponse])
def listar_itens_compras(db: Session = Depends(get_db)):
    return consulta_com_orcamentos(db).all()


def salvar_item_compra(db: Session) -> None:
    """Commit que traduz a violação do índice único (um registro ativo por item do estoque)."""
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Este produto do estoque já está na lista de compras.",
        )


def buscar_item_estoque_por_nome(db: Session, nome: str) -> Item | None:
    def normalizar(texto: str) -> str:
        return " ".join(texto.split()).casefold()

    alvo = normalizar(nome)
    for item_id, nome_item in db.query(Item.id, Item.nome).order_by(Item.id):
        if normalizar(nome_item) == alvo:
            return db.get(Item, item_id)
    return None


def montar_orcamentos(cotacao: CotacaoCreate) -> list[Orcamento]:
    """Converte as cotações recebidas; sem vencedora marcada, vale a de menor total."""
    agora = datetime.now(timezone.utc)
    orcamentos = [Orcamento(**o.model_dump(), data_cotacao=agora) for o in cotacao.orcamentos]
    if not any(o.selecionado for o in orcamentos):
        menor = min(orcamentos, key=lambda o: o.preco_unitario * cotacao.quantidade + o.frete)
        menor.selecionado = True
    return orcamentos


@router.get("/pendentes/paginado", response_model=PaginatedListaComprasResponse)
def listar_pendentes_paginado(
    skip: int = Query(0, ge=0),
    limit: int = Query(10, ge=1, le=100),
    q: Optional[str] = Query(None, description="Nome do produto ou fornecedor"),
    status: Optional[Literal["pendente", "comprado"]] = Query(None),
    db: Session = Depends(get_db),
):
    status_filtrados = [status] if status else ["pendente", "comprado"]
    consulta = consulta_com_orcamentos(db).filter(ListaCompras.status.in_(status_filtrados))
    if q and q.strip():
        termo = f"%{q.strip()}%"
        consulta = consulta.filter(
            or_(
                ListaCompras.nome.ilike(termo),
                ListaCompras.orcamentos.any(Orcamento.fornecedor.ilike(termo)),
            )
        )
    total = consulta.count()
    items = consulta.order_by(ListaCompras.id.asc()).offset(skip).limit(limit).all()
    return {"total": total, "items": items}


@router.get("/metricas")
def obter_metricas_compras(db: Session = Depends(get_db)):
    """Retorna contadores de status e valor total estimado/aprovado para resumo no topo da tela."""
    itens_em_andamento = (
        consulta_com_orcamentos(db)
        .filter(ListaCompras.status.in_(["pendente", "comprado"]))
        .all()
    )
    
    total_pendentes = sum(1 for item in itens_em_andamento if item.status == "pendente")
    total_comprados = sum(1 for item in itens_em_andamento if item.status == "comprado")
    total_entregues = db.query(ListaCompras).filter(ListaCompras.status == "entregue").count()

    valor_total_estimado = 0.0
    for item in itens_em_andamento:
        if not item.orcamentos:
            continue
        vencedor = next((o for o in item.orcamentos if o.selecionado), None)
        if not vencedor:
            # Se ainda não escolheu vencedor, considera o de menor valor total como estimativa
            vencedor = min(
                item.orcamentos,
                key=lambda o: float(o.preco_unitario) * item.quantidade + float(o.frete),
            )
        valor_total_estimado += float(vencedor.preco_unitario) * item.quantidade + float(vencedor.frete)

    return {
        "total_pendentes": total_pendentes,
        "total_comprados": total_comprados,
        "total_entregues": total_entregues,
        "valor_total_estimado": round(valor_total_estimado, 2),
    }


@router.get("/{id}", response_model=ListaComprasResponse)
def buscar_item_compra(id: int, db: Session = Depends(get_db)):
    db_item = consulta_com_orcamentos(db).filter(ListaCompras.id == id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    return db_item


@router.post("/", response_model=ListaComprasResponse, status_code=201)
def adicionar_item_compra(item: ListaComprasCreate, db: Session = Depends(get_db)):
    if item.item_id is not None and db.get(Item, item.item_id) is None:
        raise HTTPException(status_code=404, detail="Item do estoque não encontrado")
    novo_item = ListaCompras(**item.model_dump())
    db.add(novo_item)
    salvar_item_compra(db)
    db.refresh(novo_item)
    return novo_item


@router.post("/cotacao", response_model=ListaComprasResponse, status_code=201)
def criar_pedido_com_cotacoes(dados: NovaCotacaoCreate, db: Session = Depends(get_db)):
    """Cria o pedido e as cotações na mesma transação."""
    if dados.item_id is not None and db.get(Item, dados.item_id) is None:
        raise HTTPException(status_code=404, detail="Item do estoque não encontrado")
    novo_item = ListaCompras(
        item_id=dados.item_id,
        nome=dados.nome,
        quantidade=dados.quantidade,
        orcamentos=montar_orcamentos(dados),
    )
    db.add(novo_item)
    salvar_item_compra(db)
    db.refresh(novo_item)
    return novo_item


@router.post("/{id}/cotacao", response_model=ListaComprasResponse, status_code=201)
def cotar_pedido_existente(id: int, dados: CotacaoCreate, db: Session = Depends(get_db)):
    """Primeiras cotações de um pedido que já está na lista (ex.: estoque baixo)."""
    db_item = consulta_com_orcamentos(db).filter(ListaCompras.id == id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    if db_item.status not in ("pendente", "comprado"):
        raise HTTPException(status_code=409, detail="Esta compra já foi entregue ou cancelada.")
    conflito = "Este pedido já possui cotações. Atualize a página."
    if db_item.orcamentos:
        raise HTTPException(status_code=409, detail=conflito)
    db_item.quantidade = dados.quantidade
    db_item.orcamentos = montar_orcamentos(dados)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail=conflito)
    db.refresh(db_item)
    return db_item


@router.put("/{id}", response_model=ListaComprasResponse, status_code=200)
def atualizar_item_compra(id: int, item: ListaComprasUpdate, db: Session = Depends(get_db)):
    db_item = db.query(ListaCompras).filter(ListaCompras.id == id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    
    update_data = item.model_dump(exclude_unset=True)
    
    if update_data.get("status") in ["comprado", "entregue"] and db_item.status not in ["comprado", "entregue"]:
        db_item.data_compra = datetime.now(timezone.utc)
    elif update_data.get("status") in ["pendente", "cancelado"]:
        db_item.data_compra = None
        
    for campo, valor in update_data.items():
        # colunas obrigatórias: null explícito é ignorado em vez de estourar no banco
        if valor is None and campo in ("nome", "quantidade", "status"):
            continue
        setattr(db_item, campo, valor)

    salvar_item_compra(db)
    db.refresh(db_item)
    return db_item


@router.post("/{id}/entregar", response_model=ListaComprasResponse)
def entregar_item_compra(id: int, db: Session = Depends(get_db)):
    """
    Marca a compra como entregue e dá entrada no estoque na mesma transação.
    Repetir a chamada não soma o estoque de novo.
    """
    agora = datetime.now(timezone.utc)
    # Atualização condicional primeiro: só uma requisição consegue mudar o status
    resultado = db.execute(
        update(ListaCompras)
        .where(ListaCompras.id == id, ListaCompras.status.in_(["pendente", "comprado"]))
        .values(status="entregue", data_compra=func.coalesce(ListaCompras.data_compra, agora))
    )
    if resultado.rowcount == 0:
        if db.get(ListaCompras, id) is None:
            raise HTTPException(status_code=404, detail="Item não encontrado")
        raise HTTPException(status_code=409, detail="Esta compra já foi entregue ou cancelada.")

    compra = db.get(ListaCompras, id)
    item = db.get(Item, compra.item_id) if compra.item_id else buscar_item_estoque_por_nome(db, compra.nome)
    if item:
        compra.item_id = item.id
        valores = {"quantidade": Item.quantidade + compra.quantidade}
        vencedor = orcamento_vencedor(compra)
        if vencedor and vencedor.preco_unitario > 0:
            valores["preco_unitario"] = preco_medio(compra.quantidade, vencedor.preco_unitario)
        db.execute(update(Item).where(Item.id == item.id).values(**valores))
        db.refresh(item)
        db.add(
            Movimentacao(
                item_id=item.id,
                tipo="entrada",
                quantidade=compra.quantidade,
                quantidade_anterior=item.quantidade - compra.quantidade,
                quantidade_resultante=item.quantidade,
                observacao="Compra Entregue (Lista de Compras)",
            )
        )
    db.commit()
    db.refresh(compra)
    return compra


@router.delete("/{id}", status_code=204)
def deletar_item_compra(id: int, db: Session = Depends(get_db)):
    db_item = db.query(ListaCompras).filter(ListaCompras.id == id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    db.delete(db_item)
    db.commit()


@router.post("/{id}/orcamentos", response_model=OrcamentoResponse, status_code=201)
def adicionar_orcamento(id: int, orcamento: OrcamentoCreate, db: Session = Depends(get_db)):
    lista_item = db.query(ListaCompras).filter(ListaCompras.id == id).first()
    if not lista_item:
        raise HTTPException(status_code=404, detail="Item da lista de compras não encontrado")
    
    if orcamento.selecionado:
        desmarcar_outros_orcamentos(db, id)

    novo_orcamento = Orcamento(
        **orcamento.model_dump(),
        lista_compras_id=id,
        data_cotacao=datetime.now(timezone.utc),
    )
    db.add(novo_orcamento)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Não foi possível selecionar o orçamento. Tente novamente.",
        )
    db.refresh(novo_orcamento)
    return novo_orcamento


@router.put("/orcamentos/{orcamento_id}", response_model=OrcamentoResponse)
def atualizar_orcamento(orcamento_id: int, orcamento: OrcamentoUpdate, db: Session = Depends(get_db)):
    db_orc = db.query(Orcamento).filter(Orcamento.id == orcamento_id).first()
    if not db_orc:
        raise HTTPException(status_code=404, detail="Orçamento não encontrado")
    
    update_data = orcamento.model_dump(exclude_unset=True)
    if update_data.get("selecionado") is True:
        desmarcar_outros_orcamentos(
            db,
            db_orc.lista_compras_id,
            exceto_id=db_orc.id,
        )
    for campo, valor in update_data.items():
        setattr(db_orc, campo, valor)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Não foi possível selecionar o orçamento. Tente novamente.",
        )
    db.refresh(db_orc)
    return db_orc


@router.delete("/orcamentos/{orcamento_id}", status_code=204)
def deletar_orcamento(orcamento_id: int, db: Session = Depends(get_db)):
    db_orc = db.query(Orcamento).filter(Orcamento.id == orcamento_id).first()
    if not db_orc:
        raise HTTPException(status_code=404, detail="Orçamento não encontrado")
    db.delete(db_orc)
    db.commit()
