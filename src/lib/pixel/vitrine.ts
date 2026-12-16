// Cenas extras da vitrine /pixel (vida fora de campo, estádio, troféus, loja)
import type { TimeOfDay, DrawFn } from "./gfx";
import { drawCassino, drawFesta, drawPraia, drawAmanhecer, drawTorcida, drawTrophy, drawItem, TW, TH, IW, IH } from "./vida";

const ME = { app: { skin: 2, hair: "afro", hairColor: 0 }, outfit: "camiseta" };

export function SCENES2(tod: TimeOfDay): { t: string; d: DrawFn; w?: number; h?: number }[] {
  return [
    { t: "Cassino", d: drawCassino({ me: { ...ME, outfit: "smoking" } }) },
    { t: "Balada", d: drawFesta({ place: "balada", me: { ...ME, outfit: "jaqueta" } }) },
    { t: "Pagode", d: drawFesta({ place: "pagode", me: { ...ME, outfit: "florida" } }) },
    { t: "Churrasco", d: drawFesta({ place: "churrasco", me: { ...ME, outfit: "regata" } }) },
    { t: "VIP", d: drawFesta({ place: "vip", me: { ...ME, outfit: "grife" } }) },
    { t: "Futevôlei", d: drawPraia({ me: { ...ME, outfit: "sunga" }, tod: tod === "noite" ? "manha" : tod }) },
    { t: "Chegar cedo", d: drawAmanhecer({ me: { ...ME, outfit: "agasalho" }, coach: { skin: 1, hair: "careca" }, colors: { p: "#c8102e", s: "#ffffff" } }) },
    { t: "Torcida", w: 320, h: 100, d: drawTorcida({ home: { p: "#c8102e", s: "#ffffff", tag: "AMG" }, away: { p: "#1d4ed8", s: "#facc15", tag: "VIS" }, fill: 0.8, heat: 0.6, score: "2 X 1", minute: 67 }) },
    { t: "Troféus", w: TW * 8, h: TH, d: (c, t, f) => {
      (["serie_a", "serie_b", "serie_c", "serie_d", "copa_brasil", "libertadores", "sulamericana", "supercopa"] as const).forEach((k, i) => {
        c.save(); c.translate(i * TW, 0); drawTrophy(k)(c, t, f); c.restore();
      });
    } },
    { t: "Loja", w: IW * 6, h: IH * 3, d: (c, t, f) => {
      const ids = ["kitnet", "apartamento", "casa", "casa_praia", "mansao", "bike", "moto", "popular", "seda", "suv", "esportivo", "importado", "oculos", "cordao", "relogio", "fone", "terno_azul", "smoking_ouro"];
      ids.forEach((id, i) => { c.save(); c.translate((i % 6) * IW, Math.floor(i / 6) * IH); drawItem(id, ME)(c, t, f); c.restore(); });
    } },
  ];
}
