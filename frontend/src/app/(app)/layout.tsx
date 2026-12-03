import type { ReactNode } from "react";

import { AppShell } from "@/components/AppShell";

export const instant = false;

export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
