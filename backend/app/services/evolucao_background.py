import logging
import os
from uuid import UUID

from app import models, security
from app.ai.service import processar_evolucao_clinica
from app.database import SessionLocal

logger = logging.getLogger(__name__)
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")


def processar_evolucao_em_background(
    evolucao_id: UUID,
    anotacoes_brutas: str,
    formato_documento: str,
    objetivos_terapeuticos: str | None = None,
    session_factory=None,  # Permite trocar a fábrica de sessão nos testes
) -> None:
    # Abre uma sessão nova e independente só para esta execução em segundo plano
    factory = session_factory or SessionLocal
    db = factory()
    try:
        # Busca a evolução que acabou de ser salva com status "Processando"
        evolucao = (
            db.query(models.EvolucaoClinica)
            .filter(models.EvolucaoClinica.id == evolucao_id)
            .first()
        )
        if not evolucao:
            return

        # Chama o Ollama fora da requisição HTTP
        rascunho = processar_evolucao_clinica(
            anotacoes_brutas=anotacoes_brutas,
            formato=formato_documento,
            objetivos_terapeuticos=objetivos_terapeuticos,
            modelo=OLLAMA_MODEL,
        )

        # Criptografa o rascunho antes de gravar
        evolucao.rascunho_ia = security.encrypt_text(rascunho)
        evolucao.status_documento = "Rascunho"
        evolucao.modelo_ia = OLLAMA_MODEL
        db.commit()
    except Exception:
        # Registra a exceção completa com traceback nos logs do servidor para depuração
        logger.exception("Falha ao processar evolução %s com o Ollama", evolucao_id)
        # Se o Ollama der timeout ou erro, garante rollback e marca como "Erro IA"
        db.rollback()
        evolucao = (
            db.query(models.EvolucaoClinica)
            .filter(models.EvolucaoClinica.id == evolucao_id)
            .first()
        )
        if evolucao:
            evolucao.status_documento = "Erro IA"
            db.commit()
    finally:
        # Fecha a sessão independente para não vazar conexões no pool do Postgres
        db.close()
