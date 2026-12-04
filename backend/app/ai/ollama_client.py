import os

import requests

# URL base do Ollama (em Docker no Linux, usar http://host.docker.internal:11434)
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_URL = f"{OLLAMA_BASE_URL}/api/generate"


class OllamaProvider:
    """Implementação de AIProvider usando o endpoint local/remoto do Ollama."""

    def __init__(self, url: str = OLLAMA_URL, timeout: int = 300) -> None:
        self.url = url
        self.timeout = timeout

    def gerar_texto(self, prompt: str, modelo: str = "qwen2.5:3b") -> str:
        """Envia o prompt montado para o Ollama e retorna o texto gerado."""
        payload = {
            "model": modelo,
            "prompt": prompt,
            "stream": False,
            "options": {
                "temperature": 0.1,  # Quase zero criatividade = foco total nos dados reais
                "top_p": 0.9,
                "repeat_penalty": 1.18,
            },
        }

        try:
            resposta = requests.post(self.url, json=payload, timeout=self.timeout)
            resposta.raise_for_status()  # Dispara erro se não for 200 OK
            return resposta.json().get("response", "").strip()
        except requests.exceptions.ConnectionError:
            raise RuntimeError(
                "Não foi possível conectar ao Ollama. Verifique se o serviço está rodando no terminal."
            )
        except Exception as e:  # noqa: BLE001
            raise RuntimeError(f"Erro na comunicação com a IA: {e!s}")


_default_ollama_provider = OllamaProvider()


def gerar_texto_ia(prompt: str, modelo: str = "qwen2.5:3b") -> str:
    """Wrapper funcional retrocompatível que delega para o OllamaProvider padrão."""
    return _default_ollama_provider.gerar_texto(prompt=prompt, modelo=modelo)
