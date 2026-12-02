"""licencas_forma_pagamento_outra

Revision ID: 20261202_0002
Revises: 20261202_0001
Create Date: 2026-12-02 14:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261202_0002"
down_revision: Union[str, Sequence[str], None] = "20261202_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("licencas_assinaturas", sa.Column("forma_pagamento_outra", sa.String(100), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("licencas_assinaturas") as batch_op:
        batch_op.drop_column("forma_pagamento_outra")
