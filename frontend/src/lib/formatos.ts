import type { FormatoDocumento } from "@/types/api";

export interface FormatoDocumentoMeta {
  value: FormatoDocumento;
  label: string;
  labelCurto: string;
  descricao: string;
}

export const FORMATOS_ORDEM: FormatoDocumento[] = [
  "SOAP",
  "DAP",
  "LIVRE",
  "FICHA_CLINICA",
  "INFANTIL_ABA",
];

export const FORMATOS_OPCOES: FormatoDocumentoMeta[] = [
  {
    value: "SOAP",
    label: "SOAP",
    labelCurto: "SOAP",
    descricao: "Subjetivo, Objetivo, Avaliação e Plano",
  },
  {
    value: "DAP",
    label: "DAP",
    labelCurto: "DAP",
    descricao: "Dados, Avaliação e Plano",
  },
  {
    value: "LIVRE",
    label: "Livre (síntese concisa)",
    labelCurto: "Livre",
    descricao: "Texto corrido impessoal em 3ª pessoa",
  },
  {
    value: "FICHA_CLINICA",
    label: "Ficha Clínica (texto corrido)",
    labelCurto: "Ficha Clínica",
    descricao: "Evolução estruturada em 5 seções clínicas",
  },
  {
    value: "INFANTIL_ABA",
    label: "Infantil / ABA",
    labelCurto: "Infantil / ABA",
    descricao: "Objetivos, recursos, evolução, conclusão e rotina",
  },
];

const ROTULOS_CURTOS: Record<FormatoDocumento, string> = {
  SOAP: "SOAP",
  DAP: "DAP",
  LIVRE: "Livre",
  FICHA_CLINICA: "Ficha Clínica",
  INFANTIL_ABA: "Infantil / ABA",
};

const ROTULOS_COMPLETOS: Record<FormatoDocumento, string> = {
  SOAP: "SOAP",
  DAP: "DAP",
  LIVRE: "Livre (síntese concisa)",
  FICHA_CLINICA: "Ficha Clínica (texto corrido)",
  INFANTIL_ABA: "Infantil / ABA",
};

export function obterRotuloFormato(formato: FormatoDocumento | string): string {
  return ROTULOS_CURTOS[formato as FormatoDocumento] ?? formato;
}

export function obterRotuloFormatoCompleto(
  formato: FormatoDocumento | string
): string {
  return ROTULOS_COMPLETOS[formato as FormatoDocumento] ?? formato;
}
