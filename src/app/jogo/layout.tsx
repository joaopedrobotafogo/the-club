import { GameProvider } from "@/components/layout/GameProvider";
import { GameShell } from "@/components/layout/GameShell";

export default function JogoLayout({ children }: { children: React.ReactNode }) {
  return (
    <GameProvider>
      <GameShell>{children}</GameShell>
    </GameProvider>
  );
}
