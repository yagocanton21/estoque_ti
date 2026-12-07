from sqlalchemy import Column, Integer, String, CheckConstraint, Numeric
from database import Base

class Item(Base):
    __tablename__ = "itens"
    __table_args__ = (
        CheckConstraint("quantidade >= 0", name="chk_item_quantidade_nao_negativa"),
    )

    id         = Column(Integer, primary_key=True, index=True, autoincrement=True)
    nome       = Column(String, nullable=False)
    marca      = Column(String, nullable=True)
    modelo     = Column(String, nullable=True)
    quantidade = Column(Integer, nullable=False)
    quantidade_minima = Column(Integer, nullable=True, default=0)
    foto_url = Column(String, nullable=True)
    preco_unitario = Column(Numeric(12, 2), nullable=True)
