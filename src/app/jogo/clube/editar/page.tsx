"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ClubForm, emptyClub, type ClubFormData } from "@/components/club/ClubForm";
import { PageTitle, Toast } from "@/components/ui/bits";
import { useGame } from "@/components/layout/GameProvider";
import { errMsg, supabase } from "@/lib/supabase/client";

export default function Editar() {
  const router = useRouter();
  const { club, refresh, myRoles } = useGame();
  const [v, setV] = useState<ClubFormData>(emptyClub);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  useEffect(() => {
    if (!club) return;
    setV({
      name: club.name, short_name: club.short_name, tag: club.tag, city: club.city ?? "", state: club.state ?? "", country: club.country,
      founded_year: club.founded_year ?? 2026, stadium: club.stadium ?? "", nickname: club.nickname ?? "",
      colors: { primary: club.colors.primary, secondary: club.colors.secondary, accent: club.colors.accent ?? "#111111" },
      history: club.history ?? "", philosophy: club.philosophy ?? "",
    });
  }, [club]);
  if (!club) return null;
  if (!myRoles.some((r) => ["presidente", "diretor"].includes(r))) return <p className="text-muted">Só presidente ou diretor editam o clube.</p>;

  async function save() {
    const { error } = await supabase().rpc("update_club", { p_club: club!.id, p_data: { ...v, colors: { ...club!.colors, ...v.colors } } });
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    await refresh(); router.push("/jogo/clube");
  }
  return (
    <div className="space-y-5">
      <PageTitle title="Editar clube" sub={club.name} />
      <section className="panel p-5"><ClubForm v={v} set={setV} /></section>
      <div className="flex justify-end"><button className="btn btn-green" onClick={save}>Salvar</button></div>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}
