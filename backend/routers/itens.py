from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
import os
import secrets
from PIL import Image
from sqlalchemy.orm import Session
from database import get_db
from models.item import Item
from schemas.item import ItemCreate, ItemResponse
from pydantic import BaseModel
from typing import List
from sqlalchemy import func, or_
from services.financeiro import resumo_financeiro

class PaginatedItemResponse(BaseModel):
    total: int
    items: List[ItemResponse]
router = APIRouter(prefix="/itens", tags=["Itens"])
DIRETORIO_UPLOADS = "/data/uploads"


def remover_foto_enviada(item_id: int, foto_url: str | None) -> None:
    """
    Apaga somente uma foto enviada para este item. foto_url vem do usuário,
    então nunca é usada como caminho: vale só o nome do arquivo com o prefixo do item.
    """
    if not foto_url or not foto_url.startswith("/uploads/"):
        return
    nome = foto_url.removeprefix("/uploads/")
    if "/" in nome or "\\" in nome or not nome.startswith(f"{item_id}_foto"):
        return
    try:
        os.remove(os.path.join(DIRETORIO_UPLOADS, nome))
    except (OSError, ValueError):
        pass

@router.get("/", response_model=list[ItemResponse])
def listar_itens(db: Session = Depends(get_db)):
    return db.query(Item).all()

@router.get("/paginado", response_model=PaginatedItemResponse)
def listar_itens_paginado(
    skip: int = 0,
    limit: int = 10,
    q: str | None = None,
    status: str | None = None,
    db: Session = Depends(get_db),
):
    consulta = db.query(Item)
    minimo = func.coalesce(Item.quantidade_minima, 0)

    if q and q.strip():
        termo = f"%{q.strip()}%"
        consulta = consulta.filter(
            or_(
                Item.nome.ilike(termo),
                Item.marca.ilike(termo),
                Item.modelo.ilike(termo),
            )
        )

    if status == "normal":
        consulta = consulta.filter(Item.quantidade > minimo)
    elif status == "limite":
        consulta = consulta.filter(Item.quantidade == minimo)
    elif status == "abaixo":
        consulta = consulta.filter(Item.quantidade < minimo)

    total = consulta.count()
    items = consulta.offset(skip).limit(limit).all()
    return {"total": total, "items": items}

@router.get("/buscar", response_model=list[ItemResponse])
def buscar_itens_por_nome(q: str, limit: int = 10, db: Session = Depends(get_db)):
    return db.query(Item).filter(Item.nome.ilike(f"%{q}%")).limit(limit).all()


@router.get("/criticos/paginado", response_model=PaginatedItemResponse)
def listar_itens_criticos_paginados(skip: int = 0, limit: int = 10, db: Session = Depends(get_db)):
    minimo = func.coalesce(Item.quantidade_minima, 0)
    consulta = db.query(Item).filter(Item.quantidade <= minimo)
    total = consulta.count()
    items = (
        consulta
        .order_by((minimo - Item.quantidade).desc(), Item.nome.asc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return {"total": total, "items": items}

@router.get("/resumo-financeiro")
def obter_resumo_financeiro(db: Session = Depends(get_db)):
    return resumo_financeiro(db)


@router.get("/{id}", response_model=ItemResponse)
def buscar_item(id: int, db: Session = Depends(get_db)):
    db_item = db.query(Item).filter(Item.id == id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    return db_item

@router.post("/", response_model=ItemResponse, status_code=201)
def cadastrar_item(item: ItemCreate, db: Session = Depends(get_db)):
    novo_item = Item(**item.model_dump())
    db.add(novo_item)
    db.commit()
    db.refresh(novo_item)
    return novo_item

@router.put("/{id}", response_model=ItemResponse, status_code=200)
def atualizar_item(id: int, item: ItemCreate, db: Session = Depends(get_db)):
    db_item = db.query(Item).filter(Item.id == id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    if item.quantidade != db_item.quantidade:
        raise HTTPException(
            status_code=400,
            detail="Para alterar a quantidade, use Ajuste de estoque e informe o motivo",
        )
    foto_anterior = db_item.foto_url
    for campo, valor in item.model_dump().items():
        if campo == "quantidade":
            continue
        # quem não envia o preço não apaga o que já está salvo
        if campo == "preco_unitario" and campo not in item.model_fields_set:
            continue
        setattr(db_item, campo, valor)
    db.commit()
    db.refresh(db_item)
    if db_item.foto_url != foto_anterior:
        remover_foto_enviada(id, foto_anterior)
    return db_item

from schemas.item import ItemCreate, ItemResponse, ItemHistoricoResponse

@router.get("/{id}/historico", response_model=ItemHistoricoResponse)
def obter_historico_item(id: int, db: Session = Depends(get_db)):
    from models.movimentacao import Movimentacao
    db_item = db.query(Item).filter(Item.id == id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item não encontrado")

    movimentacoes = (
        db.query(Movimentacao)
        .filter(Movimentacao.item_id == id)
        .order_by(Movimentacao.data.desc())
        .all()
    )

    total_entradas = sum(m.quantidade for m in movimentacoes if m.tipo == "entrada")
    total_saidas = sum(m.quantidade for m in movimentacoes if m.tipo == "saida")
    total_ajustes = sum(1 for m in movimentacoes if m.tipo == "ajuste")

    return {
        "item": db_item,
        "total_entradas": total_entradas,
        "total_saidas": total_saidas,
        "total_ajustes": total_ajustes,
        "movimentacoes": movimentacoes,
    }

@router.delete("/{id}", status_code=204)
def deletar_item(id: int, db: Session = Depends(get_db)):
    from models.movimentacao import Movimentacao
    from models.lista_compras import ListaCompras
    from sqlalchemy.exc import IntegrityError

    db_item = db.query(Item).filter(Item.id == id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    tem_movimentacoes = db.query(Movimentacao).filter(Movimentacao.item_id == id).first()
    if tem_movimentacoes:
        raise HTTPException(
            status_code=409,
            detail="Este item possui movimentações registradas no histórico e não pode ser excluído para manter a auditoria.",
        )
    # Se houver itens na lista de compras vinculados, desvincula
    db.query(ListaCompras).filter(ListaCompras.item_id == id).update({"item_id": None})

    foto_url = db_item.foto_url
    db.delete(db_item)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Este item possui movimentações registradas no histórico e não pode ser excluído para manter a auditoria.",
        )
    # a foto só é apagada depois que a exclusão foi confirmada no banco
    remover_foto_enviada(id, foto_url)

@router.post("/{id}/foto", response_model=ItemResponse)
def upload_foto_item(id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    db_item = db.query(Item).filter(Item.id == id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="O arquivo deve ser uma imagem")
    
    os.makedirs(DIRETORIO_UPLOADS, exist_ok=True)
    # Garante extensão jpg; nome novo a cada envio para o navegador não exibir a foto antiga
    safe_filename = f"{id}_foto_{secrets.token_hex(4)}.jpg"
    filepath = os.path.join(DIRETORIO_UPLOADS, safe_filename)
    foto_anterior = db_item.foto_url
    temp_filepath = f"{filepath}.tmp.{os.getpid()}_{id}"
    
    try:
        image = Image.open(file.file)
        if image.mode in ("RGBA", "P"):
            image = image.convert("RGB")
        image.thumbnail((800, 800))
        image.save(temp_filepath, "JPEG", quality=85, optimize=True)
        os.replace(temp_filepath, filepath)
        
        db_item.foto_url = f"/uploads/{safe_filename}"
        db.commit()
        db.refresh(db_item)
        remover_foto_enviada(id, foto_anterior)
        return db_item
    except Exception as e:
        if os.path.exists(temp_filepath):
            try:
                os.remove(temp_filepath)
            except Exception:
                pass
        raise HTTPException(status_code=500, detail=f"Erro ao processar imagem: {str(e)}")
