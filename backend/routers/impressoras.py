import os
from pathlib import Path as Caminho
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Path, Query, Response, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from database import get_db
from models.impressora import Impressora, ImpressoraLeitura, ImpressoraPreco
from schemas.impressora import (
    MES,
    ImpressoraCreate,
    ImpressoraDados,
    ImpressoraResponse,
    LeituraDados,
    LinhaLancamento,
    PrecoDados,
    ResumoAno,
)
from services.impressoras import calcular, contador_anterior, contador_posterior, grupo_de, preco_do_mes

router = APIRouter(prefix="/impressoras", tags=["Impressoras"])


def _todas(db: Session) -> list[Impressora]:
    return (
        db.query(Impressora)
        .options(selectinload(Impressora.precos), selectinload(Impressora.leituras))
        .order_by(Impressora.ativa.desc(), Impressora.setor, Impressora.nome)
        .all()
    )


def _buscar(db: Session, impressora_id: int) -> Impressora:
    impressora = db.get(Impressora, impressora_id)
    if not impressora:
        raise HTTPException(status_code=404, detail="Impressora não encontrada")
    return impressora


def _gravar(db: Session, mensagem_repetido: str) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail=mensagem_repetido)


def _mes_anterior(mes: str) -> str:
    ano, numero = int(mes[:4]), int(mes[5:])
    return f"{ano - 1}-12" if numero == 1 else f"{ano}-{numero - 1:02d}"


def _linha(impressora: Impressora, mes: str, todas: list[Impressora]) -> dict:
    leitura = next((l for l in impressora.leituras if l.mes == mes), None)
    preco = preco_do_mes(impressora, mes)
    return {
        "impressora_id": impressora.id,
        "nome": impressora.nome,
        "setor": impressora.setor,
        "colorida": impressora.colorida,
        "ativa": impressora.ativa,
        "contrato": impressora.contrato,
        "vencimento": impressora.vencimento,
        "observacao": impressora.observacao,
        "franquia_compartilhada": impressora.franquia_compartilhada,
        "anterior_pb": contador_anterior(impressora, mes, "contador_pb"),
        "anterior_color": contador_anterior(impressora, mes, "contador_color"),
        "mensalidade_contrato": float(preco.mensalidade) if preco else None,
        "preco": preco,
        "impostos_percentual": float(impressora.impostos_percentual),
        "leitura": leitura,
        "calculo": calcular(impressora, leitura, grupo_de(impressora, todas)) if leitura else None,
    }


@router.get("/", response_model=list[ImpressoraResponse])
def listar_impressoras(db: Session = Depends(get_db)):
    return _todas(db)


@router.post("/", response_model=ImpressoraResponse, status_code=201)
def criar_impressora(dados: ImpressoraCreate, db: Session = Depends(get_db)):
    campos = dados.model_dump(exclude={"preco", "contador_inicial_pb", "contador_inicial_color"})
    impressora = Impressora(**campos, precos=[ImpressoraPreco(**dados.preco.model_dump())])
    if dados.contador_inicial_pb is not None or dados.contador_inicial_color is not None:
        impressora.leituras.append(ImpressoraLeitura(
            mes=_mes_anterior(dados.preco.inicio),
            contador_pb=dados.contador_inicial_pb,
            contador_color=dados.contador_inicial_color,
            cobrar=False,
        ))
    db.add(impressora)
    _gravar(db, "Já existe uma impressora com esse nome")
    return impressora


@router.put("/{impressora_id}", response_model=ImpressoraResponse)
def atualizar_impressora(impressora_id: int, dados: ImpressoraDados, db: Session = Depends(get_db)):
    impressora = _buscar(db, impressora_id)
    for campo, valor in dados.model_dump().items():
        setattr(impressora, campo, valor)
    _gravar(db, "Já existe uma impressora com esse nome")
    return impressora


@router.put("/{impressora_id}/precos", response_model=ImpressoraResponse)
def salvar_preco(impressora_id: int, dados: PrecoDados, db: Session = Depends(get_db)):
    """Mesmo mês de início corrige o preço; mês novo registra um reajuste."""
    impressora = _buscar(db, impressora_id)
    preco = next((p for p in impressora.precos if p.inicio == dados.inicio), None)
    if preco:
        for campo, valor in dados.model_dump().items():
            setattr(preco, campo, valor)
    else:
        impressora.precos.append(ImpressoraPreco(**dados.model_dump()))
    _gravar(db, "Já existe um preço para esse mês")
    db.refresh(impressora)
    return impressora


@router.delete("/{impressora_id}/precos/{preco_id}", status_code=204)
def excluir_preco(impressora_id: int, preco_id: int, db: Session = Depends(get_db)):
    impressora = _buscar(db, impressora_id)
    preco = next((p for p in impressora.precos if p.id == preco_id), None)
    if not preco:
        raise HTTPException(status_code=404, detail="Preço não encontrado")
    if len(impressora.precos) == 1:
        raise HTTPException(status_code=400, detail="A impressora precisa de pelo menos um preço")
    db.delete(preco)
    db.commit()
    return Response(status_code=204)


@router.get("/lancamentos", response_model=list[LinhaLancamento])
def listar_lancamentos(mes: str = Query(..., pattern=MES), db: Session = Depends(get_db)):
    # sem lançamento, só aparece quem está em uso e já tinha preço naquele mês
    todas = _todas(db)
    return [
        _linha(i, mes, todas) for i in todas
        if (i.ativa and preco_do_mes(i, mes)) or any(l.mes == mes for l in i.leituras)
    ]


@router.put("/{impressora_id}/leituras/{mes}", response_model=LinhaLancamento)
def salvar_leitura(
    dados: LeituraDados,
    impressora_id: int,
    mes: str = Path(..., pattern=MES),
    db: Session = Depends(get_db),
):
    impressora = _buscar(db, impressora_id)
    if not preco_do_mes(impressora, mes):
        raise HTTPException(status_code=400, detail=f"{impressora.nome}: não há preço cadastrado para esse mês")
    for campo, rotulo in (("contador_pb", "P&B"), ("contador_color", "colorido")):
        valor = getattr(dados, campo)
        if valor is None:
            continue
        anterior = contador_anterior(impressora, mes, campo)
        posterior = contador_posterior(impressora, mes, campo)
        if anterior is not None and valor < anterior:
            raise HTTPException(
                status_code=400,
                detail=f"{impressora.nome}: o contador {rotulo} ({valor}) é menor que o anterior ({anterior})",
            )
        if posterior is not None and valor > posterior:
            raise HTTPException(
                status_code=400,
                detail=f"{impressora.nome}: o contador {rotulo} ({valor}) é maior que o do mês seguinte ({posterior})",
            )
    leitura = next((l for l in impressora.leituras if l.mes == mes), None)
    if not leitura:
        leitura = ImpressoraLeitura(mes=mes)
        impressora.leituras.append(leitura)
    for campo, valor in dados.model_dump().items():
        setattr(leitura, campo, valor)
    leitura.cobrar = True
    _gravar(db, "Esse mês já foi lançado; recarregue a tela")
    db.refresh(impressora)
    return _linha(impressora, mes, _todas(db))


@router.delete("/{impressora_id}/leituras/{mes}", status_code=204)
def excluir_leitura(impressora_id: int, mes: str = Path(..., pattern=MES), db: Session = Depends(get_db)):
    impressora = _buscar(db, impressora_id)
    leitura = next((l for l in impressora.leituras if l.mes == mes), None)
    if not leitura:
        raise HTTPException(status_code=404, detail="Lançamento não encontrado")
    db.delete(leitura)
    db.commit()
    return Response(status_code=204)


@router.get("/resumo", response_model=ResumoAno)
def resumo_do_ano(ano: Optional[int] = Query(default=None, ge=2000, le=2100), db: Session = Depends(get_db)):
    impressoras = _todas(db)
    anos = sorted({int(l.mes[:4]) for i in impressoras for l in i.leituras if l.cobrar}, reverse=True)
    if ano is None:
        ano = anos[0] if anos else 2026

    linhas = []
    totais_mes = [0.0] * 12
    faturas_mes = [0.0] * 12
    for impressora in impressoras:
        totais: list[Optional[float]] = [None] * 12
        faturas: list[Optional[float]] = [None] * 12
        paginas_mes: list[Optional[int]] = [None] * 12
        for leitura in impressora.leituras:
            if not leitura.cobrar or int(leitura.mes[:4]) != ano:
                continue
            calculo = calcular(impressora, leitura, grupo_de(impressora, impressoras))
            indice = int(leitura.mes[5:]) - 1
            totais[indice] = calculo["total"]
            totais_mes[indice] += calculo["total"]
            if leitura.valor_fatura is not None:
                faturas[indice] = float(leitura.valor_fatura)
                faturas_mes[indice] += faturas[indice]
            paginas_mes[indice] = calculo["paginas_pb"] + calculo["paginas_color"]
        if any(valor is not None for valor in totais):
            linhas.append({
                "impressora_id": impressora.id,
                "nome": impressora.nome,
                "setor": impressora.setor,
                "ativa": impressora.ativa,
                "totais": totais,
                "total": round(sum(v for v in totais if v is not None), 2),
                "paginas": sum(v for v in paginas_mes if v is not None),
                "paginas_mes": paginas_mes,
                "faturas": faturas,
                "faturado": round(sum(v for v in faturas if v is not None), 2),
            })
    return {
        "ano": ano,
        "anos": anos,
        "impressoras": linhas,
        "totais_mes": [round(v, 2) for v in totais_mes],
        "total": round(sum(totais_mes), 2),
        "faturas_mes": [round(v, 2) for v in faturas_mes],
        "faturado": round(sum(faturas_mes), 2),
        "paginas": sum(linha["paginas"] for linha in linhas),
    }


# PDFs dos contratos: uma pasta por impressora, fora do banco
DIRETORIO_CONTRATOS = Caminho("/data/contratos_impressoras")
MAX_PDF_BYTES = 20 * 1024 * 1024


def _pasta_contratos(impressora_id: int) -> Caminho:
    return DIRETORIO_CONTRATOS / str(impressora_id)


def _impressora_ou_404(db: Session, impressora_id: int) -> Impressora:
    impressora = db.get(Impressora, impressora_id)
    if not impressora:
        raise HTTPException(status_code=404, detail="Impressora não encontrada")
    return impressora


def _arquivo_do_contrato(impressora_id: int, nome: str) -> Caminho:
    """Só aceita um nome simples dentro da pasta da impressora."""
    if nome != os.path.basename(nome) or nome in {"", ".", ".."} or not nome.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Nome de arquivo inválido")
    arquivo = _pasta_contratos(impressora_id) / nome
    if not arquivo.is_file():
        raise HTTPException(status_code=404, detail="Arquivo não encontrado")
    return arquivo


@router.get("/{impressora_id}/contratos")
def listar_contratos(impressora_id: int = Path(..., ge=1), db: Session = Depends(get_db)):
    _impressora_ou_404(db, impressora_id)
    pasta = _pasta_contratos(impressora_id)
    if not pasta.is_dir():
        return []
    return [{"nome": a.name, "tamanho": a.stat().st_size} for a in sorted(pasta.glob("*.pdf"))]


@router.get("/{impressora_id}/contratos/{nome}")
def baixar_contrato(impressora_id: int = Path(..., ge=1), nome: str = Path(...), db: Session = Depends(get_db)):
    _impressora_ou_404(db, impressora_id)
    return FileResponse(
        _arquivo_do_contrato(impressora_id, nome), media_type="application/pdf",
        content_disposition_type="inline", filename=nome,
    )


@router.post("/{impressora_id}/contratos", status_code=201)
def enviar_contrato(impressora_id: int = Path(..., ge=1), arquivo: UploadFile = File(...), db: Session = Depends(get_db)):
    _impressora_ou_404(db, impressora_id)
    nome = os.path.basename((arquivo.filename or "").replace("\\", "/")).strip()
    if not nome.lower().endswith(".pdf") or nome.lower() == ".pdf":
        raise HTTPException(status_code=400, detail="Envie um arquivo PDF.")
    conteudo = arquivo.file.read(MAX_PDF_BYTES + 1)
    if len(conteudo) > MAX_PDF_BYTES:
        raise HTTPException(status_code=400, detail="O PDF passa de 20 MB.")
    if not conteudo.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="O arquivo não é um PDF.")
    pasta = _pasta_contratos(impressora_id)
    pasta.mkdir(parents=True, exist_ok=True)
    destino = pasta / nome
    if destino.exists():
        raise HTTPException(status_code=400, detail="Já existe um arquivo com esse nome.")
    destino.write_bytes(conteudo)
    return {"nome": nome, "tamanho": len(conteudo)}


@router.delete("/{impressora_id}/contratos/{nome}", status_code=204)
def apagar_contrato(impressora_id: int = Path(..., ge=1), nome: str = Path(...), db: Session = Depends(get_db)):
    _impressora_ou_404(db, impressora_id)
    _arquivo_do_contrato(impressora_id, nome).unlink()
    return Response(status_code=204)
