"""atualiza_chk_formato_documento

Revision ID: a4f9c2e1b803
Revises: c9e6f334ef97
Create Date: 2026-12-03 22:32:00.000000

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "a4f9c2e1b803"
down_revision: str | Sequence[str] | None = "c9e6f334ef97"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.drop_constraint(
        "chk_formato_documento",
        "evolucoes_clinicas",
        type_="check",
    )
    op.create_check_constraint(
        "chk_formato_documento",
        "evolucoes_clinicas",
        "formato_documento IN ('SOAP', 'DAP', 'LIVRE', 'FICHA_CLINICA', 'INFANTIL_ABA')",
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(
        "chk_formato_documento",
        "evolucoes_clinicas",
        type_="check",
    )
    op.create_check_constraint(
        "chk_formato_documento",
        "evolucoes_clinicas",
        "formato_documento IN ('SOAP', 'DAP', 'LIVRE')",
    )
