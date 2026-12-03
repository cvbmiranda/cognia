import pytest

from app.ai.prompts import DapStrategy, LivreStrategy, SoapStrategy
from app.ai.service import _fabricar_strategy, processar_evolucao_clinica


@pytest.mark.parametrize(
    ("formato", "classe_esperada"),
    [
        ("SOAP", SoapStrategy),
        ("soap", SoapStrategy),
        ("DAP", DapStrategy),
        ("dap", DapStrategy),
        ("LIVRE", LivreStrategy),
        ("livre", LivreStrategy),
    ],
)
def test_fabricar_strategy_seleciona_formato_correto(formato, classe_esperada):
    estrategia = _fabricar_strategy(formato)
    assert isinstance(estrategia, classe_esperada)


@pytest.mark.parametrize(
    "estrategia",
    [SoapStrategy(), DapStrategy(), LivreStrategy()],
)
def test_prompts_incluem_anotacoes_e_regras_de_fidelidade_sem_inversao(estrategia):
    anotacoes = (
        "Paciente relatou medo de travar na entrevista e usou técnica de respiração."
    )

    prompt = estrategia.construir_prompt(anotacoes_brutas=anotacoes)

    assert anotacoes in prompt
    assert "NUNCA inverta negações" in prompt
    assert "respiração diafragmática" in prompt
    # Sem objetivos terapêuticos, o bloco de contexto silencioso não deve aparecer
    assert "CONTEXTO SILENCIOSO DE REFERÊNCIA" not in prompt
    assert "Objetivos Terapêuticos do Paciente:" not in prompt


@pytest.mark.parametrize(
    "estrategia",
    [SoapStrategy(), DapStrategy(), LivreStrategy()],
)
def test_prompts_isolam_objetivos_terapeuticos_quando_preenchidos(estrategia):
    anotacoes = "Paciente relatou dificuldade para dormir."
    objetivos = "Treinar respiração diafragmática e higiene do sono."

    prompt = estrategia.construir_prompt(
        anotacoes_brutas=anotacoes,
        objetivos_terapeuticos=objetivos,
    )

    assert anotacoes in prompt
    assert "CONTEXTO SILENCIOSO DE REFERÊNCIA" in prompt
    assert "NÃO importe nomes de técnicas" in prompt
    assert objetivos in prompt

    # Espaços em branco devem ser tratados da mesma forma que None
    prompt_vazio = estrategia.construir_prompt(
        anotacoes_brutas=anotacoes,
        objetivos_terapeuticos="   ",
    )
    assert "CONTEXTO SILENCIOSO DE REFERÊNCIA" not in prompt_vazio


def test_prompt_dap_define_separacao_estrita_sem_duplicacao():
    prompt = DapStrategy().construir_prompt(
        anotacoes_brutas="Paciente ansioso. Combinamos diário de pensamentos."
    )

    assert "SEM DUPLICAÇÃO" in prompt
    assert "NÃO inclua combinados, tarefas de casa ou condutas futuras aqui" in prompt
    assert "sem repetir o que já foi escrito em D" in prompt
    assert 'escreva exatamente: "Sem dados registrados nesta sessão."' in prompt


def test_prompt_soap_define_separacao_estrita_sem_duplicacao():
    prompt = SoapStrategy().construir_prompt(
        anotacoes_brutas="Paciente tenso na sessão. Combinamos registro de gatilhos."
    )

    assert "SEM DUPLICAÇÃO" in prompt
    assert "NÃO inclua combinados ou tarefas futuras aqui" in prompt
    assert "sem duplicar informações já registradas em S ou O" in prompt
    assert 'escreva exatamente: "Sem dados registrados nesta sessão."' in prompt


def test_prompt_livre_exige_texto_corrido_em_portugues_sem_invencao():
    prompt = LivreStrategy().construir_prompt(
        anotacoes_brutas="Paciente relatou melhora no sono durante a semana."
    )

    assert "texto corrido clínico, objetivo e coeso em português brasileiro" in prompt
    assert "NÃO invente, deduza ou adicione fatos nem técnicas" in prompt


def test_processar_evolucao_clinica_aceita_ai_provider_injetado():
    chamadas = []

    class FakeProvider:
        def gerar_texto(self, prompt: str, modelo: str = "qwen2.5:3b") -> str:
            chamadas.append((prompt, modelo))
            return "Resposta gerada pelo provedor fake."

    resultado = processar_evolucao_clinica(
        anotacoes_brutas="Paciente relatou boa evolução.",
        formato="SOAP",
        objetivos_terapeuticos="Fortalecer autonomia",
        modelo="modelo-teste",
        provider=FakeProvider(),
    )

    assert resultado == "Resposta gerada pelo provedor fake."
    assert len(chamadas) == 1
    assert "Paciente relatou boa evolução." in chamadas[0][0]
    assert chamadas[0][1] == "modelo-teste"
