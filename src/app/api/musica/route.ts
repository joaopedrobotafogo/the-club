// Busca de música do Clubfy: a pessoa escreve o nome e aqui vira link do YouTube.
// Com YOUTUBE_API_KEY usa a busca oficial (cerca de 100 por dia); sem chave (ou sem cota) lê a página de busca,
// que não é uma API: se o YouTube mudar ou barrar o servidor, para de achar (o app aceita o link colado).
import { NextResponse, type NextRequest } from "next/server";

type Item = { id: string; titulo: string; canal: string };

async function daPagina(q: string): Promise<Item[]> {
  const r = await fetch("https://www.youtube.com/results?" + new URLSearchParams({ search_query: q, sp: "EgIQAQ==", hl: "pt", gl: "BR" }),
    { cache: "no-store", headers: { "Accept-Language": "pt-BR,pt;q=0.9", "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126 Safari/537.36" } });
  if (!r.ok) return [];
  const json = (await r.text()).match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/)?.[1];
  if (!json) return [];
  type Texto = { runs?: { text: string }[] };
  const itens: Item[] = [];
  const andar = (x: unknown) => {
    if (!x || typeof x !== "object" || itens.length >= 8) return;
    const v = (x as { videoRenderer?: { videoId?: string; title?: Texto; ownerText?: Texto } }).videoRenderer;
    if (v?.videoId) itens.push({ id: v.videoId, titulo: v.title?.runs?.[0]?.text ?? "Música", canal: v.ownerText?.runs?.[0]?.text ?? "" });
    else Object.values(x).forEach(andar);
  };
  andar(JSON.parse(json));
  return itens;
}

export async function GET(request: NextRequest) {
  // só o próprio site pode gastar a cota
  if (request.headers.get("sec-fetch-site") !== "same-origin") return NextResponse.json({ erro: "negado" }, { status: 403 });
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ itens: [] });
  let itens: Item[] = [];
  try {
    const key = process.env.YOUTUBE_API_KEY;
    if (key) {
      const r = await fetch("https://www.googleapis.com/youtube/v3/search?" + new URLSearchParams({
        part: "snippet", type: "video", videoEmbeddable: "true", videoCategoryId: "10", maxResults: "8", regionCode: "BR", safeSearch: "none", q, key,
      }), { cache: "no-store" });
      if (r.ok) {
        const d = (await r.json()) as { items?: { id: { videoId: string }; snippet: { title: string; channelTitle: string } }[] };
        itens = (d.items ?? []).map((i) => ({ id: i.id.videoId, titulo: i.snippet.title, canal: i.snippet.channelTitle }));
      }
    }
    if (!itens.length) itens = await daPagina(q);
  } catch {
    return NextResponse.json({ erro: "falhou" }, { status: 502 });
  }
  // resposta vazia não fica guardada: pode ter sido o YouTube barrando
  return NextResponse.json({ itens }, { headers: { "Cache-Control": itens.length ? "public, max-age=3600, s-maxage=86400" : "no-store" } });
}
