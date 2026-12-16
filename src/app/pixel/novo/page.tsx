"use client";
// Comparação: boneco atual (16x24) x boneco HD (32x49). Página aberta, só para aprovar o visual.
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { DEFAULT_KIT, type Appearance, type KitDesign } from "@/lib/game/pixel";

const KITS: KitDesign[] = [
  DEFAULT_KIT,
  { primary: "#111111", secondary: "#ffffff", accent: "#facc15", pattern: "listras_v", collar: "v", sleeves: "curta", sleeveColor: "#111111", trim: "#ffffff", shorts: "#111111", socks: "#111111" },
  { primary: "#c8102e", secondary: "#111111", accent: "#ffffff", pattern: "listras_h", collar: "polo", sleeves: "curta", sleeveColor: "#c8102e", trim: "#ffffff", shorts: "#ffffff", socks: "#c8102e", side: true },
  { primary: "#1d4ed8", secondary: "#ffffff", accent: "#facc15", pattern: "faixa_diagonal", collar: "redonda", sleeves: "longa", sleeveColor: "#1d4ed8", trim: "#facc15", shorts: "#1d4ed8", socks: "#ffffff" },
];
const PEOPLE: Appearance[] = [
  { skin: 1, hair: "curto", hairColor: 1, beard: "nenhuma", boots: "#111111" },
  { skin: 4, hair: "afro", hairColor: 0, beard: "cavanhaque", boots: "#ffcc00" },
  { skin: 0, hair: "longo", hairColor: 4, beard: "rala", boots: "#00c2ff" },
  { skin: 3, hair: "moicano", hairColor: 5, beard: "bigode", boots: "#ff3b30", accessory: "munhequeira" },
  { skin: 2, hair: "espetado", hairColor: 0, beard: "nenhuma", boots: "#ffffff" },
  { skin: 5, hair: "careca", hairColor: 0, beard: "cheia", boots: "#39d353" },
  { skin: 1, hair: "cacheado", hairColor: 2, beard: "nenhuma", boots: "#ff6ad5", accessory: "faixa" },
  { skin: 2, hair: "topete", hairColor: 3, beard: "nenhuma", boots: "#ff8a00" },
  { skin: 3, hair: "raspado", hairColor: 0, beard: "rala", boots: "#111111" },
];
const OUTFITS = ["terno_azul", "smoking_ouro", "florida", "grife", "sunga", "praia_grife", "jaqueta", "agasalho", "garcom"];

function Pair({ a, k, outfit, gk }: { a: Appearance; k: KitDesign; outfit?: string; gk?: boolean }) {
  return (
    <div className="flex items-end gap-3 rounded-md border-2 border-line bg-bg2 p-3">
      <div className="text-center"><PixelPlayer appearance={a} kit={k} outfit={outfit} goalkeeper={gk} size={64} /><p className="text-[10px] text-muted">atual</p></div>
      <div className="text-center"><PixelPlayer appearance={a} kit={k} outfit={outfit} goalkeeper={gk} size={128} hd idle /><p className="text-[10px] text-gold">novo</p></div>
    </div>
  );
}

export default function Page() {
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <h1 className="font-pixel text-3xl">Boneco novo (HD)</h1>
      <p className="text-sm text-muted">Esquerda: como é hoje. Direita: versão nova, com o dobro de pixels, luz e sombra em cada parte, contorno colorido e rosto com olhos, sobrancelha, nariz e bochecha.</p>
      <section>
        <h2 className="font-pixel mb-2 text-xl">Uniformes e visuais</h2>
        <div className="flex flex-wrap gap-3">
          {PEOPLE.map((a, i) => <Pair key={i} a={a} k={KITS[i % KITS.length]} gk={i === 8} />)}
        </div>
      </section>
      <section>
        <h2 className="font-pixel mb-2 text-xl">Roupas da loja</h2>
        <div className="flex flex-wrap gap-3">
          {OUTFITS.map((o, i) => <Pair key={o} a={PEOPLE[i % PEOPLE.length]} k={KITS[0]} outfit={o} />)}
        </div>
      </section>
      <section>
        <h2 className="font-pixel mb-2 text-xl">Tamanhos</h2>
        <div className="flex items-end gap-6 rounded-md border-2 border-line bg-bg2 p-4">
          {[32, 48, 64, 96, 160, 256].map((s) => <PixelPlayer key={s} appearance={PEOPLE[1]} kit={KITS[1]} size={s} hd />)}
        </div>
      </section>
    </main>
  );
}
