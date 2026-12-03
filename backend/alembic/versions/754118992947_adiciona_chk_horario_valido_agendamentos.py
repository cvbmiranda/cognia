"""adiciona_chk_horario_valido_agendamentos

Revision ID: 754118992947
Revises: 6ed6bd46f10d
Create Date: 2026-12-03 19:01:57.631225

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '754118992947'
down_revision: Union[str, Sequence[str], None] = '6ed6bd46f10d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.execute(
        "ALTER TABLE agendamentos DROP CONSTRAINT IF EXISTS chk_horario_valido;"
    )
    op.create_check_constraint(
        "chk_horario_valido",
        "agendamentos",
        "data_hora_fim > data_hora_inicio",
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(
        "chk_horario_valido",
        "agendamentos",
        type_="check",
    )

