from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from database import get_db
from services import rede

router = APIRouter(prefix="/rede", tags=["Situação da Rede"])


@router.get("/status")
def status_da_rede(db: Session = Depends(get_db)):
    """Online/offline e IPs repetidos de todas as máquinas e equipamentos ativos."""
    return rede.montar_status(db)


@router.get("/conflitos")
def conflitos_de_ip(
    ip: str = Query(..., max_length=200),
    categoria: Literal["maquina", "equipamento"] = Query(...),
    id: Optional[int] = Query(None, description="Registro em edição, ignorado na busca"),
    db: Session = Depends(get_db),
):
    return rede.buscar_conflitos(db, ip, categoria, id)
