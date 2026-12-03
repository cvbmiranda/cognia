import logging
import os
import smtplib
from email.message import EmailMessage

logger = logging.getLogger(__name__)


def enviar_email_redefinicao_senha(
    destinatario_email: str,
    destinatario_nome: str,
    token: str,
) -> None:
    """Envia e-mail de redefinição via SMTP (TLS) ou registra o link no terminal em dev."""
    frontend_url = os.getenv("FRONTEND_URL", "http://localhost:3000").rstrip("/")
    link_redefinicao = f"{frontend_url}/redefinir-senha?token={token}"

    smtp_host = os.getenv("SMTP_HOST", "").strip()
    if not smtp_host:
        mensagem_dev = (
            f"[DEV - Redefinição de senha] Para: {destinatario_email} | "
            f"Link: {link_redefinicao}"
        )
        logger.warning(mensagem_dev)
        print(mensagem_dev)
        return

    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER", "").strip()
    smtp_password = os.getenv("SMTP_PASSWORD", "")
    smtp_from = (
        os.getenv("SMTP_FROM", "").strip() or smtp_user or "no-reply@cognia.local"
    )

    msg = EmailMessage()
    msg["Subject"] = "CognIA — Redefinição de senha"
    msg["From"] = smtp_from
    msg["To"] = destinatario_email
    msg.set_content(
        f"Olá, {destinatario_nome}.\n\n"
        "Recebemos uma solicitação para redefinir a senha da sua conta no CognIA.\n"
        f"Acesse o link abaixo nos próximos 15 minutos para criar uma nova senha:\n\n"
        f"{link_redefinicao}\n\n"
        "Se você não fez esta solicitação, pode ignorar este e-mail com segurança.\n"
    )

    try:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
            server.starttls()
            if smtp_user:
                server.login(smtp_user, smtp_password)
            server.send_message(msg)
    except Exception:
        logger.exception(
            "Erro ao enviar e-mail de redefinição de senha para %s",
            destinatario_email,
        )
