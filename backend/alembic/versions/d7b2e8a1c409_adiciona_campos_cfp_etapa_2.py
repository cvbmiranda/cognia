"""adiciona_campos_cfp_etapa_2

Revision ID: d7b2e8a1c409
Revises: a4f9c2e1b803
Create Date: 2026-12-03 23:05:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d7b2e8a1c409"
down_revision: str | Sequence[str] | None = "a4f9c2e1b803"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    # Perfil profissional (usuarios)
    op.add_column("usuarios", sa.Column("crp", sa.String(length=40), nullable=True))
    op.add_column(
        "usuarios", sa.Column("area_atuacao", sa.String(length=120), nullable=True)
    )

    # Dados mínimos opcionais do paciente (pacientes)
    op.add_column("pacientes", sa.Column("data_nascimento", sa.Date(), nullable=True))
    op.add_column(
        "pacientes", sa.Column("documento_identificacao", sa.Text(), nullable=True)
    )
    op.add_column(
        "pacientes",
        sa.Column("responsavel_legal", sa.String(length=255), nullable=True),
    )
    op.add_column(
        "pacientes", sa.Column("registro_encerramento", sa.Text(), nullable=True)
    )

    # Campos estruturados opcionais da evolução (evolucoes_clinicas)
    op.add_column(
        "evolucoes_clinicas", sa.Column("objetivos_sessao", sa.Text(), nullable=True)
    )
    op.add_column(
        "evolucoes_clinicas",
        sa.Column("recursos_utilizados", sa.Text(), nullable=True),
    )
    op.add_column(
        "evolucoes_clinicas", sa.Column("rotina_sessao", sa.JSON(), nullable=True)
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column("evolucoes_clinicas", "rotina_sessao")
    op.drop_column("evolucoes_clinicas", "recursos_utilizados")
    op.drop_column("evolucoes_clinicas", "objetivos_sessao")

    op.drop_column("pacientes", "registro_encerramento")
    op.drop_column("pacientes", "responsavel_legal")
    op.drop_column("pacientes", "documento_identificacao")
    op.drop_column("pacientes", "data_nascimento")

    op.drop_column("usuarios", "area_atuacao")
    op.drop_column("usuarios", "crp")
