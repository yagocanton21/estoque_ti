"""status_rede

Revision ID: 20261130_0001
Revises: 20261117_0001
Create Date: 2026-11-30 15:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261130_0001"
down_revision: Union[str, Sequence[str], None] = "20261117_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "status_rede",
        sa.Column("ip", sa.String(), primary_key=True),
        sa.Column("online", sa.Boolean(), nullable=False),
        sa.Column("verificado_em", sa.DateTime(), nullable=False),
        sa.Column("ultima_resposta_em", sa.DateTime(), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("status_rede")
