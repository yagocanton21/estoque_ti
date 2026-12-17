from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session, selectinload
from database import get_db
from models.lista_compras import ListaCompras
from schemas.lista_compras import GerarPdfOrcamentoRequest, PdfOrcamentoResponse
from services.gerador_pdf import gerar_pdf_orcamento_bytes, sanitizar_nome_arquivo
from datetime import datetime, timezone
import re

router = APIRouter(prefix="/lista-compras", tags=["Lista de Compras"])
MAX_PDF_BYTES = 10 * 1024 * 1024


@router.post("/{id}/gerar-pdf")
def gerar_e_armazenar_pdf_orcamento(
    id: int,
    dados: GerarPdfOrcamentoRequest,
    db: Session = Depends(get_db),
):
    db_item = (
        db.query(ListaCompras)
        .options(selectinload(ListaCompras.orcamentos))
        .filter(ListaCompras.id == id)
        .first()
    )
    if not db_item:
        raise HTTPException(status_code=404, detail="Item não encontrado")

    if not db_item.orcamentos:
        raise HTTPException(
            status_code=400,
            detail="Adicione ao menos um orçamento antes de gerar o PDF",
        )

    nome_arquivo = sanitizar_nome_arquivo(db_item.nome)
    atualizado_em = datetime.now(timezone.utc)

    conteudo_pdf = gerar_pdf_orcamento_bytes(
        item_nome=db_item.nome,
        item_quantidade=db_item.quantidade,
        orcamentos=db_item.orcamentos,
        cidade=dados.cidade,
        solicitante=dados.solicitante,
        destinatario=dados.destinatario,
        assinatura=dados.assinatura,
        data_documento=atualizado_em,
    )

    db_item.orcamento_pdf = conteudo_pdf
    db_item.orcamento_pdf_nome = nome_arquivo
    db_item.orcamento_pdf_atualizado_em = atualizado_em
    db.commit()

    return Response(
        content=conteudo_pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{nome_arquivo}"',
            "X-PDF-Filename": nome_arquivo,
            "Cache-Control": "private, no-store",
        },
    )


@router.put("/{id}/pdf", response_model=PdfOrcamentoResponse)
async def armazenar_pdf_orcamento(
    id: int,
    request: Request,
    db: Session = Depends(get_db),
):
    db_item = db.query(ListaCompras).filter(ListaCompras.id == id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item não encontrado")

    if request.headers.get("content-type", "").split(";", 1)[0] != "application/pdf":
        raise HTTPException(status_code=415, detail="Envie um arquivo PDF válido")

    conteudo = await request.body()
    if not conteudo or not conteudo.startswith(b"%PDF-"):
        raise HTTPException(status_code=422, detail="O arquivo enviado não é um PDF válido")
    if len(conteudo) > MAX_PDF_BYTES:
        raise HTTPException(status_code=413, detail="O PDF deve ter no máximo 10 MB")

    nome_recebido = request.headers.get("x-pdf-filename", f"Orcamento_{id}.pdf")
    nome_arquivo = re.sub(r"[^A-Za-z0-9._-]+", "_", nome_recebido.strip())[:180]
    if not nome_arquivo.lower().endswith(".pdf"):
        nome_arquivo += ".pdf"

    atualizado_em = datetime.now(timezone.utc)
    db_item.orcamento_pdf = conteudo
    db_item.orcamento_pdf_nome = nome_arquivo
    db_item.orcamento_pdf_atualizado_em = atualizado_em
    db.commit()

    return {
        "tem_pdf": True,
        "pdf_nome": nome_arquivo,
        "pdf_atualizado_em": atualizado_em,
    }


@router.get("/{id}/pdf")
def visualizar_pdf_orcamento(id: int, db: Session = Depends(get_db)):
    db_item = db.query(ListaCompras).filter(ListaCompras.id == id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    if not db_item.orcamento_pdf:
        raise HTTPException(status_code=404, detail="Este item ainda não possui PDF salvo")

    nome_arquivo = db_item.orcamento_pdf_nome or f"Orcamento_{id}.pdf"
    return Response(
        content=db_item.orcamento_pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="{nome_arquivo}"',
            "Cache-Control": "private, no-store",
        },
    )
