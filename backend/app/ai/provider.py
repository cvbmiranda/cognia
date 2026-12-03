from typing import Protocol


class AIProvider(Protocol):
    """Contrato para provedores de geração de texto clínico (Ollama, Vertex, etc.)."""

    def gerar_texto(self, prompt: str, modelo: str = "qwen2.5:3b") -> str: ...
