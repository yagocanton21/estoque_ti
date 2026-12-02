"""licencas_ia

Revision ID: 20261202_0001
Revises: 20261130_0001
Create Date: 2026-12-02 10:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261202_0001"
down_revision: Union[str, Sequence[str], None] = "20261130_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "licencas_assinaturas",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("ferramenta", sa.String(50), nullable=False),
        sa.Column("nome", sa.String(150), nullable=False),
        sa.Column("plano", sa.String(80), nullable=False),
        sa.Column("tipo", sa.String(20), nullable=False),
        sa.Column("conta_titular", sa.String(150), nullable=False),
        sa.Column("vagas", sa.Integer(), nullable=False),
        sa.Column("valor", sa.Numeric(12, 2), nullable=False),
        sa.Column("ciclo", sa.String(10), nullable=False),
        sa.Column("forma_pagamento", sa.String(30), nullable=False),
        sa.Column("cartao_final", sa.String(4), nullable=True),
        sa.Column("responsavel_pagamento", sa.String(150), nullable=True),
        sa.Column("proxima_renovacao", sa.Date(), nullable=True),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("observacao", sa.String(1000), nullable=True),
        sa.Column("criado_em", sa.DateTime(), nullable=False),
        sa.Column("atualizado_em", sa.DateTime(), nullable=False),
        sa.CheckConstraint(
            "ferramenta IN ('claude', 'chatgpt', 'gemini', 'copilot', 'cursor', 'outro')",
            name="chk_licencas_ferramenta",
        ),
        sa.CheckConstraint("tipo IN ('individual', 'familia', 'equipe')", name="chk_licencas_tipo"),
        sa.CheckConstraint("ciclo IN ('mensal', 'anual')", name="chk_licencas_ciclo"),
        sa.CheckConstraint(
            "forma_pagamento IN ('cartao_empresa', 'cartao_pessoal_reembolso', 'boleto', 'pix', 'outro')",
            name="chk_licencas_forma_pagamento",
        ),
        sa.CheckConstraint(
            "status IN ('ativa', 'teste', 'suspensa', 'cancelada')",
            name="chk_licencas_status",
        ),
        sa.CheckConstraint("vagas >= 1", name="chk_licencas_vagas"),
        sa.CheckConstraint("valor > 0", name="chk_licencas_valor"),
    )
    op.create_index("ix_licencas_assinaturas_status", "licencas_assinaturas", ["status"])
    op.create_index("ix_licencas_assinaturas_ferramenta", "licencas_assinaturas", ["ferramenta"])
    op.create_index("ix_licencas_assinaturas_proxima_renovacao", "licencas_assinaturas", ["proxima_renovacao"])

    op.create_table(
        "licencas_membros",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "assinatura_id",
            sa.Integer(),
            sa.ForeignKey("licencas_assinaturas.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("pessoa", sa.String(150), nullable=False),
        sa.Column("conta_usada", sa.String(150), nullable=True),
        sa.Column("desde", sa.Date(), nullable=True),
        sa.Column("ativo", sa.Boolean(), nullable=False),
        sa.Column("removido_em", sa.DateTime(), nullable=True),
    )
    op.create_index("ix_licencas_membros_assinatura_id", "licencas_membros", ["assinatura_id"])
    op.create_index(
        "uq_licencas_membros_pessoa_ativa",
        "licencas_membros",
        ["assinatura_id", sa.text("lower(pessoa)")],
        unique=True,
        sqlite_where=sa.text("ativo = 1"),
        postgresql_where=sa.text("ativo = true"),
    )


def downgrade() -> None:
    op.drop_index("uq_licencas_membros_pessoa_ativa", table_name="licencas_membros")
    op.drop_index("ix_licencas_membros_assinatura_id", table_name="licencas_membros")
    op.drop_table("licencas_membros")
    op.drop_index("ix_licencas_assinaturas_proxima_renovacao", table_name="licencas_assinaturas")
    op.drop_index("ix_licencas_assinaturas_ferramenta", table_name="licencas_assinaturas")
    op.drop_index("ix_licencas_assinaturas_status", table_name="licencas_assinaturas")
    op.drop_table("licencas_assinaturas")
