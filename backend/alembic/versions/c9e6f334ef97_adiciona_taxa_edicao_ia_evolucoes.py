"""adiciona_taxa_edicao_ia_evolucoes

Revision ID: c9e6f334ef97
Revises: 754118992947
Create Date: 2026-12-03 20:00:58.645593

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c9e6f334ef97'
down_revision: Union[str, Sequence[str], None] = '754118992947'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column(
        "evolucoes_clinicas",
        sa.Column("taxa_edicao_ia", sa.Float(), nullable=True),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column("evolucoes_clinicas", "taxa_edicao_ia")

