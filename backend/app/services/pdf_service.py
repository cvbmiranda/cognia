import os
from datetime import UTC, date, datetime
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


def _formatar_data(d: date | None) -> str:
    if d is None:
        return "-"
    return d.strftime("%d/%m/%Y")


def _formatar_linha_crp(crp: str | None) -> str:
    if crp and crp.strip():
        valor = crp.strip()
        return valor if valor.upper().startswith("CRP") else f"CRP: {valor}"
    return "Registro profissional (CRP): ________________________"


class _EvolucaoPDF(FPDF):
    def __init__(self, doc_ref: str, total_paginas: int | None = None) -> None:
        super().__init__(orientation="P", unit="mm", format="A4")
        self.doc_ref = doc_ref
        self.total_paginas = total_paginas
        self.alias_nb_pages()
        self.set_auto_page_break(auto=True, margin=25)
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
        self.set_y(-20)
        self.set_draw_color(220, 220, 220)
        self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
        self.ln(2)

        self.set_font("Helvetica", "", 8)
        self.set_text_color(100, 100, 100)

        exibir_rubrica = (
            self.total_paginas is not None
            and self.total_paginas > 1
            and self.page_no() < self.total_paginas
        )
        largura_util = self.w - self.l_margin - self.r_margin
        texto_rubrica = "Rubrica: ____________" if exibir_rubrica else ""
        texto_pagina = f"Página {self.page_no()}/{{nb}}"

        self.cell(
            largura_util / 2,
            4.5,
            _sanitizar_latin1(texto_rubrica),
            align="L",
        )
        self.cell(
            largura_util / 2,
            4.5,
            _sanitizar_latin1(texto_pagina),
            align="R",
            new_x="LMARGIN",
            new_y="NEXT",
        )

        self.set_font("Helvetica", "", 7.5)
        self.set_text_color(125, 125, 125)
        self.cell(
            0,
            4.5,
            _sanitizar_latin1(
                "Documento sigiloso — registro clínico imutável (CognIA) · LGPD e Código de Ética Profissional do Psicólogo."
            ),
            align="C",
        )


def _construir_pdf(
    *,
    doc_ref: str,
    profissional_nome: str,
    paciente_nome: str,
    formato_documento: str,
    criado_em: datetime | None,
    finalizado_em: datetime | None,
    texto_final: str,
    retificacoes: list[dict] | None,
    profissional_crp: str | None,
    profissional_area_atuacao: str | None,
    paciente_data_nascimento: date | None,
    paciente_documento: str | None,
    paciente_responsavel_legal: str | None,
    emitido_em_str: str,
    total_paginas: int | None,
) -> _EvolucaoPDF:
    pdf = _EvolucaoPDF(doc_ref=doc_ref, total_paginas=total_paginas)
    pdf.add_page()

    # Bloco de identificação (paciente, profissional e metadados do documento)
    pdf.set_fill_color(247, 248, 250)
    pdf.set_draw_color(225, 228, 232)

    meta_linhas: list[tuple[str, str]] = [("Paciente", paciente_nome)]
    if paciente_data_nascimento is not None:
        meta_linhas.append(
            ("Data de nascimento", _formatar_data(paciente_data_nascimento))
        )
    if paciente_documento and paciente_documento.strip():
        meta_linhas.append(("Documento (CPF/RG)", paciente_documento.strip()))
    if paciente_responsavel_legal and paciente_responsavel_legal.strip():
        meta_linhas.append(("Responsável legal", paciente_responsavel_legal.strip()))

    meta_linhas.append(("Profissional", profissional_nome))
    if profissional_area_atuacao and profissional_area_atuacao.strip():
        meta_linhas.append(("Área de atuação", profissional_area_atuacao.strip()))
    if profissional_crp and profissional_crp.strip():
        meta_linhas.append(("Registro (CRP)", profissional_crp.strip()))

    meta_linhas.extend(
        [
            ("Formato", _formatar_rotulo_formato(formato_documento)),
            ("Data de criação", _formatar_data_hora(criado_em)),
            ("Data de finalização", _formatar_data_hora(finalizado_em)),
        ]
    )

    for rotulo, valor in meta_linhas:
        pdf.set_font("Helvetica", "B", 9)
        pdf.set_text_color(60, 60, 60)
        pdf.cell(44, 5.8, _sanitizar_latin1(f"{rotulo}:"), fill=True)
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(25, 25, 25)
        pdf.cell(
            0,
            5.8,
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

    # Bloco formal de assinatura e carimbo (protegido contra quebra de página)
    altura_bloco_assinatura = 44
    if pdf.get_y() + altura_bloco_assinatura > pdf.h - pdf.b_margin:
        pdf.add_page()
    else:
        pdf.ln(10)

    pdf.set_font("Helvetica", "", 8.5)
    pdf.set_text_color(100, 100, 100)
    pdf.cell(
        0,
        5,
        _sanitizar_latin1(f"Emitido em {emitido_em_str}"),
        align="C",
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.ln(10)

    largura_linha = 82
    x_inicio = (pdf.w - largura_linha) / 2
    y_linha = pdf.get_y()
    pdf.set_draw_color(130, 130, 130)
    pdf.line(x_inicio, y_linha, x_inicio + largura_linha, y_linha)
    pdf.ln(3)

    pdf.set_font("Helvetica", "B", 10)
    pdf.set_text_color(25, 25, 25)
    pdf.cell(
        0,
        5.5,
        _sanitizar_latin1(profissional_nome),
        align="C",
        new_x="LMARGIN",
        new_y="NEXT",
    )

    if profissional_area_atuacao and profissional_area_atuacao.strip():
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(70, 70, 70)
        pdf.cell(
            0,
            5,
            _sanitizar_latin1(profissional_area_atuacao.strip()),
            align="C",
            new_x="LMARGIN",
            new_y="NEXT",
        )

    pdf.set_font("Helvetica", "", 9)
    pdf.set_text_color(60, 60, 60)
    pdf.cell(
        0,
        5,
        _sanitizar_latin1(_formatar_linha_crp(profissional_crp)),
        align="C",
        new_x="LMARGIN",
        new_y="NEXT",
    )

    return pdf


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
    profissional_crp: str | None = None,
    profissional_area_atuacao: str | None = None,
    paciente_data_nascimento: date | None = None,
    paciente_documento: str | None = None,
    paciente_responsavel_legal: str | None = None,
) -> bytes:
    """Gera PDF A4 formal (padrão CFP) de uma evolução clínica finalizada e suas retificações."""
    doc_ref = str(evolucao_id)[:8]
    emitido_em_str = _formatar_data_hora(datetime.now(UTC))

    kwargs = {
        "doc_ref": doc_ref,
        "profissional_nome": profissional_nome,
        "paciente_nome": paciente_nome,
        "formato_documento": formato_documento,
        "criado_em": criado_em,
        "finalizado_em": finalizado_em,
        "texto_final": texto_final,
        "retificacoes": retificacoes,
        "profissional_crp": profissional_crp,
        "profissional_area_atuacao": profissional_area_atuacao,
        "paciente_data_nascimento": paciente_data_nascimento,
        "paciente_documento": paciente_documento,
        "paciente_responsavel_legal": paciente_responsavel_legal,
        "emitido_em_str": emitido_em_str,
    }

    # 1ª passagem determina o total de páginas para decidir exibição de rubrica nas páginas anteriores à última
    pdf_pass1 = _construir_pdf(**kwargs, total_paginas=None)
    total_paginas = pdf_pass1.page_no()
    if total_paginas <= 1:
        return bytes(pdf_pass1.output())

    pdf_final = _construir_pdf(**kwargs, total_paginas=total_paginas)
    return bytes(pdf_final.output())
