"use client";
// Rede da partida jogada (FUT7 online).
// O canal do Supabase só serve para "apresentar" os navegadores (oferta/resposta/ICE) e de reserva;
// o jogo em si passa por conexão direta (WebRTC, canal sem garantia de ordem: o que chega velho não importa).
// Anfitrião = estrela: recebe os controles de cada amigo e manda o retrato do jogo para todos.
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";

// comandos do convidado no jogo pixel: direção, corrida e os últimos botões (numerados, repetidos para não se perderem)
export type FutInput = { x: number; z: number; s: number; j?: number; c: unknown[] };
type Peer = { sid: string; pid: string | null; pc: RTCPeerConnection | null; dc: RTCDataChannel | null; seen: number; since: number; fallback: boolean; offerAt: number };
type Opts = {
  matchId: string; sid: string; pid: string | null;
  onSnap: (s: unknown) => void;
  onInput: (pid: string, I: FutInput) => void;
  onPeers: (pids: string[]) => void;
  onLink?: (state: "direto" | "reserva" | "conectando") => void;
};

const ICE: RTCConfiguration = { iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }] };
const FALLBACK_MS = 8000;      // sem conexão direta depois disso: usa o Supabase
const RESERVA_SNAP_MS = 170;   // ~6 retratos por segundo pela reserva
const RESERVA_IN_MS = 110;

export class AcaoNet {
  private ch: RealtimeChannel | null = null;
  private ready = false;
  private host = false;
  private hostSid: string | null = null;
  private peers = new Map<string, Peer>();
  // lado convidado
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private hiSince = 0;
  private fallback = false;
  private lastIn = 0;
  private lastResSnap = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastPeers = "";
  private linkState = "";

  constructor(private o: Opts) {}

  start() {
    const sb = supabase();
    this.ch = sb.channel(`acao-${this.o.matchId}`, { config: { broadcast: { self: false } } });
    this.ch
      .on("broadcast", { event: "hi" }, ({ payload }) => this.onHi(payload))
      .on("broadcast", { event: "offer" }, ({ payload }) => void this.onOffer(payload))
      .on("broadcast", { event: "answer" }, ({ payload }) => void this.onAnswer(payload))
      .on("broadcast", { event: "ice" }, ({ payload }) => void this.onIce(payload))
      .on("broadcast", { event: "snap" }, ({ payload }) => { if (!this.host && this.fallback) this.o.onSnap(payload.s); })
      .on("broadcast", { event: "in" }, ({ payload }) => this.onResInput(payload))
      .on("broadcast", { event: "bye" }, ({ payload }) => this.dropPeer(payload.sid))
      .subscribe((st) => { this.ready = st === "SUBSCRIBED"; if (this.ready) this.tick(); });
    this.timer = setInterval(() => this.tick(), 2000);
  }

  /** muda de papel (o banco decide quem é o anfitrião) */
  setRole(isHost: boolean, hostSid: string | null) {
    if (isHost === this.host && hostSid === this.hostSid) return;
    this.host = isHost; this.hostSid = hostSid;
    this.closeClient();
    if (!isHost) { for (const p of this.peers.values()) this.closePeer(p); this.peers.clear(); this.emitPeers(); }
    this.hiSince = 0; this.fallback = false;
    this.tick();
  }

  private send(event: string, payload: Record<string, unknown>) {
    if (!this.ch || !this.ready) return;
    void this.ch.send({ type: "broadcast", event, payload });
  }
  private link(s: "direto" | "reserva" | "conectando") { if (s !== this.linkState) { this.linkState = s; this.o.onLink?.(s); } }

  private tick() {
    const now = Date.now();
    if (this.host) {
      for (const p of [...this.peers.values()]) if (now - p.seen > 12000) this.dropPeer(p.sid);
      this.emitPeers();
      return;
    }
    if (!this.hostSid) return;
    const open = this.dc?.readyState === "open";
    // convidado: se apresenta (e segue avisando que está vivo) a cada 2 s
    this.send("hi", { sid: this.o.sid, pid: this.o.pid, to: this.hostSid, direct: open });
    if (open) { this.link("direto"); return; }
    if (!this.hiSince) this.hiSince = now;
    if (!this.fallback && now - this.hiSince > FALLBACK_MS) this.fallback = true;
    this.link(this.fallback ? "reserva" : "conectando");
  }

  // ---------- anfitrião ----------
  private onHi(p: { sid: string; pid: string | null; to: string; direct: boolean }) {
    if (!this.host || p.to !== this.o.sid) return;
    const now = Date.now();
    let peer = this.peers.get(p.sid);
    if (!peer) { peer = { sid: p.sid, pid: p.pid, pc: null, dc: null, seen: now, since: now, fallback: false, offerAt: 0 }; this.peers.set(p.sid, peer); }
    peer.seen = now;
    const open = peer.dc?.readyState === "open";
    if (!open && !p.direct) {
      const stuck = !!peer.pc && peer.pc.connectionState !== "connected" && now - peer.offerAt > 6000;
      if (!peer.pc || stuck || peer.pc.connectionState === "failed" || peer.pc.connectionState === "closed") void this.offerTo(peer);
      if (now - peer.since > FALLBACK_MS) peer.fallback = true;
    }
    this.emitPeers();
  }
  private async offerTo(peer: Peer) {
    this.closePeer(peer);
    peer.offerAt = Date.now();
    const pc = new RTCPeerConnection(ICE);
    peer.pc = pc;
    const dc = pc.createDataChannel("g", { ordered: false, maxRetransmits: 0 });
    peer.dc = dc;
    dc.onopen = () => { peer.fallback = false; this.emitPeers(); };
    dc.onmessage = (e) => { peer.seen = Date.now(); try { const m = JSON.parse(e.data as string); if (m.I && peer.pid) this.o.onInput(peer.pid, m.I); } catch { /* ignora */ } };
    pc.onicecandidate = (e) => { if (e.candidate) this.send("ice", { to: peer.sid, from: this.o.sid, c: e.candidate.toJSON() }); };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.send("offer", { to: peer.sid, from: this.o.sid, sdp: pc.localDescription });
  }
  private async onAnswer(p: { to: string; from: string; sdp: RTCSessionDescriptionInit }) {
    if (!this.host || p.to !== this.o.sid) return;
    const peer = this.peers.get(p.from);
    if (peer?.pc && peer.pc.signalingState === "have-local-offer") await peer.pc.setRemoteDescription(p.sdp).catch(() => {});
  }
  private onResInput(p: { sid: string; pid: string | null; to: string; I: FutInput }) {
    if (!this.host || p.to !== this.o.sid) return;
    const peer = this.peers.get(p.sid);
    if (peer) { peer.seen = Date.now(); peer.fallback = true; }
    if (p.pid) this.o.onInput(p.pid, p.I);
  }
  /** anfitrião: manda o retrato para todo mundo */
  sendSnap(s: unknown) {
    if (!this.host) return;
    let str: string | null = null, anyRes = false;
    for (const p of this.peers.values()) {
      if (p.dc?.readyState === "open") {
        if (p.dc.bufferedAmount < 256_000) { str ??= JSON.stringify(s); try { p.dc.send(str); } catch { /* fila cheia */ } }
      } else if (p.fallback) anyRes = true;
    }
    const now = Date.now();
    if (anyRes && now - this.lastResSnap >= RESERVA_SNAP_MS) { this.lastResSnap = now; this.send("snap", { s }); }
  }
  private emitPeers() {
    const pids = [...new Set([...this.peers.values()].filter((p) => p.pid && (p.dc?.readyState === "open" || p.fallback)).map((p) => p.pid as string))];
    const k = pids.sort().join(",");
    if (k !== this.lastPeers) { this.lastPeers = k; this.o.onPeers(pids); }
  }
  private dropPeer(sid: string) {
    const p = this.peers.get(sid);
    if (p) { this.closePeer(p); this.peers.delete(sid); this.emitPeers(); }
    if (!this.host && sid === this.hostSid) this.closeClient();
  }
  private closePeer(p: Peer) { try { p.dc?.close(); } catch { /* */ } try { p.pc?.close(); } catch { /* */ } p.dc = null; p.pc = null; }

  // ---------- convidado ----------
  private async onOffer(p: { to: string; from: string; sdp: RTCSessionDescriptionInit }) {
    if (this.host || p.to !== this.o.sid || p.from !== this.hostSid) return;
    this.closeClient();
    const pc = new RTCPeerConnection(ICE);
    this.pc = pc;
    pc.ondatachannel = (e) => {
      this.dc = e.channel;
      this.dc.onopen = () => { this.fallback = false; this.link("direto"); };
      this.dc.onmessage = (ev) => { try { this.o.onSnap(JSON.parse(ev.data as string)); } catch { /* */ } };
    };
    pc.onicecandidate = (e) => { if (e.candidate) this.send("ice", { to: p.from, from: this.o.sid, c: e.candidate.toJSON() }); };
    await pc.setRemoteDescription(p.sdp);
    const ans = await pc.createAnswer();
    await pc.setLocalDescription(ans);
    this.send("answer", { to: p.from, from: this.o.sid, sdp: pc.localDescription });
  }
  private async onIce(p: { to: string; from: string; c: RTCIceCandidateInit }) {
    if (p.to !== this.o.sid) return;
    const pc = this.host ? this.peers.get(p.from)?.pc : this.pc;
    if (pc) await pc.addIceCandidate(p.c).catch(() => {});
  }
  /** convidado: manda os próprios controles para o anfitrião */
  sendInput(I: FutInput) {
    if (this.host) return;
    if (this.dc?.readyState === "open") { try { this.dc.send(JSON.stringify({ I })); } catch { /* */ } return; }
    const now = Date.now();
    if (this.fallback && this.hostSid && now - this.lastIn >= RESERVA_IN_MS) { this.lastIn = now; this.send("in", { sid: this.o.sid, pid: this.o.pid, to: this.hostSid, I }); }
  }
  private closeClient() { try { this.dc?.close(); } catch { /* */ } try { this.pc?.close(); } catch { /* */ } this.dc = null; this.pc = null; }

  stop() {
    this.send("bye", { sid: this.o.sid });
    if (this.timer) clearInterval(this.timer);
    this.closeClient();
    for (const p of this.peers.values()) this.closePeer(p);
    this.peers.clear();
    if (this.ch) void supabase().removeChannel(this.ch);
    this.ch = null;
  }
}
