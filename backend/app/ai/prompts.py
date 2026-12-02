from abc import ABC, abstractmethod


class FormatoEvolucaoStrategy(ABC):
    @abstractmethod
    def construir_prompt(
        self, anotacoes_brutas: str, objetivos_terapeuticos: str | None = None
    ) -> str:
        pass


class SoapStrategy(FormatoEvolucaoStrategy):
    def construir_prompt(
        self, anotacoes_brutas: str, objetivos_terapeuticos: str | None = None
    ) -> str:
        # Contexto opcional: marcado explicitamente como referência para evitar que o modelo copie como fato da sessão
        contexto = (
            f"Contexto de referência (não copie como evento da sessão) - "
            f"Objetivos Terapêuticos: {objetivos_terapeuticos}\n"
            if objetivos_terapeuticos
            else ""
        )
        return f"""
Você é um assistente clínico especializado em psicologia.
Organize as anotações brutas da sessão no formato SOAP.

DEFINIÇÃO DAS SEÇÕES:
- S (Subjetivo): relatos do paciente, queixas, sentimentos e ações/técnicas feitas fora da sessão (em casa ou no trabalho).
- O (Objetivo): apenas o que o profissional observou (aparência, humor, comportamento na sala) ou aplicou durante a sessão.
- A (Avaliação): apenas síntese ou impressão clínica explícita nas anotações. Nunca crie diagnósticos.
- P (Plano): tarefas combinadas, encaminhamentos e próximos passos explícitos nas anotações.

REGRAS ESTRITAS:
1. NUNCA invente, deduza ou mova ações feitas fora da sessão para dentro da sessão.
2. Mantenha tom profissional, clínico e direto.
3. Se não houver dados explícitos para uma letra do SOAP, escreva exatamente: "Sem dados registrados nesta sessão."
4. Retorne APENAS as linhas S, O, A e P, sem introduções ou explicações.

--- EXEMPLO DE TRANSFORMAÇÃO ---
Anotações Brutas: "Paciente chegou tenso hoje. Relatou que caminhou duas vezes na semana para aliviar o estresse e discutiu com o chefe na terça. Combinamos manter o registro de gatilhos até a próxima semana."
Resposta Esperada:
S: Paciente relata ter caminhado duas vezes na semana para aliviar o estresse e menciona discussão com o chefe na terça-feira.
O: Paciente apresentou-se tenso durante a sessão.
A: Sem dados registrados nesta sessão.
P: Manter o registro de gatilhos até a próxima sessão.
--- FIM DO EXEMPLO ---

{contexto}
Anotações Brutas da Sessão Atual:
{anotacoes_brutas}

Resposta Esperada:
"""


class DapStrategy(FormatoEvolucaoStrategy):
    def construir_prompt(
        self, anotacoes_brutas: str, objetivos_terapeuticos: str | None = None
    ) -> str:
        contexto = (
            f"Contexto de referência (não copie como evento da sessão) - "
            f"Objetivos Terapêuticos: {objetivos_terapeuticos}\n"
            if objetivos_terapeuticos
            else ""
        )
        return f"""
Você é um assistente clínico especializado em psicologia.
Organize as anotações brutas da sessão no formato DAP (Dados, Avaliação, Plano).

REGRAS ESTRITAS:
1. NUNCA invente, deduza ou adicione fatos que não estejam nas anotações brutas originais.
2. Mantenha tom profissional e clínico, separando claramente o que o paciente relatou do que ocorreu na sessão.
3. Se não houver dados explícitos para uma letra do DAP, escreva exatamente: "Sem dados registrados nesta sessão."
4. Retorne APENAS as linhas D, A e P, sem introduções ou avisos.

--- EXEMPLO DE TRANSFORMAÇÃO ---
Anotações Brutas: "Paciente chegou irritado com a família. Trabalhamos regulação emocional. Marquei retorno para quarta."
Resposta Esperada:
D: Paciente apresentou-se irritado ao relatar conflitos familiares. Realizada intervenção focada em regulação emocional durante a sessão.
A: Sem dados registrados nesta sessão.
P: Agendado retorno para a próxima quarta-feira.
--- FIM DO EXEMPLO ---

{contexto}
Anotações Brutas da Sessão Atual:
{anotacoes_brutas}

Resposta Esperada:
"""


class LivreStrategy(FormatoEvolucaoStrategy):
    def construir_prompt(
        self, anotacoes_brutas: str, objetivos_terapeuticos: str | None = None
    ) -> str:
        # Estratégia livre: apenas melhora redação e clareza sem reestruturar em tópicos
        return f"""
Você é um assistente clínico especializado em psicologia.
Melhore a coesão, gramática e clareza das anotações brutas da sessão, transformando-as em um texto corrido.

REGRAS ESTRITAS:
1. NÃO invente ou adicione fatos novos em hipótese alguma.
2. Não altere o sentido original das frases.
3. Retorne APENAS o texto revisado, sem introduções.

Anotações Brutas da Sessão:
{anotacoes_brutas}
"""
