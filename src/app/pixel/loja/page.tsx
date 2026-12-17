"use client";
// Prévia dos cabelos e produtos (sem login): /pixel/loja
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { HAIR_COLORS, HAIR_STYLES, OUTFITS, type KitDesign } from "@/lib/game/pixel";
import { drawItem, IH, IW } from "@/lib/pixel/vida";

const KIT = { primary: "#c8102e", secondary: "#ffffff", pattern: "liso" } as KitDesign;
const CASAS = ["kitnet", "loft", "apartamento", "sobrado", "casa", "sitio", "casa_praia", "cobertura", "fazenda", "mansao", "ilha"];
const CARROS = ["bike", "patinete", "moto", "fusca", "popular", "hatch", "moto_esportiva", "seda", "picape", "jipe", "suv", "conversivel", "eletrico", "esportivo", "alfa_spider", "corvette63", "blindado", "importado", "hipercarro", "f40"];
const LUXO = ["oculos", "bone_grife", "fone", "airpods", "mochila", "cordao", "pulseira", "oculos_ouro", "brinco", "relogio", "corrente_prata", "relogio_diamante", "cachorro", "videogame", "sinuca", "adega", "jetski", "lancha", "helicoptero", "iate", "jatinho"];

export default function PreviaLoja() {
  return (
    <div className="min-h-dvh space-y-6 bg-bg p-6">
      <section><h1 className="title-caps text-2xl">Cabelos ({HAIR_STYLES.length})</h1>
        <div className="mt-3 flex flex-wrap gap-3">{HAIR_STYLES.map((h, i) => <div key={h.id} className="w-24 text-center text-xs"><PixelPlayer appearance={{ skin: (i * 2 + 1) % 6, hair: h.id, hairColor: i % HAIR_COLORS.length }} kit={KIT} size={96} />{h.label}</div>)}</div></section>
      <section><h2 className="title-caps text-2xl">Roupas</h2>
        <div className="mt-3 flex flex-wrap gap-3">{Object.keys(OUTFITS).map((id) => <div key={id} className="w-24 text-center text-xs"><PixelPlayer appearance={{ skin: 2, hair: "degrade", hairColor: 0 }} kit={KIT} outfit={id} size={96} />{id}</div>)}</div></section>
      {([["Casas", CASAS], ["Veículos", CARROS], ["Luxo", LUXO]] as const).map(([t, ids]) => (
        <section key={t}><h2 className="title-caps text-2xl">{t} ({ids.length})</h2>
          <div className="mt-3 flex flex-wrap gap-3">{ids.map((id) => <div key={id} className="w-44 text-center text-xs"><div className="bg-[#e3e8f1]" style={{ aspectRatio: `${IW}/${IH}` }}><PixelCanvas w={IW} h={IH} draw={drawItem(id)} fps={10} /></div>{id}</div>)}</div></section>
      ))}
    </div>
  );
}
