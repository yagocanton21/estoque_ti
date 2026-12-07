import calendar
import re
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import (
    Boolean, CheckConstraint, Column, Date, DateTime, ForeignKey, Index, Integer, Numeric, String, func, text,
)
from sqlalchemy.orm import relationship

from database import Base

FERRAMENTAS = ("claude", "chatgpt", "gemini", "copilot", "cursor", "office365", "internet", "outro")
TIPOS = ("individual", "familia", "equipe")
CICLOS = ("mensal", "anual")
FORMAS_PAGAMENTO = ("cartao_empresa", "cartao_pessoal_reembolso", "boleto", "pix", "outro")
STATUS = ("ativa", "teste", "suspensa", "cancelada")


def _lista_sql(valores: tuple[str, ...]) -> str:
    return ", ".join(f"'{valor}'" for valor in valores)


# o Brasil não tem horário de verão desde 2019
FUSO_BRASIL = timezone(timedelta(hours=-3))


def hoje_no_brasil() -> date:
    return datetime.now(FUSO_BRASIL).date()


def proxima_data_do_dia(dia: int, hoje: date) -> date:
    """Próxima data (hoje incluso) com esse dia do mês. Dia 31 vira o último dia nos meses mais curtos."""
    ano, mes = hoje.year, hoje.month
    for _ in range(2):
        candidata = date(ano, mes, min(dia, calendar.monthrange(ano, mes)[1]))
        if candidata >= hoje:
            return candidata
        ano, mes = (ano + 1, 1) if mes == 12 else (ano, mes + 1)
    return candidata


def _ordem_da_conta(membro: "LicencaMembro") -> tuple:
    """Ordena pela conta usada, com números em ordem numérica (licenca2 antes de licenca10). Sem conta vai ao fim."""
    conta = (membro.conta_usada or "").casefold()
    partes = [int(parte) if parte.isdecimal() else parte for parte in re.split(r"(\d+)", conta)]
    return (not conta, partes)


def _agora_utc() -> datetime:
    """Datas em UTC sem fuso (limite do SQLite)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class LicencaAssinatura(Base):
    """Assinatura de uma ferramenta de IA (Claude, ChatGPT, Gemini...). Valor sempre em reais."""
    __tablename__ = "licencas_assinaturas"
    __table_args__ = (
        CheckConstraint(f"ferramenta IN ({_lista_sql(FERRAMENTAS)})", name="chk_licencas_ferramenta"),
        CheckConstraint(f"tipo IN ({_lista_sql(TIPOS)})", name="chk_licencas_tipo"),
        CheckConstraint(f"ciclo IN ({_lista_sql(CICLOS)})", name="chk_licencas_ciclo"),
        CheckConstraint(f"forma_pagamento IN ({_lista_sql(FORMAS_PAGAMENTO)})", name="chk_licencas_forma_pagamento"),
        CheckConstraint(f"status IN ({_lista_sql(STATUS)})", name="chk_licencas_status"),
        CheckConstraint("vagas >= 1", name="chk_licencas_vagas"),
        CheckConstraint("valor > 0", name="chk_licencas_valor"),
        Index("ix_licencas_assinaturas_status", "status"),
        Index("ix_licencas_assinaturas_ferramenta", "ferramenta"),
        Index("ix_licencas_assinaturas_proxima_renovacao", "proxima_renovacao"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    ferramenta = Column(String(50), nullable=False)
    nome = Column(String(150), nullable=False)
    plano = Column(String(80), nullable=False)
    tipo = Column(String(20), nullable=False)
    conta_titular = Column(String(150), nullable=False)
    vagas = Column(Integer, nullable=False, default=1)
    valor = Column(Numeric(12, 2), nullable=False)
    # quando preenchido, valor = valor_por_vaga * vagas
    valor_por_vaga = Column(Numeric(12, 2), nullable=True)
    ciclo = Column(String(10), nullable=False, default="mensal")
    forma_pagamento = Column(String(30), nullable=False)
    cartao_final = Column(String(4), nullable=True)
    # texto livre quando forma_pagamento = 'outro' (ex: cartão do dono, Pix do fulano)
    forma_pagamento_outra = Column(String(100), nullable=True)
    responsavel_pagamento = Column(String(150), nullable=True)
    # anual: data completa da renovação; mensal: só o dia da cobrança
    proxima_renovacao = Column(Date, nullable=True)
    dia_cobranca = Column(Integer, nullable=True)
    status = Column(String(20), nullable=False, default="ativa")
    observacao = Column(String(1000), nullable=True)
    criado_em = Column(DateTime, nullable=False, default=_agora_utc)
    atualizado_em = Column(DateTime, nullable=False, default=_agora_utc, onupdate=_agora_utc)

    membros = relationship(
        "LicencaMembro",
        back_populates="assinatura",
        cascade="all, delete-orphan",
        order_by="LicencaMembro.id",
    )

    @property
    def membros_ativos(self) -> list["LicencaMembro"]:
        return sorted((membro for membro in self.membros if membro.ativo), key=_ordem_da_conta)

    @property
    def membros_removidos(self) -> list["LicencaMembro"]:
        return [membro for membro in self.membros if not membro.ativo]

    @property
    def proxima_cobranca(self) -> date | None:
        if self.ciclo == "mensal":
            return proxima_data_do_dia(self.dia_cobranca, hoje_no_brasil()) if self.dia_cobranca else None
        return self.proxima_renovacao

    @property
    def custo_mensal(self) -> float:
        valor = float(self.valor)
        return round(valor / 12 if self.ciclo == "anual" else valor, 2)

    @property
    def custo_por_pessoa(self) -> float | None:
        # licença individual não tem lista de membros: a pessoa está no nome
        if self.tipo == "individual":
            return self.custo_mensal
        quantidade = len(self.membros_ativos)
        return round(self.custo_mensal / quantidade, 2) if quantidade else None


class LicencaMembro(Base):
    """Pessoa que usa uma assinatura. Remover marca ativo = false e mantém o histórico."""
    __tablename__ = "licencas_membros"
    __table_args__ = (
        Index("ix_licencas_membros_assinatura_id", "assinatura_id"),
        # a mesma pessoa não pode estar ativa duas vezes na mesma assinatura
        Index(
            "uq_licencas_membros_pessoa_ativa",
            "assinatura_id",
            func.lower(text("pessoa")),
            unique=True,
            sqlite_where=text("ativo = 1"),
            postgresql_where=text("ativo = true"),
        ),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    assinatura_id = Column(Integer, ForeignKey("licencas_assinaturas.id", ondelete="CASCADE"), nullable=False)
    pessoa = Column(String(150), nullable=False)
    conta_usada = Column(String(150), nullable=True)
    desde = Column(Date, nullable=True)
    ativo = Column(Boolean, nullable=False, default=True)
    removido_em = Column(DateTime, nullable=True)

    assinatura = relationship("LicencaAssinatura", back_populates="membros")
