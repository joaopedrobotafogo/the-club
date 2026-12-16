"use client";
import { use } from "react";
import { ClubHeader, KitsRow, Squad, Staff, useClub } from "@/components/club/ClubView";
import { useGame } from "@/components/layout/GameProvider";

export default function ClubePublico({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { me } = useGame();
  const { data } = useClub(id);
  if (!data) return <p className="text-muted">Carregando…</p>;
  return (
    <div className="space-y-5">
      <ClubHeader d={data} />
      <section className="panel p-4 sm:p-5"><h2 className="font-pixel mb-3 text-xl">Elenco</h2><Squad d={data} meId={me?.id} /></section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel p-5"><h2 className="font-pixel mb-3 text-xl">Comando</h2><Staff d={data} /></section>
        <section className="panel p-5"><h2 className="font-pixel mb-3 text-xl">Uniformes</h2><KitsRow d={data} /></section>
      </div>
    </div>
  );
}
