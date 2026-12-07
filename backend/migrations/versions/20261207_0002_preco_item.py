"""preco_item

Revision ID: 20261207_0002
Revises: 20261207_0001
Create Date: 2026-12-07 14:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261207_0002"
down_revision: Union[str, Sequence[str], None] = "20261207_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("itens", sa.Column("preco_unitario", sa.Numeric(12, 2), nullable=True))
    # preço inicial: o da última compra feita de cada item (cotação escolhida ou a mais barata)
    op.execute(
        """
        UPDATE itens SET preco_unitario = (
            SELECT o.preco_unitario
            FROM lista_compras c
            JOIN orcamentos o ON o.lista_compras_id = c.id
            WHERE c.item_id = itens.id AND c.status IN ('comprado', 'entregue') AND o.preco_unitario > 0
            ORDER BY c.data_compra DESC, c.id DESC, o.selecionado DESC, o.preco_unitario * c.quantidade + o.frete
            LIMIT 1
        )
        """
    )


def downgrade() -> None:
    op.drop_column("itens", "preco_unitario")
