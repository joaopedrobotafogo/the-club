"use client";
// Clubfy: o app de música da cidade. Combinado com o João: fica pra depois (por enquanto, "em breve").
import { Music2, Disc3 } from "lucide-react";
import { AppFrame } from "@/components/celular/AppFrame";

export default function Clubfy() {
  return (
    <AppFrame color="#121212" title={<><Music2 size={20} className="text-[#1ed760]" /><span className="font-pixel text-sm text-white">Clubfy</span></>}>
      <div className="grid h-full place-items-center p-6 text-center">
        <div className="space-y-3">
          <Disc3 size={72} className="mx-auto animate-spin text-[#1ed760] [animation-duration:3s]" />
          <p className="font-pixel text-lg">Em breve</p>
          <p className="text-sm text-muted">As playlists do vestiário, o hino do clube e o pagode do Tio Zé chegam numa próxima atualização.</p>
        </div>
      </div>
    </AppFrame>
  );
}
