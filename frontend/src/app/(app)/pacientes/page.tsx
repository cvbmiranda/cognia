import { Users } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function PacientesPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Pacientes</h1>
        <p className="text-sm text-muted-foreground">
          Gerencie o cadastro clínico e o histórico de evoluções dos seus
          pacientes.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="size-4 text-muted-foreground" />
            Lista de pacientes
          </CardTitle>
          <CardDescription>
            Área autenticada pronta para integração com o módulo de pacientes.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Selecione ou cadastre um paciente para iniciar o acompanhamento
          clínico.
        </CardContent>
      </Card>
    </div>
  );
}
