import { GameProvider } from "@/components/layout/GameProvider";

// Apps do celular da cidade (Vida): abrem dentro do celular do mundo aberto, sem o menu do jogo.
export default function CelularLayout({ children }: { children: React.ReactNode }) {
  return (
    <GameProvider>
      <div className="h-dvh overflow-hidden bg-black text-chalk">{children}</div>
    </GameProvider>
  );
}
