from datetime import date
from typing import Optional

from pydantic import BaseModel, Field, field_validator

MES = r"^\d{4}-(0[1-9]|1[0-2])$"
MAX_CONTADOR = 999_999_999


class PrecoDados(BaseModel):
    inicio: str = Field(..., pattern=MES, description="Primeiro mês em que o preço vale (AAAA-MM)")
    mensalidade: float = Field(default=0, ge=0, le=9_999_999)
    franquia_pb: int = Field(default=0, ge=0, le=MAX_CONTADOR)
    preco_pb: float = Field(default=0, ge=0, le=1000)
    franquia_color: int = Field(default=0, ge=0, le=MAX_CONTADOR)
    preco_color: float = Field(default=0, ge=0, le=1000)


class PrecoResponse(PrecoDados):
    id: int
    model_config = {"from_attributes": True}


class ImpressoraDados(BaseModel):
    nome: str = Field(..., min_length=2, max_length=100)
    setor: str = Field(..., min_length=2, max_length=60)
    contrato: Optional[str] = Field(default=None, max_length=40)
    vencimento: Optional[date] = None
    colorida: bool = False
    impostos_percentual: float = Field(default=0, ge=0, le=100)
    ativa: bool = True
    franquia_compartilhada: bool = False
    observacao: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("nome", "setor")
    @classmethod
    def validar_texto(cls, valor: str) -> str:
        limpo = valor.strip()
        if len(limpo) < 2:
            raise ValueError("O campo deve ter pelo menos 2 caracteres.")
        return limpo

    @field_validator("contrato", "observacao")
    @classmethod
    def validar_opcional(cls, valor: Optional[str]) -> Optional[str]:
        return (valor or "").strip() or None


class ImpressoraCreate(ImpressoraDados):
    preco: PrecoDados
    # contadores no momento do cadastro: ponto de partida do primeiro mês
    contador_inicial_pb: Optional[int] = Field(default=None, ge=0, le=MAX_CONTADOR)
    contador_inicial_color: Optional[int] = Field(default=None, ge=0, le=MAX_CONTADOR)


class ImpressoraResponse(ImpressoraDados):
    id: int
    precos: list[PrecoResponse]
    model_config = {"from_attributes": True}


class LeituraDados(BaseModel):
    contador_pb: Optional[int] = Field(default=None, ge=0, le=MAX_CONTADOR)
    contador_color: Optional[int] = Field(default=None, ge=0, le=MAX_CONTADOR)
    desconto_pb: int = Field(default=0, ge=0, le=MAX_CONTADOR)
    desconto_color: int = Field(default=0, ge=0, le=MAX_CONTADOR)
    extras: float = Field(default=0, ge=0, le=9_999_999)
    mensalidade_ajustada: Optional[float] = Field(default=None, ge=0, le=9_999_999)
    observacao: Optional[str] = Field(default=None, max_length=300)
    valor_fatura: Optional[float] = Field(default=None, ge=0, le=9_999_999)


class LeituraResponse(LeituraDados):
    cobrar: bool
    model_config = {"from_attributes": True}


class Calculo(BaseModel):
    paginas_pb: int
    paginas_color: int
    mensalidade: float
    valor_pb: float
    valor_color: float
    extras: float
    bruto: float
    impostos: float
    total: float


class LinhaLancamento(BaseModel):
    impressora_id: int
    nome: str
    setor: str
    colorida: bool
    ativa: bool
    contrato: Optional[str] = None
    vencimento: Optional[date] = None
    observacao: Optional[str] = None
    franquia_compartilhada: bool = False
    anterior_pb: Optional[int] = None
    anterior_color: Optional[int] = None
    mensalidade_contrato: Optional[float] = None
    # preço do mês, para a tela mostrar a conta
    preco: Optional[PrecoResponse] = None
    impostos_percentual: float = 0
    leitura: Optional[LeituraResponse] = None
    calculo: Optional[Calculo] = None


class LinhaResumo(BaseModel):
    impressora_id: int
    nome: str
    setor: str
    ativa: bool
    # posição 0 = janeiro; null = mês sem lançamento
    totais: list[Optional[float]]
    total: float
    paginas: int
    paginas_mes: list[Optional[int]]
    faturas: list[Optional[float]]
    faturado: float


class ResumoAno(BaseModel):
    ano: int
    anos: list[int]
    impressoras: list[LinhaResumo]
    totais_mes: list[float]
    total: float
    faturas_mes: list[float]
    faturado: float
    paginas: int
