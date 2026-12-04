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
    # Orquestra o fluxo completo: escolhe o formato, monta o prompt e chama o provedor de IA.
    estrategia = _fabricar_strategy(formato)
    prompt = estrategia.construir_prompt(
        anotacoes_brutas,
        objetivos_terapeuticos,
        objetivos_sessao=objetivos_sessao,
        recursos_utilizados=recursos_utilizados,
        rotina_sessao=rotina_sessao,
    )
    provedor_ativo = provider or _default_provider
    return provedor_ativo.gerar_texto(prompt=prompt, modelo=modelo)
