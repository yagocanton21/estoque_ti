"""licencas_dia_cobranca

Revision ID: 20261202_0003
Revises: 20261202_0002
Create Date: 2026-12-02 16:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261202_0003"
down_revision: Union[str, Sequence[str], None] = "20261202_0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("licencas_assinaturas", sa.Column("dia_cobranca", sa.Integer(), nullable=True))
    # mensais passam a guardar só o dia; a data completa fica para as anuais
    op.execute(
        """
        UPDATE licencas_assinaturas
        SET dia_cobranca = CAST(strftime('%d', proxima_renovacao) AS INTEGER),
            proxima_renovacao = NULL
        WHERE ciclo = 'mensal' AND proxima_renovacao IS NOT NULL
        """
    )


def downgrade() -> None:
    with op.batch_alter_table("licencas_assinaturas") as batch_op:
        batch_op.drop_column("dia_cobranca")
