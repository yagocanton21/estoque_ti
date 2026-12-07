"""licencas_internet

Revision ID: 20261207_0004
Revises: 20261207_0002
Create Date: 2026-12-07 18:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261207_0004"
down_revision: Union[str, Sequence[str], None] = "20261207_0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


ANTES = "'claude', 'chatgpt', 'gemini', 'copilot', 'cursor', 'office365', 'outro'"
DEPOIS = "'claude', 'chatgpt', 'gemini', 'copilot', 'cursor', 'office365', 'internet', 'outro'"


def _tabela(ferramentas: str) -> sa.Table:
    # definição completa: a reflexão do SQLite não garante as CHECK constraints
    return sa.Table(
        "licencas_assinaturas",
        sa.MetaData(),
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
        sa.Column("forma_pagamento_outra", sa.String(100), nullable=True),
        sa.Column("dia_cobranca", sa.Integer(), nullable=True),
        sa.CheckConstraint(f"ferramenta IN ({ferramentas})", name="chk_licencas_ferramenta"),
        sa.CheckConstraint("tipo IN ('individual', 'familia', 'equipe')", name="chk_licencas_tipo"),
        sa.CheckConstraint("ciclo IN ('mensal', 'anual')", name="chk_licencas_ciclo"),
        sa.CheckConstraint(
            "forma_pagamento IN ('cartao_empresa', 'cartao_pessoal_reembolso', 'boleto', 'pix', 'outro')",
            name="chk_licencas_forma_pagamento",
        ),
        sa.CheckConstraint("status IN ('ativa', 'teste', 'suspensa', 'cancelada')", name="chk_licencas_status"),
        sa.CheckConstraint("vagas >= 1", name="chk_licencas_vagas"),
        sa.CheckConstraint("valor > 0", name="chk_licencas_valor"),
        sa.Index("ix_licencas_assinaturas_status", "status"),
        sa.Index("ix_licencas_assinaturas_ferramenta", "ferramenta"),
        sa.Index("ix_licencas_assinaturas_proxima_renovacao", "proxima_renovacao"),
    )


def _trocar_ferramentas(ferramentas: str) -> None:
    # o SQLite recria a tabela, e apagar a antiga leva os membros junto (ON DELETE CASCADE)
    op.execute("CREATE TEMPORARY TABLE _membros_copia AS SELECT * FROM licencas_membros")
    with op.batch_alter_table("licencas_assinaturas", copy_from=_tabela(ferramentas), recreate="always"):
        pass
    op.execute("INSERT OR IGNORE INTO licencas_membros SELECT * FROM _membros_copia")
    op.execute("DROP TABLE _membros_copia")


def upgrade() -> None:
    _trocar_ferramentas(DEPOIS)


def downgrade() -> None:
    op.execute("UPDATE licencas_assinaturas SET ferramenta = 'outro' WHERE ferramenta = 'internet'")
    _trocar_ferramentas(ANTES)
