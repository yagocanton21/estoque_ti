"""licencas_valor_por_vaga

Revision ID: 20261207_0003
Revises: 20261207_0002
Create Date: 2026-12-07 17:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261207_0003"
down_revision: Union[str, Sequence[str], None] = "20261207_0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("licencas_assinaturas", sa.Column("valor_por_vaga", sa.Numeric(12, 2), nullable=True))


def downgrade() -> None:
    # sem batch: recriar a tabela apagaria os membros (ON DELETE CASCADE)
    op.drop_column("licencas_assinaturas", "valor_por_vaga")
