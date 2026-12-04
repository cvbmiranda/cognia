import os
from datetime import UTC, datetime
from uuid import UUID
from zoneinfo import ZoneInfo

from fpdf import FPDF

_SUBSTITUICOES_TIPOGRAFICAS = str.maketrans(
    {
        "\u2014": "-",  # travessão —
        "\u2013": "-",  # meia-risca –
        "\u201c": '"',  # aspas curvas esquerda “
        "\u201d": '"',  # aspas curvas direita ”
        "\u2018": "'",  # aspa simples esquerda ‘
        "\u2019": "'",  # aspa simples direita ’
        "\u2026": "...",  # reticências …
        "\u00a0": " ",  # espaço não separável
        "\u2022": "-",  # marcador •
    }
)


_ROTULOS_FORMATO: dict[str, str] = {
    "SOAP": "SOAP",
    "DAP": "DAP",
    "LIVRE": "Livre",
    "FICHA_CLINICA": "Ficha Clínica",
    "INFANTIL_ABA": "Infantil / ABA",
}


def _formatar_rotulo_formato(formato: str) -> str:
    return _ROTULOS_FORMATO.get(formato.upper(), formato)


def _sanitizar_latin1(texto: str) -> str:
    """Normaliza pontuação tipográfica e aplica fallback seguro para Latin-1 no fpdf2."""
    normalizado = texto.translate(_SUBSTITUICOES_TIPOGRAFICAS)
    return normalizado.encode("latin-1", "replace").decode("latin-1")


def _formatar_data_hora(dt: datetime | None) -> str:
    if dt is None:
        return "-"
    fuso = ZoneInfo(os.getenv("APP_TIMEZONE", "America/Sao_Paulo"))
    dt_utc = dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt
    return dt_utc.astimezone(fuso).strftime("%d/%m/%Y %H:%M")


class _EvolucaoPDF(FPDF):
    def __init__(self, doc_ref: str) -> None:
        super().__init__(orientation="P", unit="mm", format="A4")
        self.doc_ref = doc_ref
        self.alias_nb_pages()
        self.set_auto_page_break(auto=True, margin=22)
        self.set_margins(left=18, top=18, right=18)

    def header(self) -> None:
        self.set_font("Helvetica", "B", 11)
        self.set_text_color(30, 30, 30)
        self.cell(
            0,
            6,
            _sanitizar_latin1("CognIA - Registro de Evolução Clínica"),
            new_x="LMARGIN",
            new_y="NEXT",
        )
        self.set_font("Helvetica", "", 8)
        self.set_text_color(110, 110, 110)
        self.cell(
            0,
            5,
            _sanitizar_latin1(f"Documento #{self.doc_ref}"),
            new_x="LMARGIN",
            new_y="NEXT",
        )
        self.ln(2)
        self.set_draw_color(210, 210, 210)
        self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
        self.ln(5)

    def footer(self) -> None:
        self.set_y(-16)
        self.set_draw_color(220, 220, 220)
        self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
        self.ln(2)
        self.set_font("Helvetica", "", 8)
        self.set_text_color(120, 120, 120)
        self.cell(
            0,
            5,
            _sanitizar_latin1(
                f"Gerado a partir de registro clínico imutável (CognIA)   |   Página {self.page_no()}/{{nb}}"
            ),
            align="C",
        )


def gerar_pdf_evolucao(
    *,
    evolucao_id: UUID | str,
    profissional_nome: str,
    paciente_nome: str,
    formato_documento: str,
    criado_em: datetime | None,
    finalizado_em: datetime | None,
    texto_final: str,
    retificacoes: list[dict] | None = None,
) -> bytes:
    """Gera PDF A4 sóbrio de uma evolução clínica finalizada e suas retificações."""
    doc_ref = str(evolucao_id)[:8]
    pdf = _EvolucaoPDF(doc_ref=doc_ref)
    pdf.add_page()

    # Bloco de metadados
    pdf.set_fill_color(247, 248, 250)
    pdf.set_draw_color(225, 228, 232)
    meta_linhas = [
        ("Profissional", profissional_nome),
        ("Paciente", paciente_nome),
        ("Formato", _formatar_rotulo_formato(formato_documento)),
        ("Data de criação", _formatar_data_hora(criado_em)),
        ("Data de finalização", _formatar_data_hora(finalizado_em)),
    ]

    pdf.set_font("Helvetica", "", 9.5)
    for rotulo, valor in meta_linhas:
        pdf.set_font("Helvetica", "B", 9.5)
        pdf.set_text_color(60, 60, 60)
        pdf.cell(42, 6, _sanitizar_latin1(f"{rotulo}:"), fill=True)
        pdf.set_font("Helvetica", "", 9.5)
        pdf.set_text_color(25, 25, 25)
        pdf.cell(
            0,
            6,
            _sanitizar_latin1(valor),
            fill=True,
            new_x="LMARGIN",
            new_y="NEXT",
        )

    pdf.ln(6)

    # Corpo principal
    pdf.set_font("Helvetica", "B", 11)
    pdf.set_text_color(20, 20, 20)
    pdf.cell(
        0,
        7,
        _sanitizar_latin1("Evolução Clínica Finalizada"),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.ln(1)

    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(35, 35, 35)
    pdf.multi_cell(
        0,
        5.8,
        _sanitizar_latin1(texto_final.strip()),
        new_x="LMARGIN",
        new_y="NEXT",
    )

    # Seção de retificações vinculadas (se houver)
    if retificacoes:
        pdf.ln(7)
        pdf.set_draw_color(210, 210, 210)
        pdf.line(pdf.l_margin, pdf.get_y(), pdf.w - pdf.r_margin, pdf.get_y())
        pdf.ln(5)

        pdf.set_font("Helvetica", "B", 11)
        pdf.set_text_color(20, 20, 20)
        pdf.cell(
            0,
            7,
            _sanitizar_latin1("Retificações Vinculadas"),
            new_x="LMARGIN",
            new_y="NEXT",
        )
        pdf.ln(2)

        for indice, retif in enumerate(retificacoes, start=1):
            emitido_em = _formatar_data_hora(retif.get("emitido_em"))
            motivo = (retif.get("motivo") or "").strip()
            texto_retif = (retif.get("texto_final") or "").strip()

            pdf.set_font("Helvetica", "B", 9.5)
            pdf.set_text_color(45, 45, 45)
            pdf.cell(
                0,
                6,
                _sanitizar_latin1(f"Retificação #{indice} - Emitida em {emitido_em}"),
                new_x="LMARGIN",
                new_y="NEXT",
            )

            if motivo:
                pdf.set_font("Helvetica", "I", 9)
                pdf.set_text_color(90, 90, 90)
                pdf.multi_cell(
                    0,
                    5,
                    _sanitizar_latin1(f"Motivo: {motivo}"),
                    new_x="LMARGIN",
                    new_y="NEXT",
                )

            pdf.set_font("Helvetica", "", 9.5)
            pdf.set_text_color(35, 35, 35)
            pdf.multi_cell(
                0,
                5.5,
                _sanitizar_latin1(texto_retif),
                new_x="LMARGIN",
                new_y="NEXT",
            )
            pdf.ln(4)

    return bytes(pdf.output())
