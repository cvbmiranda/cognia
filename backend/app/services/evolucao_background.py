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
    objetivos_sessao: str | None = None,
    recursos_utilizados: str | None = None,
    rotina_sessao: dict[str, str] | None = None,
) -> None:
    # Abre uma sessão nova e independente só para esta execução em segundo plano
    factory = session_factory or SessionLocal
    db = factory()
    try:
        # Só processa se o registro existir e ainda estiver em "Processando"
        evolucao = (
            db.query(models.EvolucaoClinica)
            .filter(
                models.EvolucaoClinica.id == evolucao_id,
                models.EvolucaoClinica.status_documento
                == models.StatusDocumento.PROCESSANDO.value,
            )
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
            objetivos_sessao=objetivos_sessao,
            recursos_utilizados=recursos_utilizados,
            rotina_sessao=rotina_sessao,
        )

        # Atualização condicional no banco: nunca sobrescreve se o status saiu de "Processando" (ex: Finalizado)
        atualizados = (
            db.query(models.EvolucaoClinica)
            .filter(
                models.EvolucaoClinica.id == evolucao_id,
                models.EvolucaoClinica.status_documento
                == models.StatusDocumento.PROCESSANDO.value,
            )
            .update(
                {
                    models.EvolucaoClinica.rascunho_ia: security.encrypt_text(rascunho),
                    models.EvolucaoClinica.status_documento: models.StatusDocumento.RASCUNHO.value,
                    models.EvolucaoClinica.modelo_ia: OLLAMA_MODEL,
                },
                synchronize_session=False,
            )
        )
        db.commit()
        if not atualizados:
            logger.info(
                "Evolução %s não foi atualizada para 'Rascunho' pois já não estava em 'Processando'.",
                evolucao_id,
            )
    except Exception:
        # Registra a exceção completa com traceback nos logs do servidor para depuração
        logger.exception("Erro ao processar evolução %s com Ollama", evolucao_id)
        # Garante rollback e marca como "Erro IA" apenas se ainda estiver em "Processando"
        db.rollback()
        db.query(models.EvolucaoClinica).filter(
            models.EvolucaoClinica.id == evolucao_id,
            models.EvolucaoClinica.status_documento
            == models.StatusDocumento.PROCESSANDO.value,
        ).update(
            {
                models.EvolucaoClinica.status_documento: models.StatusDocumento.ERRO_IA.value,
            },
            synchronize_session=False,
        )
        db.commit()
    finally:
        # Fecha a sessão independente para não vazar conexões no pool do Postgres
        db.close()
