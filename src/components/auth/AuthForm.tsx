"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { errMsg, supabase } from "@/lib/supabase/client";
import { Logo } from "@/components/ui/Logo";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";

export function AuthForm({ mode }: { mode: "entrar" | "cadastro" }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: "erro" | "ok"; m: string } | null>(null);
  const isNew = mode === "cadastro";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const sb = supabase();
    try {
      if (isNew) {
        const { data, error } = await sb.auth.signUp({
          email, password: pass,
          options: { data: { display_name: name }, emailRedirectTo: `${location.origin}/jogo` },
        });
        if (error) throw error;
        if (!data.session) { setMsg({ t: "ok", m: "Conta criada! Abra o link que enviamos para o seu e-mail para entrar." }); return; }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password: pass });
        if (error) throw error;
      }
      router.replace("/jogo");
      router.refresh();
    } catch (err) {
      setMsg({ t: "erro", m: errMsg(err) });
    } finally { setBusy(false); }
  }

  async function forgot() {
    if (!email) { setMsg({ t: "erro", m: "Digite seu e-mail primeiro." }); return; }
    const { error } = await supabase().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/jogo/conta` });
    setMsg(error ? { t: "erro", m: errMsg(error) } : { t: "ok", m: "Enviamos um link para trocar a senha." });
  }

  return (
    <main className="sky grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <form onSubmit={submit} className="panel float-in space-y-4 p-6">
          <div className="flex items-center gap-3">
            <PixelPlayer size={44} appearance={{ skin: 2, hair: "espetado" }} idle />
            <div>
              <h1 className="font-pixel text-2xl">{isNew ? "Criar conta" : "Entrar"}</h1>
              <p className="text-sm text-muted">{isNew ? "Sua carreira começa aqui." : "Bem-vindo de volta ao clube."}</p>
            </div>
          </div>
          {isNew && (
            <label className="block space-y-1">
              <span className="label">Seu nome</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} autoComplete="name" />
            </label>
          )}
          <label className="block space-y-1">
            <span className="label">E-mail</span>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </label>
          <label className="block space-y-1">
            <span className="label">Senha</span>
            <input className="input" type="password" value={pass} onChange={(e) => setPass(e.target.value)} required minLength={6}
              autoComplete={isNew ? "new-password" : "current-password"} />
          </label>
          {msg && <p className={`rounded-md border-2 p-3 text-sm ${msg.t === "erro" ? "border-red/60 bg-red/10 text-red" : "border-grass/60 bg-grass/10 text-grass"}`}>{msg.m}</p>}
          <button className="btn btn-green w-full" disabled={busy}>{busy ? "Aguarde…" : isNew ? "Criar conta" : "Entrar"}</button>
          {!isNew && <button type="button" onClick={forgot} className="w-full text-center text-sm text-muted underline">Esqueci a senha</button>}
        </form>
        <p className="mt-5 text-center text-sm text-muted">
          {isNew ? "Já tem conta? " : "Ainda não tem conta? "}
          <Link className="font-semibold text-gold underline" href={isNew ? "/entrar" : "/cadastro"}>{isNew ? "Entrar" : "Criar conta"}</Link>
        </p>
      </div>
    </main>
  );
}
