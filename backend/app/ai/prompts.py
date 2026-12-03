from abc import ABC, abstractmethod


def _montar_contexto_objetivos(objetivos_terapeuticos: str | None) -> str:
    if not objetivos_terapeuticos or not objetivos_terapeuticos.strip():
        return ""

    return (
        "CONTEXTO SILENCIOSO DE REFERÊNCIA (USO RESTRITO): "
        "Os objetivos terapêuticos abaixo servem APENAS como referência silenciosa. "
        "NÃO importe nomes de técnicas, termos ou metas destes objetivos para o texto da sessão "
        "se eles não aparecerem explicitamente nas Anotações Brutas "
        '(ex.: se a anotação disser apenas "técnica de respiração", não expanda para "respiração diafragmática").\n'
        f"Objetivos Terapêuticos do Paciente: {objetivos_terapeuticos.strip()}\n"
    )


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
        contexto = _montar_contexto_objetivos(objetivos_terapeuticos)
        return f"""
Você é um assistente clínico especializado em psicologia.
Organize as anotações brutas da sessão no formato SOAP em português brasileiro.

DEFINIÇÃO E SEPARAÇÃO ESTRITA DAS SEÇÕES (SEM DUPLICAÇÃO):
- S (Subjetivo): apenas relatos subjetivos do paciente, queixas, sentimentos, medos e eventos ocorridos fora da sessão. NÃO inclua combinados ou tarefas futuras aqui.
- O (Objetivo): apenas observações objetivas/comportamentais feitas pelo profissional na sala ou intervenções aplicadas durante a sessão. NÃO repita combinados futuros aqui.
- A (Avaliação): apenas avaliação ou impressão clínica explicitamente registrada nas anotações. Se não houver avaliação explícita nas anotações, escreva exatamente: "Sem dados registrados nesta sessão."
- P (Plano): exclusivamente combinados, tarefas de casa, intervenções planejadas, encaminhamentos e próximos passos, sem duplicar informações já registradas em S ou O.

REGRAS ESTRITAS:
1. FIDELIDADE LITERAL E NEGAÇÕES: NUNCA inverta negações, medos ou intenções do paciente (ex.: mantenha exatamente se o paciente temia "travar", sem transformar em "não conseguir travar").
2. NUNCA invente, deduza, adicione fatos nem expanda nomes de técnicas que não estejam explicitamente escritos nas anotações brutas (ex.: não transforme "técnica de respiração" em "respiração diafragmática").
3. Mantenha tom profissional, clínico e objetivo, sem repetir o mesmo conteúdo entre seções.
4. Se não houver dados explícitos para uma letra do SOAP, escreva exatamente: "Sem dados registrados nesta sessão."
5. Retorne APENAS as linhas S, O, A e P, sem introduções ou explicações.

--- EXEMPLO DE TRANSFORMAÇÃO ---
Anotações Brutas: "Paciente chegou tenso hoje. Relatou medo de travar na apresentação do trabalho e disse que usou técnica de respiração em casa. Combinamos manter o registro de gatilhos até a próxima semana."
Resposta Esperada:
S: Paciente relata medo de travar na apresentação do trabalho e menciona ter utilizado técnica de respiração em casa.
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
        contexto = _montar_contexto_objetivos(objetivos_terapeuticos)
        return f"""
Você é um assistente clínico especializado em psicologia.
Organize as anotações brutas da sessão no formato DAP (Dados, Avaliação, Plano) em português brasileiro.

DEFINIÇÃO E SEPARAÇÃO ESTRITA DAS SEÇÕES (SEM DUPLICAÇÃO):
- D (Dados): apenas fatos observados, estado emocional e relato do paciente na sessão. NÃO inclua combinados, tarefas de casa ou condutas futuras aqui.
- A (Avaliação): apenas avaliação ou impressão clínica explicitamente registrada nas anotações. Se não houver avaliação explícita nas anotações, escreva exatamente: "Sem dados registrados nesta sessão."
- P (Plano): apenas combinados, tarefas de casa, intervenções planejadas e próximos passos, sem repetir o que já foi escrito em D.

REGRAS ESTRITAS:
1. FIDELIDADE LITERAL E NEGAÇÕES: NUNCA inverta negações, medos ou intenções do paciente (ex.: mantenha exatamente se o paciente temia "travar", sem transformar em "não conseguir travar").
2. NUNCA invente, deduza, adicione fatos nem expanda nomes de técnicas que não estejam explicitamente escritos nas anotações brutas (ex.: não transforme "técnica de respiração" em "respiração diafragmática").
3. Mantenha tom profissional e clínico, sem duplicar informações entre D, A e P.
4. Se não houver dados explícitos para uma letra do DAP, escreva exatamente: "Sem dados registrados nesta sessão."
5. Retorne APENAS as linhas D, A e P, sem introduções ou avisos.

--- EXEMPLO DE TRANSFORMAÇÃO ---
Anotações Brutas: "Paciente chegou irritado com a família e disse ter medo de travar nas conversas. Trabalhamos técnica de respiração na sessão. Combinamos praticar o registro de pensamentos em casa e marquei retorno para quarta."
Resposta Esperada:
D: Paciente apresentou-se irritado ao relatar conflitos familiares e medo de travar nas conversas. Realizada técnica de respiração durante a sessão.
A: Sem dados registrados nesta sessão.
P: Praticar o registro de pensamentos em casa; retorno agendado para a próxima quarta-feira.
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
        contexto = _montar_contexto_objetivos(objetivos_terapeuticos)
        return f"""
Você é um assistente clínico especializado em psicologia.
Reescreva as anotações brutas da sessão em um texto corrido clínico, objetivo e coeso em português brasileiro.

REGRAS ESTRITAS:
1. FIDELIDADE LITERAL E NEGAÇÕES: NUNCA inverta negações, medos ou intenções do paciente (ex.: mantenha exatamente se o paciente temia "travar", sem transformar em "não conseguir travar").
2. NÃO invente, deduza ou adicione fatos nem técnicas que não estejam explicitamente mencionados nas anotações brutas (ex.: não expanda "técnica de respiração" para "respiração diafragmática").
3. Não repita informações desnecessariamente e preserve o sentido original de todas as frases.
4. Retorne APENAS o texto revisado em português brasileiro, sem introduções ou avisos.

{contexto}
Anotações Brutas da Sessão:
{anotacoes_brutas}
"""
