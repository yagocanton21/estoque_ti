from sqlalchemy import Boolean, Column, DateTime, String
from database import Base


class StatusRede(Base):
    """Último resultado do ping de cada endereço. Datas em UTC sem fuso (limite do SQLite)."""
    __tablename__ = "status_rede"

    ip = Column(String, primary_key=True)
    online = Column(Boolean, nullable=False)
    verificado_em = Column(DateTime, nullable=False)
    ultima_resposta_em = Column(DateTime, nullable=True)
