"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!client) client = createBrowserClient(SUPABASE_URL, KEY);
  return client;
}

export function crestUrl(folder: string, size: 64 | 128 | 512, version = 0) {
  return `${SUPABASE_URL}/storage/v1/object/public/crests/${folder}/${size}.png?v=${version}`;
}
/** endereço da imagem do escudo do clube (foto enviada ou escudo oficial) para desenhar nas cenas; null se só tem o escudo do editor */
export function clubCrestSrc(club: { crest_path?: string | null; crest_url?: string | null; crest_version?: number | null } | null | undefined, size: 64 | 128 | 512 = 128) {
  if (!club) return null;
  if (club.crest_path) return crestUrl(club.crest_path, size, club.crest_version ?? 0);
  return club.crest_url ?? null;
}

/** Mensagem de erro amigável vinda do Postgres/Supabase */
export function errMsg(e: unknown): string {
  if (!e) return "Erro desconhecido";
  if (typeof e === "string") return e;
  const m = (e as { message?: string }).message ?? String(e);
  if (m.includes("Invalid login credentials")) return "E-mail ou senha incorretos.";
  if (m.includes("User already registered")) return "Esse e-mail já tem conta. Entre com sua senha.";
  if (m.includes("Password should be")) return "A senha precisa ter pelo menos 6 caracteres.";
  if (m.includes("Email not confirmed")) return "Confirme seu e-mail pelo link que enviamos antes de entrar.";
  if (m.includes("clubs_world_name_uq")) return "Já existe um clube com esse nome.";
  return m;
}
