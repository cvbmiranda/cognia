import pytest

from app.ai.prompts import (
    DapStrategy,
    FichaClinicaStrategy,
    InfantilAbaStrategy,
    LivreStrategy,
    SoapStrategy,
)
from app.ai.service import (
    _fabricar_strategy,
    pos_processar_rascunho,
    processar_evolucao_clinica,
)

TODAS_ESTRATEGIAS = [
    SoapStrategy(),
    DapStrategy(),
    LivreStrategy(),
    FichaClinicaStrategy(),
    InfantilAbaStrategy(),
]

TERMOS_CONTAMINANTES = (
    "rotina noturna",
    "técnica de respiração",
    "respiração diafragmática",
    "próxima semana",
    "registro de gatilhos",
    "--- EXEMPLO ---",
)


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
def test_prompts_incluem_diretrizes_cfp_e_nao_contem_exemplos_contaminantes(estrategia):
    anotacoes = "Paciente relatou dificuldade de concentração no trabalho."

    prompt = estrategia.construir_prompt(anotacoes_brutas=anotacoes)

    assert anotacoes in prompt
    assert "3ª pessoa" in prompt
    assert "Nunca use 1ª pessoa" in prompt
    assert "Proibido copiar as anotações brutas palavra por palavra" in prompt
    assert "NUNCA invente diagnósticos, técnicas, prazos de retorno" in prompt
    assert "Referencie terceiros apenas pelo vínculo" in prompt
    assert "FORMATO EXATO DE SAÍDA" in prompt

    # Nenhum prompt deve conter exemplos clínicos contaminantes
    prompt_lower = prompt.lower()
    for termo in TERMOS_CONTAMINANTES:
        assert termo.lower() not in prompt_lower

    # Sem objetivos terapêuticos, o bloco de contexto silencioso não deve aparecer
    assert "CONTEXTO SILENCIOSO DE REFERÊNCIA" not in prompt
    assert "Objetivos Terapêuticos do Paciente:" not in prompt


@pytest.mark.parametrize("estrategia", TODAS_ESTRATEGIAS)
def test_prompts_isolam_objetivos_terapeuticos_quando_preenchidos(estrategia):
    anotacoes = "Paciente relatou dificuldade para dormir."
    objetivos = "Fortalecer autonomia emocional."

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


def test_prompt_soap_define_titulos_padronizados_sem_duplicacao():
    prompt = SoapStrategy().construir_prompt(
        anotacoes_brutas="Paciente tenso na sessão. Acordou manter anotações."
    )

    assert "SEM DUPLICAÇÃO ENTRE SEÇÕES" in prompt
    assert "S – Subjetivo: <texto>" in prompt
    assert "O – Objetivo: <texto>" in prompt
    assert "A – Avaliação: <texto>" in prompt
    assert "P – Plano: <texto>" in prompt
    assert "PROIBIDO repetir o relato do S" in prompt
    assert "PROIBIDO copiar ou parafrasear o parágrafo inteiro do S" in prompt
    assert "Sem observações comportamentais registradas." in prompt


def test_prompt_dap_define_titulos_padronizados_sem_duplicacao():
    prompt = DapStrategy().construir_prompt(
        anotacoes_brutas="Paciente ansioso. Reconheceu necessidade de pausas."
    )

    assert "SEM DUPLICAÇÃO ENTRE SEÇÕES" in prompt
    assert "D – Dados: <texto>" in prompt
    assert "A – Avaliação: <texto>" in prompt
    assert "P – Plano: <texto>" in prompt
    assert "nunca copiar tópicos soltos sem verbo" in prompt
    assert (
        "PROIBIDO incluir aqui o que foi conversado como intervenção ou plano futuro"
        in prompt
    )


def test_prompt_livre_exige_sintese_impessoal_entre_4_e_8_linhas():
    prompt = LivreStrategy().construir_prompt(
        anotacoes_brutas="Paciente relatou melhora no sono durante a semana."
    )

    assert "3ª pessoa impessoal" in prompt
    assert "entre 4 e 8 linhas" in prompt
    assert "sem tópicos artificiais" in prompt


def test_prompt_ficha_clinica_define_todas_as_6_secoes_obrigatorias():
    prompt = FichaClinicaStrategy().construir_prompt(
        anotacoes_brutas="Paciente relatou sobrecarga no trabalho e insônia."
    )

    assert "Motivo da consulta / Queixa:" in prompt
    assert "Observações da sessão:" in prompt
    assert "Intervenções realizadas:" in prompt
    assert "Resposta do paciente:" in prompt
    assert "Evolução:" in prompt
    assert "Conduta / Plano terapêutico:" in prompt
    assert "Não informado nas anotações da sessão." in prompt


def test_prompt_infantil_aba_distingue_sim_nao_nao_informado_e_conclusao_neutra():
    prompt = InfantilAbaStrategy().construir_prompt(
        anotacoes_brutas="Criança engajada em atividade de pareamento. Tomou água."
    )

    # Não deve induzir rótulo interno "Bloco final de rotina" na saída
    assert "Bloco final de rotina" not in prompt

    # Conclusão não deve inventar alcance de objetivos
    assert "Alcance dos objetivos não especificado nas anotações." in prompt
    assert 'NUNCA afirme "Objetivos alcançados" por conta própria' in prompt

    # Distinção explícita entre Sim, Não e Não informado
    assert 'escreva "Sim"' in prompt
    assert 'escreva "Não"' in prompt
    assert 'escreva "Não informado"' in prompt

    # Molde de saída limpo
    assert "Objetivos da sessão: <texto>" in prompt
    assert "Recursos utilizados: <texto>" in prompt
    assert "Evolução: <texto>" in prompt
    assert "Conclusão: <texto>" in prompt
    assert "Água: <Sim | Não | Não informado>" in prompt
    assert "Lanche: <Sim | Não | Não informado>" in prompt
    assert "Banheiro: <Sim | Não | Não informado>" in prompt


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


def test_pos_processar_rascunho_impoe_rotina_exata_no_infantil_aba():
    resposta_ia_incorreta = (
        "Objetivos da sessão: Controle inibitório.\n"
        "Recursos utilizados: Lança Fichas.\n"
        "Evolução: A criança participou com suporte verbal.\n"
        "Conclusão: Alcance dos objetivos não especificado nas anotações.\n"
        "Água: Não informado\n"
        "Lanche: Sim\n"
        "Banheiro: Não informado"
    )

    resultado = pos_processar_rascunho(
        texto=resposta_ia_incorreta,
        formato="INFANTIL_ABA",
        rotina_sessao={"agua": "Sim", "lanche": "Não", "banheiro": "Não"},
    )

    esperado = (
        "Objetivos da sessão: Controle inibitório.\n\n"
        "Recursos utilizados: Lança Fichas.\n\n"
        "Evolução: A criança participou com suporte verbal.\n\n"
        "Conclusão: Alcance dos objetivos não especificado nas anotações.\n\n"
        "Água: Sim\n"
        "Lanche: Não\n"
        "Banheiro: Não"
    )
    assert resultado == esperado


def test_pos_processar_rascunho_insere_conclusao_ausente_no_infantil_aba():
    resposta_sem_conclusao = (
        "Objetivos da sessão: Controle inibitório.\n"
        "Recursos utilizados: Lança Fichas.\n"
        "Evolução: Foi trabalhado o controle inibitório com mediação verbal.\n"
        "Água: Sim\n"
        "Lanche: Não\n"
        "Banheiro: Não informado"
    )

    resultado = pos_processar_rascunho(
        texto=resposta_sem_conclusao,
        formato="INFANTIL_ABA",
        rotina_sessao={"agua": "Sim", "lanche": "Não", "banheiro": "Não"},
    )

    assert resultado == (
        "Objetivos da sessão: Controle inibitório.\n\n"
        "Recursos utilizados: Lança Fichas.\n\n"
        "Evolução: Foi trabalhado o controle inibitório com mediação verbal.\n\n"
        "Conclusão: Alcance dos objetivos não especificado nas anotações.\n\n"
        "Água: Sim\n"
        "Lanche: Não\n"
        "Banheiro: Não"
    )


def test_pos_processar_rascunho_separa_secoes_coladas_com_linha_em_branco():
    texto_colado = (
        "S – Subjetivo: O paciente relatou cansaço.\n"
        "O – Objetivo: Apresentou-se atento.\n"
        "A – Avaliação: Quadro compatível com sobrecarga.\n"
        "P – Plano: Manter acompanhamento semanal."
    )

    resultado = pos_processar_rascunho(texto=texto_colado, formato="SOAP")

    assert resultado == (
        "S – Subjetivo: O paciente relatou cansaço.\n\n"
        "O – Objetivo: Apresentou-se atento.\n\n"
        "A – Avaliação: Quadro compatível com sobrecarga.\n\n"
        "P – Plano: Manter acompanhamento semanal."
    )


def test_processar_evolucao_clinica_aplica_pos_processamento_com_provider_injetado():
    chamadas = []

    class FakeProvider:
        def gerar_texto(self, prompt: str, modelo: str = "qwen2.5:3b") -> str:
            chamadas.append((prompt, modelo))
            return (
                "Objetivos da sessão: Atenção.\n"
                "Recursos utilizados: Jogo.\n"
                "Evolução: Engajada.\n"
                "Conclusão: Participação positiva.\n"
                "Água: Não informado\n"
                "Banheiro: Não informado"
            )

    resultado = processar_evolucao_clinica(
        anotacoes_brutas="Criança engajada.",
        formato="INFANTIL_ABA",
        modelo="modelo-teste",
        provider=FakeProvider(),
        rotina_sessao={"agua": "Sim", "lanche": "Não", "banheiro": "Não"},
    )

    assert len(chamadas) == 1
    assert chamadas[0][1] == "modelo-teste"
    assert resultado.endswith("Água: Sim\nLanche: Não\nBanheiro: Não")
    assert "Objetivos da sessão: Atenção.\n\nRecursos utilizados: Jogo." in resultado
