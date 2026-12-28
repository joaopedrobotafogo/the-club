"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { HeartPulse } from "lucide-react";
import { useGame, homeKit, useLive } from "@/components/layout/GameProvider";
import { Scene, CtHeader } from "@/components/ct/Scene";
import { Bar, Empty, Toast } from "@/components/ui/bits";
import { clubCrestSrc, errMsg, supabase } from "@/lib/supabase/client";
import { drawAlaMedica } from "@/lib/pixel/ct";
import { useFacilities, clubColors } from "@/lib/pixel/useClubScene";
import type { Player } from "@/lib/game/types";

export default function AlaMedica() {
  const { me, club, kits, refresh } = useGame();
  const live = useLive("jogadores", "clube");
  const { levels } = useFacilities(club?.id);
  const [done, setDone] = useState(false);
  const [hurt, setHurt] = useState<Player[]>([]);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const lvl = levels.ala_medica;
  const injured = !!me?.injured_until && new Date(me.injured_until) > new Date();

  const load = useCallback(async () => {
    if (!me || !club) return;
    const sb = supabase();
    const [{ data: st }, { data: inj }] = await Promise.all([
      sb.rpc("life_status"),
      sb.from("players").select("*").eq("club_id", club.id).gt("injured_until", new Date().toISOString().slice(0, 10)),
    ]);
    setDone(!!(st as { medico?: boolean } | null)?.medico);
    setHurt((inj as Player[]) ?? []);
  }, [me, club, live]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const draw = useMemo(() => drawAlaMedica({
    lvl, colors: clubColors(club), tag: club?.tag, crest: clubCrestSrc(club),
    outros: hurt.filter((p) => p.id !== me?.id).map((p) => ({ app: p.appearance, kit: homeKit(kits) })), doctor: { skin: 1, hair: "careca", beard: "cheia" },
    me: me ? { app: me.appearance, kit: homeKit(kits), lying: injured || !done } : null,
  }), [lvl, club, me, kits, injured, done, hurt]);

  if (!me) return null;
  if (!club) return <Empty>Entre em um clube para usar a ala médica.</Empty>;
  const gain = 14 + lvl * 6;   // igual ao medical_treatment do banco

  async function treat() {
    const { data, error } = await supabase().rpc("medical_treatment");
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setToast({ t: "ok", m: `Tratamento feito: +${(data as { gain: number }).gain} de condição.${injured ? " A lesão ficou mais curta." : ""}` });
    await refresh(); load();
  }

  return (
    <div className="space-y-4">
      <CtHeader title="Ala médica" sub={`Nível ${lvl} de 5 • fisioterapia, recuperação e lesões`} />
      <Scene draw={draw} alt={`Ala médica nível ${lvl}`} />
      <div className="grid gap-4 md:grid-cols-[1fr_1fr]">
        <section className="panel p-5">
          <h2 className="font-pixel mb-2 text-xl">Seu tratamento</h2>
          <Bar label="Condição física" value={me.condition} color={me.condition < 50 ? "var(--red)" : "var(--grass)"} right={`${me.condition}%`} />
          {injured && <p className="mt-2 rounded-md bg-red/15 px-2 py-1 text-sm text-red">Lesionado até {new Date(me.injured_until! + "T12:00").toLocaleDateString("pt-BR")}.</p>}
          <p className="mt-3 text-sm text-muted">1 sessão por dia. Aqui ela dá <b className="text-chalk">+{gain} de condição</b>{lvl >= 2 ? ` e tira ${Math.floor(lvl / 2) + 1} dia(s) da lesão` : " e tira 1 dia da lesão"}. Ala médica melhor = recuperação mais rápida. Sem tratamento, parado, você só recupera uns 3 pontos por dia.</p>
          <button disabled={done} onClick={treat} className="btn btn-green mt-3 w-full"><HeartPulse size={16} /> {done ? "Tratamento de hoje feito" : "Fazer tratamento"}</button>
        </section>
        <section className="panel p-5">
          <h2 className="font-pixel mb-2 text-xl">Departamento médico</h2>
          {hurt.length === 0 ? <p className="text-sm text-muted">Ninguém lesionado. Elenco 100%.</p> : (
            <ul className="space-y-1 text-sm">
              {hurt.map((p) => <li key={p.id} className="flex justify-between"><span>{p.nickname} <span className="text-xs text-muted">{p.position}</span></span><span className="text-red">volta {new Date(p.injured_until! + "T12:00").toLocaleDateString("pt-BR")}</span></li>)}
            </ul>
          )}
        </section>
      </div>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}
