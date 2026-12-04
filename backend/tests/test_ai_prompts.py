import pytest

from app.ai.prompts import (
    DapStrategy,
    FichaClinicaStrategy,
    InfantilAbaStrategy,
    LivreStrategy,
    SoapStrategy,
)
from app.ai.service import _fabricar_strategy, processar_evolucao_clinica

TODAS_ESTRATEGIAS = [
    SoapStrategy(),
    DapStrategy(),
    LivreStrategy(),
    FichaClinicaStrategy(),
    InfantilAbaStrategy(),
]


@pytest.mark.parametrize(
    ("formato", "classe_esperada"),
    [
        ("SOAP", SoapStrategy),
        ("soap", SoapStrategy),
        ("DAP", DapStrategy),
        ("dap", DapStrategy),
        ("LIVRE", LivreStrategy),
        ("livre", LivreStrategy),
        ("FICHA_CLINICA", FichaClinicaStrategy),
        ("ficha_clinica", FichaClinicaStrategy),
        ("INFANTIL_ABA", InfantilAbaStrategy),
        ("infantil_aba", InfantilAbaStrategy),
    ],
)
def test_fabricar_strategy_seleciona_formato_correto(formato, classe_esperada):
    estrategia = _fabricar_strategy(formato)
    assert isinstance(estrategia, classe_esperada)


@pytest.mark.parametrize("estrategia", TODAS_ESTRATEGIAS)
def test_prompts_incluem_diretrizes_cfp_fidelidade_e_anti_fuga_instrucoes(estrategia):
    anotacoes = (
        "Paciente relatou medo de travar na entrevista e usou técnica de respiração."
    )

    prompt = estrategia.construir_prompt(anotacoes_brutas=anotacoes)

    assert anotacoes in prompt
    assert "3ª pessoa" in prompt
    assert "Nunca use 1ª pessoa" in prompt
    assert "Proibido copiar as anotações brutas palavra por palavra" in prompt
    assert "NUNCA invente diagnósticos, técnicas" in prompt
    assert "respiração diafragmática" in prompt
    assert "Referencie terceiros apenas pelo vínculo" in prompt
    assert (
        "NUNCA copie instruções, explicações entre parênteses ou rótulos internos do prompt na resposta"
        in prompt
    )
    assert (
        "Preserve exatamente o nome de jogos, testes ou recursos citados nas anotações (ex.: Lança Fichas)"
        in prompt
    )
    assert "FORMATO EXATO DE SAÍDA:" in prompt
    # Sem objetivos terapêuticos, o bloco de contexto silencioso não deve aparecer
    assert "CONTEXTO SILENCIOSO DE REFERÊNCIA" not in prompt
    assert "Objetivos Terapêuticos do Paciente:" not in prompt


@pytest.mark.parametrize("estrategia", TODAS_ESTRATEGIAS)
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


def test_prompt_soap_define_estrutura_cfp_sem_duplicacao():
    prompt = SoapStrategy().construir_prompt(
        anotacoes_brutas="Paciente tenso na sessão. Combinamos registro de gatilhos."
    )

    assert "SEM DUPLICAÇÃO ENTRE SEÇÕES" in prompt
    assert "S (Subjetivo): <texto>" in prompt
    assert "O (Objetivo): <texto>" in prompt
    assert "A (Avaliação): <texto>" in prompt
    assert "P (Plano): <texto>" in prompt
    assert "Não registrado nas anotações." in prompt
    assert "--- EXEMPLO ---" in prompt


def test_prompt_dap_define_estrutura_cfp_sem_duplicacao():
    prompt = DapStrategy().construir_prompt(
        anotacoes_brutas="Paciente ansioso. Combinamos diário de pensamentos."
    )

    assert "SEM DUPLICAÇÃO ENTRE SEÇÕES" in prompt
    assert "D (Dados): <texto>" in prompt
    assert "A (Avaliação): <texto>" in prompt
    assert "P (Plano): <texto>" in prompt
    assert "sem repetir o que já foi escrito em D" in prompt


def test_prompt_livre_exige_sintese_impessoal_entre_4_e_8_linhas():
    prompt = LivreStrategy().construir_prompt(
        anotacoes_brutas="Paciente relatou melhora no sono durante a semana."
    )

    assert "texto corrido impessoal na 3ª pessoa" in prompt
    assert "entre 4 e 8 linhas" in prompt
    assert "sem tópicos artificiais" in prompt


def test_prompt_ficha_clinica_define_todas_secoes_obrigatorias_e_exemplo():
    prompt = FichaClinicaStrategy().construir_prompt(
        anotacoes_brutas="Paciente relatou sobrecarga no trabalho e insônia."
    )

    assert "Motivo da consulta / Queixa" in prompt
    assert "Observações da sessão" in prompt
    assert "Intervenções realizadas" in prompt
    assert "Evolução do paciente" in prompt
    assert "Conduta / Plano terapêutico" in prompt
    assert "Não informado nas anotações da sessão." in prompt
    assert "--- EXEMPLO ---" in prompt


def test_prompt_infantil_aba_distingue_sim_nao_nao_informado_sem_rotulo_interno():
    prompt = InfantilAbaStrategy().construir_prompt(
        anotacoes_brutas="Criança engajada em atividade de controle inibitório com Lança Fichas. Tomou água."
    )

    # Não deve induzir rótulo interno "Bloco final de rotina" na saída
    assert "Bloco final de rotina" not in prompt

    # Extração explícita de habilidades para Objetivos e isolamento de Conclusão
    assert "controle inibitório, contato visual, atenção" in prompt
    assert "EXCLUSIVAMENTE o grau de alcance dos objetivos" in prompt

    # Distinção explícita entre Sim, Não e Não informado
    assert 'escreva "Sim"' in prompt
    assert 'escreva "Não"' in prompt
    assert 'escreva "Não informado"' in prompt

    # Molde de saída limpo, sem instruções entre parênteses nos títulos
    assert "Objetivos da sessão: <texto>" in prompt
    assert "Recursos utilizados: <texto>" in prompt
    assert "Evolução: <texto>" in prompt
    assert "Conclusão: <texto>" in prompt
    assert "Água: <Sim | Não | Não informado>" in prompt
    assert "Lanche: <Sim | Não | Não informado>" in prompt
    assert "Banheiro: <Sim | Não | Não informado>" in prompt

    # Exemplo ancorando saída limpa no modelo 3B
    assert "--- EXEMPLO ---" in prompt
    assert "Água: Sim" in prompt
    assert "Lanche: Não" in prompt
    assert "Banheiro: Não informado" in prompt


def test_processar_evolucao_clinica_aceita_ai_provider_injetado():
    chamadas = []

    class FakeProvider:
        def gerar_texto(self, prompt: str, modelo: str = "qwen2.5:3b") -> str:
            chamadas.append((prompt, modelo))
            return "Resposta gerada pelo provedor fake."

    resultado = processar_evolucao_clinica(
        anotacoes_brutas="Paciente relatou boa evolução.",
        formato="FICHA_CLINICA",
        objetivos_terapeuticos="Fortalecer autonomia",
        modelo="modelo-teste",
        provider=FakeProvider(),
    )

    assert resultado == "Resposta gerada pelo provedor fake."
    assert len(chamadas) == 1
    assert "Paciente relatou boa evolução." in chamadas[0][0]
    assert "Motivo da consulta / Queixa" in chamadas[0][0]
    assert chamadas[0][1] == "modelo-teste"


def test_prompt_infantil_aba_injeta_campos_estruturados_exatos():
    prompt = InfantilAbaStrategy().construir_prompt(
        anotacoes_brutas="Criança calma e colaborativa.",
        objetivos_sessao="Contato visual e controle inibitório",
        recursos_utilizados="Lança Fichas",
        rotina_sessao={"agua": "Sim", "lanche": "Não", "banheiro": "Sim"},
    )

    assert "DADOS ESTRUTURADOS DA SESSÃO" in prompt
    assert "Objetivos da sessão: Contato visual e controle inibitório" in prompt
    assert "Recursos utilizados: Lança Fichas" in prompt
    assert "Água: Sim | Lanche: Não | Banheiro: Sim" in prompt
