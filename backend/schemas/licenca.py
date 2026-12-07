from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

Ferramenta = Literal["claude", "chatgpt", "gemini", "copilot", "cursor", "office365", "internet", "outro"]
Tipo = Literal["individual", "familia", "equipe"]
Ciclo = Literal["mensal", "anual"]
FormaPagamento = Literal["cartao_empresa", "cartao_pessoal_reembolso", "boleto", "pix", "outro"]
Status = Literal["ativa", "teste", "suspensa", "cancelada"]

MAX_VAGAS = 500


def _texto_obrigatorio(valor: str, minimo: int = 2) -> str:
    limpo = valor.strip()
    if len(limpo) < minimo:
        raise ValueError(f"O campo deve ter pelo menos {minimo} caracteres.")
    return limpo


def _texto_opcional(valor: Optional[str]) -> Optional[str]:
    if valor is None:
        return None
    limpo = valor.strip()
    return limpo or None


class MembroBase(BaseModel):
    pessoa: str = Field(..., min_length=2, max_length=150)
    conta_usada: Optional[str] = Field(default=None, max_length=150)
    desde: Optional[date] = None

    @field_validator("pessoa")
    @classmethod
    def validar_pessoa(cls, valor: str) -> str:
        return _texto_obrigatorio(valor)

    @field_validator("conta_usada")
    @classmethod
    def validar_conta(cls, valor: Optional[str]) -> Optional[str]:
        return _texto_opcional(valor)


class MembroCreate(MembroBase):
    pass


class MembroUpdate(MembroBase):
    pass


class MembroResponse(MembroBase):
    id: int
    ativo: bool
    removido_em: Optional[datetime] = None

    model_config = {"from_attributes": True}


class AssinaturaBase(BaseModel):
    ferramenta: Ferramenta
    nome: str = Field(..., min_length=2, max_length=150)
    plano: str = Field(..., min_length=1, max_length=80)
    tipo: Tipo
    conta_titular: str = Field(..., min_length=2, max_length=150)
    vagas: int = Field(default=1, ge=1, le=MAX_VAGAS)
    valor: float = Field(..., gt=0, le=99_999_999, description="Valor em reais cobrado por ciclo")
    valor_por_vaga: Optional[float] = Field(default=None, gt=0, le=99_999_999, description="Se informado, o valor é calculado")
    ciclo: Ciclo = "mensal"
    forma_pagamento: FormaPagamento
    cartao_final: Optional[str] = Field(default=None, max_length=4)
    forma_pagamento_outra: Optional[str] = Field(default=None, max_length=100)
    responsavel_pagamento: Optional[str] = Field(default=None, max_length=150)
    proxima_renovacao: Optional[date] = Field(default=None, description="Data da renovação (só anual)")
    dia_cobranca: Optional[int] = Field(default=None, ge=1, le=31, description="Dia do mês da cobrança (só mensal)")
    status: Status = "ativa"
    observacao: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("nome", "conta_titular")
    @classmethod
    def validar_textos(cls, valor: str) -> str:
        return _texto_obrigatorio(valor)

    @field_validator("plano")
    @classmethod
    def validar_plano(cls, valor: str) -> str:
        return _texto_obrigatorio(valor, minimo=1)

    @field_validator("cartao_final", "forma_pagamento_outra", "responsavel_pagamento", "observacao")
    @classmethod
    def validar_opcionais(cls, valor: Optional[str]) -> Optional[str]:
        return _texto_opcional(valor)

    @field_validator("valor")
    @classmethod
    def arredondar_valor(cls, valor: float) -> float:
        return round(valor, 2)

    @model_validator(mode="after")
    def validar_regras(self):
        if self.tipo == "individual" and self.vagas != 1:
            raise ValueError("Assinatura individual tem exatamente 1 vaga.")
        # mensal guarda só o dia; anual guarda a data completa
        if self.ciclo == "mensal":
            self.proxima_renovacao = None
        else:
            self.dia_cobranca = None
        if self.forma_pagamento == "outro":
            if not self.forma_pagamento_outra:
                raise ValueError("Descreva a forma de pagamento.")
        else:
            self.forma_pagamento_outra = None
        if self.cartao_final is not None:
            if not self.forma_pagamento.startswith("cartao_"):
                raise ValueError("O final do cartão só vale para pagamento com cartão.")
            if len(self.cartao_final) != 4 or not self.cartao_final.isdigit():
                raise ValueError("Informe só os 4 últimos dígitos do cartão.")
        if self.valor_por_vaga is not None:
            self.valor_por_vaga = round(self.valor_por_vaga, 2)
            self.valor = round(self.valor_por_vaga * self.vagas, 2)
            if self.valor > 99_999_999:
                raise ValueError("O total das vagas passa do valor máximo.")
        if self.valor <= 0:
            raise ValueError("O valor deve ser maior que zero.")
        return self


class AssinaturaCreate(AssinaturaBase):
    membros: list[MembroCreate] = Field(default_factory=list, max_length=MAX_VAGAS)

    @model_validator(mode="after")
    def validar_membros(self):
        if len(self.membros) > self.vagas:
            raise ValueError("Há mais membros do que vagas.")
        nomes = [membro.pessoa.casefold() for membro in self.membros]
        if len(nomes) != len(set(nomes)):
            raise ValueError("A mesma pessoa foi informada mais de uma vez.")
        return self


class AssinaturaUpdate(AssinaturaBase):
    pass


class AssinaturaResponse(AssinaturaBase):
    id: int
    criado_em: datetime
    atualizado_em: datetime
    custo_mensal: float
    custo_por_pessoa: Optional[float] = None
    proxima_cobranca: Optional[date] = None
    membros: list[MembroResponse] = Field(validation_alias="membros_ativos")

    model_config = {"from_attributes": True, "populate_by_name": True}

    # o banco pode ter dados que a regra nova não aceitaria; a resposta não revalida
    @model_validator(mode="after")
    def validar_regras(self):
        return self


class AssinaturaDetalheResponse(AssinaturaResponse):
    membros_removidos: list[MembroResponse] = Field(default_factory=list)


class CustoPorFerramenta(BaseModel):
    ferramenta: Ferramenta
    assinaturas: int
    custo_mensal: float


class ResumoLicencasResponse(BaseModel):
    custo_mensal: float
    assinaturas_ativas: int
    pessoas_atendidas: int
    vagas_total: int
    vagas_livres: int
    renovacoes_proximas: int
    por_ferramenta: list[CustoPorFerramenta]
