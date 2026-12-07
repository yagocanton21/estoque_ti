from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from database import get_db
from models.licenca import LicencaAssinatura, LicencaMembro, hoje_no_brasil
from schemas.licenca import (
    AssinaturaCreate,
    AssinaturaDetalheResponse,
    AssinaturaResponse,
    AssinaturaUpdate,
    Ferramenta,
    FormaPagamento,
    MembroCreate,
    MembroResponse,
    MembroUpdate,
    ResumoLicencasResponse,
    Status,
)

router = APIRouter(prefix="/licencas", tags=["Licenças"])

DIAS_AVISO_RENOVACAO = 7
STATUS_FORA_DOS_TOTAIS = ("cancelada", "suspensa")


def _agora_utc() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _buscar_assinatura(db: Session, assinatura_id: int) -> LicencaAssinatura:
    assinatura = (
        db.query(LicencaAssinatura)
        .options(selectinload(LicencaAssinatura.membros))
        .filter(LicencaAssinatura.id == assinatura_id)
        .first()
    )
    if not assinatura:
        raise HTTPException(status_code=404, detail="Assinatura não encontrada")
    return assinatura


def _travar_assinatura(db: Session, assinatura_id: int) -> None:
    """
    Escreve na assinatura antes de contar as vagas. A escrita trava a linha
    (o banco inteiro no SQLite) até o commit, então dois cadastros simultâneos
    não passam do limite de vagas.
    """
    resultado = db.execute(
        update(LicencaAssinatura)
        .where(LicencaAssinatura.id == assinatura_id)
        .values(atualizado_em=_agora_utc())
    )
    if resultado.rowcount == 0:
        db.rollback()
        raise HTTPException(status_code=404, detail="Assinatura não encontrada")


def _membros_ativos(db: Session, assinatura_id: int) -> list[LicencaMembro]:
    return (
        db.query(LicencaMembro)
        .filter(LicencaMembro.assinatura_id == assinatura_id, LicencaMembro.ativo.is_(True))
        .all()
    )


def _pessoa_repetida(membros: list[LicencaMembro], pessoa: str, ignorar_id: Optional[int] = None) -> bool:
    chave = pessoa.casefold()
    return any(m.pessoa.casefold() == chave and m.id != ignorar_id for m in membros)


def _commit_membro(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Esta pessoa já é membro da assinatura")


@router.get("/", response_model=list[AssinaturaResponse])
def listar_assinaturas(
    q: Optional[str] = None,
    ferramenta: Optional[Ferramenta] = None,
    status: Optional[Status] = None,
    forma_pagamento: Optional[FormaPagamento] = None,
    db: Session = Depends(get_db),
):
    consulta = db.query(LicencaAssinatura).options(selectinload(LicencaAssinatura.membros))

    if status:
        consulta = consulta.filter(LicencaAssinatura.status == status)
    else:
        consulta = consulta.filter(LicencaAssinatura.status != "cancelada")
    if ferramenta:
        consulta = consulta.filter(LicencaAssinatura.ferramenta == ferramenta)
    if forma_pagamento:
        consulta = consulta.filter(LicencaAssinatura.forma_pagamento == forma_pagamento)
    if q and q.strip():
        termo = f"%{q.strip()[:150]}%"
        membro_encontrado = (
            select(LicencaMembro.id)
            .where(
                LicencaMembro.assinatura_id == LicencaAssinatura.id,
                LicencaMembro.ativo.is_(True),
                LicencaMembro.pessoa.ilike(termo),
            )
            .exists()
        )
        consulta = consulta.filter(
            or_(
                LicencaAssinatura.nome.ilike(termo),
                LicencaAssinatura.plano.ilike(termo),
                LicencaAssinatura.conta_titular.ilike(termo),
                membro_encontrado,
            )
        )

    return consulta.order_by(
        LicencaAssinatura.ferramenta,
        func.lower(LicencaAssinatura.plano),
        func.lower(LicencaAssinatura.nome),
        LicencaAssinatura.id,
    ).all()


@router.get("/resumo", response_model=ResumoLicencasResponse)
def resumo_licencas(ferramenta: Optional[Ferramenta] = None, db: Session = Depends(get_db)):
    consulta = (
        db.query(LicencaAssinatura)
        .options(selectinload(LicencaAssinatura.membros))
        .filter(LicencaAssinatura.status.notin_(STATUS_FORA_DOS_TOTAIS))
    )
    if ferramenta:
        consulta = consulta.filter(LicencaAssinatura.ferramenta == ferramenta)
    assinaturas = consulta.all()
    limite_renovacao = hoje_no_brasil() + timedelta(days=DIAS_AVISO_RENOVACAO)

    pessoas: set[str] = set()
    individuais = 0
    por_ferramenta: dict[str, dict] = {}
    custo_total = 0.0
    vagas_livres = 0
    renovacoes = 0

    for assinatura in assinaturas:
        custo_total += assinatura.custo_mensal
        if assinatura.tipo == "individual":
            # sem lista de membros: cada licença individual é uma pessoa
            individuais += 1
        else:
            ativos = assinatura.membros_ativos
            vagas_livres += max(assinatura.vagas - len(ativos), 0)
            pessoas.update(membro.pessoa.casefold() for membro in ativos)
        if assinatura.proxima_cobranca and assinatura.proxima_cobranca <= limite_renovacao:
            renovacoes += 1
        grupo = por_ferramenta.setdefault(
            assinatura.ferramenta,
            {"ferramenta": assinatura.ferramenta, "assinaturas": 0, "custo_mensal": 0.0},
        )
        grupo["assinaturas"] += 1
        grupo["custo_mensal"] += assinatura.custo_mensal

    for grupo in por_ferramenta.values():
        grupo["custo_mensal"] = round(grupo["custo_mensal"], 2)

    return {
        "custo_mensal": round(custo_total, 2),
        "assinaturas_ativas": len(assinaturas),
        "pessoas_atendidas": len(pessoas) + individuais,
        "vagas_total": sum(a.vagas for a in assinaturas),
        "vagas_livres": vagas_livres,
        "renovacoes_proximas": renovacoes,
        "por_ferramenta": sorted(por_ferramenta.values(), key=lambda g: g["custo_mensal"], reverse=True),
    }


@router.get("/{assinatura_id}", response_model=AssinaturaDetalheResponse)
def obter_assinatura(assinatura_id: int, db: Session = Depends(get_db)):
    return _buscar_assinatura(db, assinatura_id)


@router.post("/", response_model=AssinaturaDetalheResponse, status_code=201)
def criar_assinatura(dados: AssinaturaCreate, db: Session = Depends(get_db)):
    assinatura = LicencaAssinatura(**dados.model_dump(exclude={"membros"}))
    assinatura.membros = [LicencaMembro(**membro.model_dump(), ativo=True) for membro in dados.membros]
    db.add(assinatura)
    _commit_membro(db)
    return _buscar_assinatura(db, assinatura.id)


@router.put("/{assinatura_id}", response_model=AssinaturaDetalheResponse)
def atualizar_assinatura(assinatura_id: int, dados: AssinaturaUpdate, db: Session = Depends(get_db)):
    _travar_assinatura(db, assinatura_id)
    ocupadas = len(_membros_ativos(db, assinatura_id))
    if dados.vagas < ocupadas:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail=f"A assinatura tem {ocupadas} membros ativos. Remova membros antes de reduzir as vagas.",
        )

    assinatura = db.get(LicencaAssinatura, assinatura_id)
    for campo, valor in dados.model_dump().items():
        setattr(assinatura, campo, valor)
    db.commit()
    return _buscar_assinatura(db, assinatura_id)


@router.delete("/{assinatura_id}", status_code=204)
def excluir_assinatura(assinatura_id: int, db: Session = Depends(get_db)):
    assinatura = db.get(LicencaAssinatura, assinatura_id)
    if not assinatura:
        raise HTTPException(status_code=404, detail="Assinatura não encontrada")
    db.delete(assinatura)
    db.commit()
    return Response(status_code=204)


@router.post("/{assinatura_id}/membros", response_model=MembroResponse, status_code=201)
def adicionar_membro(assinatura_id: int, dados: MembroCreate, db: Session = Depends(get_db)):
    _travar_assinatura(db, assinatura_id)
    ativos = _membros_ativos(db, assinatura_id)
    vagas = db.execute(
        select(LicencaAssinatura.vagas).where(LicencaAssinatura.id == assinatura_id)
    ).scalar_one()

    if _pessoa_repetida(ativos, dados.pessoa):
        db.rollback()
        raise HTTPException(status_code=400, detail="Esta pessoa já é membro da assinatura")
    if len(ativos) >= vagas:
        db.rollback()
        raise HTTPException(status_code=400, detail="Assinatura sem vagas livres")

    membro = LicencaMembro(assinatura_id=assinatura_id, ativo=True, **dados.model_dump())
    db.add(membro)
    _commit_membro(db)
    db.refresh(membro)
    return membro


@router.put("/{assinatura_id}/membros/{membro_id}", response_model=MembroResponse)
def atualizar_membro(assinatura_id: int, membro_id: int, dados: MembroUpdate, db: Session = Depends(get_db)):
    membro = (
        db.query(LicencaMembro)
        .filter(LicencaMembro.id == membro_id, LicencaMembro.assinatura_id == assinatura_id)
        .first()
    )
    if not membro:
        raise HTTPException(status_code=404, detail="Membro não encontrado")
    if not membro.ativo:
        raise HTTPException(status_code=400, detail="Este membro já foi removido")
    if _pessoa_repetida(_membros_ativos(db, assinatura_id), dados.pessoa, ignorar_id=membro.id):
        raise HTTPException(status_code=400, detail="Esta pessoa já é membro da assinatura")

    for campo, valor in dados.model_dump().items():
        setattr(membro, campo, valor)
    _commit_membro(db)
    db.refresh(membro)
    return membro


@router.delete("/{assinatura_id}/membros/{membro_id}", response_model=MembroResponse)
def remover_membro(assinatura_id: int, membro_id: int, db: Session = Depends(get_db)):
    # atualização condicional: só remove quem ainda está ativo
    resultado = db.execute(
        update(LicencaMembro)
        .where(
            LicencaMembro.id == membro_id,
            LicencaMembro.assinatura_id == assinatura_id,
            LicencaMembro.ativo.is_(True),
        )
        .values(ativo=False, removido_em=_agora_utc())
    )
    if resultado.rowcount == 0:
        db.rollback()
        existe = (
            db.query(LicencaMembro.id)
            .filter(LicencaMembro.id == membro_id, LicencaMembro.assinatura_id == assinatura_id)
            .first()
        )
        if not existe:
            raise HTTPException(status_code=404, detail="Membro não encontrado")
        raise HTTPException(status_code=400, detail="Este membro já foi removido")

    db.commit()
    return db.get(LicencaMembro, membro_id)
