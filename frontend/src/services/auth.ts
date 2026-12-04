import { api, clearStoredToken, setStoredToken } from "@/lib/api";
import type {
  LoginResponse,
  Usuario,
  UsuarioCreate,
  UsuarioUpdate,
} from "@/types/api";

export const AUTH_CHANGE_EVENT = "cognia-auth-change";

function notifyAuthChange(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }
}

export const authService = {
  async login(email: string, senha: string): Promise<LoginResponse> {
    const response = await api.postForm<LoginResponse>(
      "/login",
      {
        username: email.trim(),
        password: senha,
      },
      { skipAuth: true }
    );
    setStoredToken(response.access_token);
    notifyAuthChange();
    return response;
  },

  async cadastrar(
    nome: string,
    email: string,
    senha: string
  ): Promise<Usuario> {
    const payload: UsuarioCreate = {
      nome: nome.trim(),
      email: email.trim(),
      senha,
    };
    return api.post<Usuario>("/usuarios/", payload, { skipAuth: true });
  },

  logout(): void {
    clearStoredToken();
    notifyAuthChange();
  },

  solicitarRedefinicaoSenha(email: string): Promise<{ message: string }> {
    return api.post<{ message: string }>(
      "/esqueci-senha",
      { email: email.trim() },
      { skipAuth: true }
    );
  },

  redefinirSenha(
    token: string,
    novaSenha: string
  ): Promise<{ message: string }> {
    return api.post<{ message: string }>(
      "/redefinir-senha",
      { token, nova_senha: novaSenha },
      { skipAuth: true }
    );
  },

  obterPerfil(): Promise<Usuario> {
    return api.get<Usuario>("/usuarios/me");
  },

  atualizarPerfil(payload: UsuarioUpdate): Promise<Usuario> {
    return api.patch<Usuario>("/usuarios/me", payload);
  },

  alterarSenha(
    senhaAtual: string,
    novaSenha: string
  ): Promise<{ message: string }> {
    return api.post<{ message: string }>("/usuarios/me/alterar-senha", {
      senha_atual: senhaAtual,
      nova_senha: novaSenha,
    });
  },
};
