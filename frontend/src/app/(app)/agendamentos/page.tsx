import { Calendar } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function AgendamentosPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Agenda</h1>
        <p className="text-sm text-muted-foreground">
          Acompanhe sessões agendadas, confirmações e horários disponíveis.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="size-4 text-muted-foreground" />
            Próximos atendimentos
          </CardTitle>
          <CardDescription>
            Área autenticada pronta para integração com o módulo de
            agendamentos.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Seus compromissos clínicos serão exibidos aqui.
        </CardContent>
      </Card>
    </div>
  );
}
