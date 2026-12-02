"""atualiza_chk_status_documento

Revision ID: 6ed6bd46f10d
Revises: f8b68959e8db
Create Date: 2026-12-02 12:23:20.250158

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '6ed6bd46f10d'
down_revision: Union[str, Sequence[str], None] = 'f8b68959e8db'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # Remove a constraint antiga (que só aceitava Rascunho e Finalizado)
    op.drop_constraint(
        "chk_status_documento",
        "evolucoes_clinicas",
        type_="check",
    )
    # Recria a constraint com todos os status definidos em StatusDocumento
    op.create_check_constraint(
        "chk_status_documento",
        "evolucoes_clinicas",
        "status_documento IN ('Processando', 'Rascunho', 'Finalizado', 'Erro IA')",
    )


def downgrade() -> None:
    """Downgrade schema."""
    # Volta para a regra anterior caso precise reverter a migração
    op.drop_constraint(
        "chk_status_documento",
        "evolucoes_clinicas",
        type_="check",
    )
    op.create_check_constraint(
        "chk_status_documento",
        "evolucoes_clinicas",
        "status_documento IN ('Rascunho', 'Finalizado')",
    )

