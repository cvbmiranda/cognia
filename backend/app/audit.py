from sqlalchemy.orm import Session

from app.models import AuditoriaLog


def registrar_auditoria(
    db: Session,
    usuario_id: str,
    acao: str,
    tabela_afetada: str,
    registro_id: str | None = None,
    detalhes: str | None = None,
):
    novo_log = AuditoriaLog(
        usuario_id=usuario_id,
        acao=acao,
        tabela_afetada=tabela_afetada,
        registro_id=str(registro_id) if registro_id else None,
        detalhes=detalhes,
    )
    db.add(novo_log)
    db.commit()
