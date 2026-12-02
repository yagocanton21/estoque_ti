from datetime import datetime, timezone

from sqlalchemy import (
    Boolean, CheckConstraint, Column, Date, DateTime, ForeignKey, Index, Integer, Numeric, String, func, text,
)
from sqlalchemy.orm import relationship

from database import Base

FERRAMENTAS = ("claude", "chatgpt", "gemini", "copilot", "cursor", "outro")
TIPOS = ("individual", "familia", "equipe")
CICLOS = ("mensal", "anual")
FORMAS_PAGAMENTO = ("cartao_empresa", "cartao_pessoal_reembolso", "boleto", "pix", "outro")
STATUS = ("ativa", "teste", "suspensa", "cancelada")


def _lista_sql(valores: tuple[str, ...]) -> str:
    return ", ".join(f"'{valor}'" for valor in valores)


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
    ciclo = Column(String(10), nullable=False, default="mensal")
    forma_pagamento = Column(String(30), nullable=False)
    cartao_final = Column(String(4), nullable=True)
    # texto livre quando forma_pagamento = 'outro' (ex: cartão do dono, Pix do fulano)
    forma_pagamento_outra = Column(String(100), nullable=True)
    responsavel_pagamento = Column(String(150), nullable=True)
    proxima_renovacao = Column(Date, nullable=True)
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
        return [membro for membro in self.membros if membro.ativo]

    @property
    def membros_removidos(self) -> list["LicencaMembro"]:
        return [membro for membro in self.membros if not membro.ativo]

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
