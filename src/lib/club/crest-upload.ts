import { supabase } from "@/lib/supabase/client";

export const CREST_SIZES = [512, 128, 64] as const;
const OK_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif", "image/bmp"];

/** Confere o arquivo escolhido (qualquer foto: PNG, JPG, WebP…). Retorna a mensagem de erro, ou null se está ok. */
export function checkCrestFile(f: File): string | null {
  if (!OK_TYPES.includes(f.type) && !/\.(png|jpe?g|webp|gif|avif|bmp)$/i.test(f.name)) return "Envie uma imagem (PNG, JPG ou WebP).";
  if (f.size > 10 * 1024 * 1024) return "Imagem muito grande (máx. 10 MB).";
  return null;
}

/** tira o fundo liso (branco ou da cor dos cantos) a partir das bordas, para o escudo ficar recortado */
function removeBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.getImageData(0, 0, w, h); const d = img.data;
  const at = (x: number, y: number) => (y * w + x) * 4;
  // cor de fundo = média dos 4 cantos
  const cs = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)];
  const bg = [0, 1, 2].map((k) => cs.reduce((s, i) => s + d[i + k], 0) / 4);
  if (cs.some((i) => d[i + 3] < 20)) return;                 // já tem transparência
  const near = (i: number) => Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) < 60;
  const seen = new Uint8Array(w * h); const stack: number[] = [];
  for (let x = 0; x < w; x++) { stack.push(x, 0, x, h - 1); }
  for (let y = 0; y < h; y++) { stack.push(0, y, w - 1, y); }
  while (stack.length) {
    const y = stack.pop()!, x = stack.pop()!;
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const p = y * w + x; if (seen[p]) continue; seen[p] = 1;
    const i = p * 4; if (!near(i)) continue;
    d[i + 3] = 0;
    stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
  }
  ctx.putImageData(img, 0, 0);
}

/** Recorta e ajusta a imagem para um quadrado (sem cortar o escudo, centralizado), com fundo transparente */
export async function prepareCrest(file: File, cutBg: boolean): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const S = 512;
  const c = document.createElement("canvas"); c.width = S; c.height = S;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const scale = Math.min(S / bmp.width, S / bmp.height);
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  // desenha numa tela do tamanho da imagem para tirar o fundo antes de centralizar
  const t = document.createElement("canvas"); t.width = w; t.height = h;
  const tc = t.getContext("2d", { willReadFrequently: true })!;
  tc.imageSmoothingQuality = "high"; tc.drawImage(bmp, 0, 0, w, h);
  if (cutBg) removeBackground(tc, w, h);
  ctx.drawImage(t, (S - w) / 2, (S - h) / 2);
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Falha ao gerar a imagem"))), "image/png"));
}

/** Redimensiona para um quadrado mantendo a transparência */
export async function resizePng(file: Blob, size: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  const scale = Math.min(size / bmp.width, size / bmp.height);
  const w = bmp.width * scale, h = bmp.height * scale;
  ctx.drawImage(bmp, (size - w) / 2, (size - h) / 2, w, h);
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Falha ao gerar PNG"))), "image/png"));
}

/** Sobe o escudo nos 3 tamanhos e marca no clube. cutBg tira o fundo liso da foto. */
export async function uploadCrest(clubId: string, file: File, cutBg = false) {
  const sb = supabase();
  const base = await prepareCrest(file, cutBg);
  for (const s of CREST_SIZES) {
    const blob = await resizePng(base, s);
    const { error } = await sb.storage.from("crests").upload(`${clubId}/${s}.png`, blob, { upsert: true, contentType: "image/png", cacheControl: "60" });
    if (error) throw error;
  }
  const { error } = await sb.rpc("set_club_crest", { p_club: clubId, p_path: clubId });
  if (error) throw error;
}
