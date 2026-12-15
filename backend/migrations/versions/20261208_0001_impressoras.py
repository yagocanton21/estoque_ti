"""impressoras

Revision ID: 20261208_0001
Revises: 20261207_0005
Create Date: 2026-12-08 12:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261208_0001"
down_revision: Union[str, Sequence[str], None] = "20261207_0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "impressoras",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("nome", sa.String(100), nullable=False, unique=True),
        sa.Column("setor", sa.String(60), nullable=False),
        sa.Column("contrato", sa.String(40), nullable=True),
        sa.Column("vencimento", sa.Date(), nullable=True),
        sa.Column("colorida", sa.Boolean(), nullable=False),
        sa.Column("impostos_percentual", sa.Numeric(5, 2), nullable=False),
        sa.Column("ativa", sa.Boolean(), nullable=False),
        sa.Column("franquia_compartilhada", sa.Boolean(), nullable=False),
        sa.Column("observacao", sa.String(1000), nullable=True),
    )
    op.create_table(
        "impressoras_precos",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("impressora_id", sa.Integer(), sa.ForeignKey("impressoras.id", ondelete="CASCADE"), nullable=False),
        sa.Column("inicio", sa.String(7), nullable=False),
        sa.Column("mensalidade", sa.Numeric(12, 2), nullable=False),
        sa.Column("franquia_pb", sa.Integer(), nullable=False),
        sa.Column("preco_pb", sa.Numeric(12, 5), nullable=False),
        sa.Column("franquia_color", sa.Integer(), nullable=False),
        sa.Column("preco_color", sa.Numeric(12, 5), nullable=False),
        sa.UniqueConstraint("impressora_id", "inicio", name="uq_impressoras_precos_inicio"),
    )
    op.create_table(
        "impressoras_leituras",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("impressora_id", sa.Integer(), sa.ForeignKey("impressoras.id", ondelete="CASCADE"), nullable=False),
        sa.Column("mes", sa.String(7), nullable=False),
        sa.Column("contador_pb", sa.Integer(), nullable=True),
        sa.Column("contador_color", sa.Integer(), nullable=True),
        sa.Column("desconto_pb", sa.Integer(), nullable=False),
        sa.Column("desconto_color", sa.Integer(), nullable=False),
        sa.Column("extras", sa.Numeric(12, 2), nullable=False),
        sa.Column("mensalidade_ajustada", sa.Numeric(12, 2), nullable=True),
        sa.Column("cobrar", sa.Boolean(), nullable=False),
        sa.Column("valor_fatura", sa.Numeric(12, 2), nullable=True),
        sa.Column("observacao", sa.String(300), nullable=True),
        sa.UniqueConstraint("impressora_id", "mes", name="uq_impressoras_leituras_mes"),
        sa.CheckConstraint("desconto_pb >= 0 AND desconto_color >= 0", name="chk_impressoras_leituras_desconto"),
    )


def downgrade() -> None:
    op.drop_table("impressoras_leituras")
    op.drop_table("impressoras_precos")
    op.drop_table("impressoras")
