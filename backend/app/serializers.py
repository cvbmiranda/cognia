from app import models, security


def serializar_paciente(db_paciente: models.Paciente) -> dict:
    # Centraliza a descriptografia dos campos clínicos e sensíveis do paciente
    return {
        "id": db_paciente.id,
        "usuario_id": db_paciente.usuario_id,
        "nome_completo": db_paciente.nome_completo,
        "telefone": db_paciente.telefone,
        "data_nascimento": db_paciente.data_nascimento,
        "documento_identificacao": security.decrypt_text(
            db_paciente.documento_identificacao
        ),
        "responsavel_legal": db_paciente.responsavel_legal,
        "queixa_principal": security.decrypt_text(db_paciente.queixa_principal),
        "objetivos_terapeuticos": security.decrypt_text(
            db_paciente.objetivos_terapeuticos
        ),
        "registro_encerramento": security.decrypt_text(
            db_paciente.registro_encerramento
        ),
        "ativo": db_paciente.ativo,
        "created_at": db_paciente.created_at,
        "updated_at": db_paciente.updated_at,
    }


def serializar_evolucao(db_evolucao: models.EvolucaoClinica) -> dict:
    # Centraliza a descriptografia dos textos da evolução clínica
    return {
        "id": db_evolucao.id,
        "paciente_id": db_evolucao.paciente_id,
        "agendamento_id": db_evolucao.agendamento_id,
        "evolucao_retificada_id": db_evolucao.evolucao_retificada_id,
        "anotacoes_brutas": security.decrypt_text(db_evolucao.anotacoes_brutas),
        "objetivos_sessao": security.decrypt_text(db_evolucao.objetivos_sessao),
        "recursos_utilizados": security.decrypt_text(db_evolucao.recursos_utilizados),
        "rotina_sessao": db_evolucao.rotina_sessao,
        "rascunho_ia": security.decrypt_text(db_evolucao.rascunho_ia),
        "texto_final": security.decrypt_text(db_evolucao.texto_final),
        "formato_documento": db_evolucao.formato_documento,
        "status_documento": db_evolucao.status_documento,
        "modelo_ia": db_evolucao.modelo_ia,
        "taxa_edicao_ia": db_evolucao.taxa_edicao_ia,
        "created_at": db_evolucao.created_at,
        "finalizado_em": db_evolucao.finalizado_em,
    }


def serializar_agendamento(db_agendamento: models.Agendamento) -> dict:
    # Centraliza a descriptografia das observações do agendamento
    return {
        "id": db_agendamento.id,
        "paciente_id": db_agendamento.paciente_id,
        "usuario_id": db_agendamento.usuario_id,
        "data_hora_inicio": db_agendamento.data_hora_inicio,
        "data_hora_fim": db_agendamento.data_hora_fim,
        "status": db_agendamento.status,
        "observacoes": security.decrypt_text(db_agendamento.observacoes),
    }
