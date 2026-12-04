import re

from .ollama_client import OllamaProvider
from .prompts import (
    DapStrategy,
    FichaClinicaStrategy,
    InfantilAbaStrategy,
    LivreStrategy,
    SoapStrategy,
)
from .provider import AIProvider

_default_provider: AIProvider = OllamaProvider()

_SECOES_COM_ESPACO_ANTES = (
    "S – Subjetivo:",
    "S - Subjetivo:",
    "O – Objetivo:",
    "O - Objetivo:",
    "A – Avaliação:",
    "A - Avaliação:",
    "P – Plano:",
    "P - Plano:",
    "D – Dados:",
    "D - Dados:",
    "Motivo da consulta / Queixa:",
    "Observações da sessão:",
    "Intervenções realizadas:",
    "Resposta do paciente:",
    "Evolução:",
    "Conduta / Plano terapêutico:",
    "Objetivos da sessão:",
    "Recursos utilizados:",
    "Conclusão:",
    "Água:",
)

_RE_ROTINA_LINHA = re.compile(
    r"^\s*(?:Água|Agua|Lanche|Banheiro)\s*:\s*(.*)$",
    flags=re.IGNORECASE,
)

_RE_CONCLUSAO_LINHA = re.compile(
    r"^\s*Conclus[ãa]o\s*:",
    flags=re.IGNORECASE,
)

_CONCLUSAO_PADRAO_ABA = (
    "Conclusão: Alcance dos objetivos não especificado nas anotações."
)


def _fabricar_strategy(formato: str):
    # Factory simples para retornar a classe de estratégia correta.
    formato = formato.upper()
    if formato == "SOAP":
        return SoapStrategy()
    elif formato == "DAP":
        return DapStrategy()
    elif formato == "FICHA_CLINICA":
        return FichaClinicaStrategy()
    elif formato == "INFANTIL_ABA":
        return InfantilAbaStrategy()

    return LivreStrategy()


def _inicia_secao_principal(linha: str) -> bool:
    stripped = linha.strip()
    return any(stripped.startswith(prefixo) for prefixo in _SECOES_COM_ESPACO_ANTES)


def _inicia_rotina_agrupada(linha: str) -> bool:
    stripped = linha.strip()
    return stripped.startswith(("Lanche:", "Banheiro:"))


def pos_processar_rascunho(
    texto: str,
    formato: str,
    rotina_sessao: dict[str, str] | None = None,
) -> str:
    """Normaliza espaçamento entre seções e impõe valores exatos de rotina no INFANTIL_ABA."""
    if not texto:
        return ""

    texto_limpo = texto.replace("\r\n", "\n").replace("\r", "\n").strip()
    formato_norm = formato.upper()

    # 1. Garantia absoluta dos valores de rotina no formato INFANTIL_ABA
    if formato_norm == "INFANTIL_ABA" and rotina_sessao:
        valores_extraidos: dict[str, str] = {}
        linhas_sem_rotina: list[str] = []

        for linha in texto_limpo.split("\n"):
            match = _RE_ROTINA_LINHA.match(linha)
            if match:
                chave_bruta = linha.split(":", 1)[0].strip().lower()
                if chave_bruta in ("água", "agua"):
                    valores_extraidos["agua"] = match.group(1).strip()
                elif chave_bruta == "lanche":
                    valores_extraidos["lanche"] = match.group(1).strip()
                elif chave_bruta == "banheiro":
                    valores_extraidos["banheiro"] = match.group(1).strip()
            else:
                linhas_sem_rotina.append(linha)

        agua = rotina_sessao.get("agua") or valores_extraidos.get(
            "agua", "Não informado"
        )
        lanche = rotina_sessao.get("lanche") or valores_extraidos.get(
            "lanche", "Não informado"
        )
        banheiro = rotina_sessao.get("banheiro") or valores_extraidos.get(
            "banheiro", "Não informado"
        )

        corpo = "\n".join(linhas_sem_rotina).rstrip()
        bloco_rotina = f"Água: {agua}\nLanche: {lanche}\nBanheiro: {banheiro}"
        texto_limpo = f"{corpo}\n\n{bloco_rotina}" if corpo else bloco_rotina

    # 1.5. Garantia determinística da seção Conclusão: no INFANTIL_ABA
    if formato_norm == "INFANTIL_ABA":
        linhas_atuais = texto_limpo.split("\n")
        tem_conclusao = any(_RE_CONCLUSAO_LINHA.match(linha) for linha in linhas_atuais)
        if not tem_conclusao:
            idx_rotina = next(
                (
                    i
                    for i, linha in enumerate(linhas_atuais)
                    if _RE_ROTINA_LINHA.match(linha)
                ),
                None,
            )
            if idx_rotina is not None:
                linhas_atuais.insert(idx_rotina, _CONCLUSAO_PADRAO_ABA)
            else:
                linhas_atuais.append(_CONCLUSAO_PADRAO_ABA)
            texto_limpo = "\n".join(linhas_atuais)

    # 2. Espaçamento limpo: exatamente 1 linha em branco antes de seções principais
    #    e sem linha em branco entre Água / Lanche / Banheiro.
    linhas_resultado: list[str] = []
    for linha in texto_limpo.split("\n"):
        linha_trim = linha.rstrip()
        if not linha_trim:
            if linhas_resultado and linhas_resultado[-1] != "":
                linhas_resultado.append("")
            continue

        if _inicia_rotina_agrupada(linha_trim):
            while linhas_resultado and linhas_resultado[-1] == "":
                linhas_resultado.pop()
            linhas_resultado.append(linha_trim)
            continue

        if _inicia_secao_principal(linha_trim):
            if linhas_resultado and linhas_resultado[-1] != "":
                linhas_resultado.append("")
            linhas_resultado.append(linha_trim)
            continue

        linhas_resultado.append(linha_trim)

    return "\n".join(linhas_resultado).strip()


def processar_evolucao_clinica(
    anotacoes_brutas: str,
    formato: str,
    objetivos_terapeuticos: str | None = None,
    modelo: str = "qwen2.5:3b",
    provider: AIProvider | None = None,
    objetivos_sessao: str | None = None,
    recursos_utilizados: str | None = None,
    rotina_sessao: dict[str, str] | None = None,
) -> str:
    # Orquestra o fluxo completo: escolhe o formato, monta o prompt, chama o provedor e pós-processa.
    estrategia = _fabricar_strategy(formato)
    prompt = estrategia.construir_prompt(
        anotacoes_brutas,
        objetivos_terapeuticos,
        objetivos_sessao=objetivos_sessao,
        recursos_utilizados=recursos_utilizados,
        rotina_sessao=rotina_sessao,
    )
    provedor_ativo = provider or _default_provider
    resposta_bruta = provedor_ativo.gerar_texto(prompt=prompt, modelo=modelo)
    return pos_processar_rascunho(
        texto=resposta_bruta,
        formato=formato,
        rotina_sessao=rotina_sessao,
    )
