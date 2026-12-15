from sqlalchemy import (
    Boolean, CheckConstraint, Column, Date, ForeignKey, Integer, Numeric, String, UniqueConstraint,
)
from sqlalchemy.orm import relationship

from database import Base


class Impressora(Base):
    """Impressora controlada por contador. Desativar mantém o histórico."""
    __tablename__ = "impressoras"

    id = Column(Integer, primary_key=True, autoincrement=True)
    nome = Column(String(100), nullable=False, unique=True)
    setor = Column(String(60), nullable=False)
    contrato = Column(String(40), nullable=True)
    vencimento = Column(Date, nullable=True)
    colorida = Column(Boolean, nullable=False, default=False)
    # percentual retido na fonte, descontado do total
    impostos_percentual = Column(Numeric(5, 2), nullable=False, default=0)
    ativa = Column(Boolean, nullable=False, default=True)
    # soma páginas e franquia com as outras impressoras do mesmo contrato (uma fatura só)
    franquia_compartilhada = Column(Boolean, nullable=False, default=False)
    observacao = Column(String(1000), nullable=True)

    precos = relationship(
        "ImpressoraPreco", cascade="all, delete-orphan", order_by="ImpressoraPreco.inicio",
    )
    leituras = relationship(
        "ImpressoraLeitura", cascade="all, delete-orphan", order_by="ImpressoraLeitura.mes",
    )


class ImpressoraPreco(Base):
    """Preços válidos a partir de um mês (AAAA-MM). Reajuste cria uma linha nova."""
    __tablename__ = "impressoras_precos"
    __table_args__ = (UniqueConstraint("impressora_id", "inicio", name="uq_impressoras_precos_inicio"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    impressora_id = Column(Integer, ForeignKey("impressoras.id", ondelete="CASCADE"), nullable=False)
    inicio = Column(String(7), nullable=False)
    mensalidade = Column(Numeric(12, 2), nullable=False, default=0)
    franquia_pb = Column(Integer, nullable=False, default=0)
    preco_pb = Column(Numeric(12, 5), nullable=False, default=0)
    franquia_color = Column(Integer, nullable=False, default=0)
    preco_color = Column(Numeric(12, 5), nullable=False, default=0)


class ImpressoraLeitura(Base):
    """Contador de um mês. Com cobrar = false é só o ponto de partida da contagem."""
    __tablename__ = "impressoras_leituras"
    __table_args__ = (
        UniqueConstraint("impressora_id", "mes", name="uq_impressoras_leituras_mes"),
        CheckConstraint("desconto_pb >= 0 AND desconto_color >= 0", name="chk_impressoras_leituras_desconto"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    impressora_id = Column(Integer, ForeignKey("impressoras.id", ondelete="CASCADE"), nullable=False)
    mes = Column(String(7), nullable=False)
    contador_pb = Column(Integer, nullable=True)
    contador_color = Column(Integer, nullable=True)
    desconto_pb = Column(Integer, nullable=False, default=0)
    desconto_color = Column(Integer, nullable=False, default=0)
    extras = Column(Numeric(12, 2), nullable=False, default=0)
    # só quando o mês foge da mensalidade do contrato (ex: cobrança proporcional)
    mensalidade_ajustada = Column(Numeric(12, 2), nullable=True)
    cobrar = Column(Boolean, nullable=False, default=True)
    # quanto veio na fatura, para conferir com o calculado
    valor_fatura = Column(Numeric(12, 2), nullable=True)
    observacao = Column(String(300), nullable=True)
