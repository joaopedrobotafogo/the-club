import type { Appearance, KitDesign } from "./pixel";
import type { CrestDesign } from "./crest";
import type { Attrs, Position } from "./attributes";

export type World = { id: string; name: string; settings: Record<string, number>; current_season_id: string | null; game_date: string | null };
export type Season = { id: string; number: number; year: number; status: "pre" | "andamento" | "encerrada" };
export type Division = { id: string; code: "A" | "B" | "C" | "D"; tier: number; name: string; base_budget: number };

/** estilo do estádio na partida jogada (vale o do time da casa) */
export type StadiumStyle = "padrao" | "olimpico" | "argentino";

export type Club = {
  id: string; world_id: string; division_id: string | null; status: string; kind: "real" | "usuario";
  name: string; short_name: string; tag: string; city: string | null; state: string | null; country: string;
  founded_year: number | null; stadium: string | null; nickname: string | null;
  colors: { primary: string; secondary: string; accent?: string; pattern?: string; shorts?: string; socks?: string };
  history: string | null; philosophy: string | null; crest_path: string | null; crest_url: string | null; crest_version: number; training_focus?: string | null;
  crest_design: CrestDesign | null; budget: number; fans: number; reputation: number; morale: number;
  formation: string; play_style: string; created_by: string | null; created_at: string;
  match_roles?: Record<string, unknown> | null; season_goal?: { pos: number; label: string } | null;
  sponsor?: { name: string; per_round: number; color?: string } | null; hype?: number; cheap_tickets?: boolean; stadium_style?: StadiumStyle;
};

export type Player = {
  id: string; world_id: string; user_id: string | null; club_id: string | null;
  first_name: string; last_name: string; nickname: string; age: number; nationality: string;
  shirt_number: number | null; foot: "D" | "E" | "A"; height_cm: number; weight_kg: number;
  position: Position; specialization: string | null; personality: string; appearance: Appearance; attrs: Attrs;
  overall: number; level: number; xp: number; attr_points: number; craque_points?: number; craque_attrs?: Partial<Record<string, number>>; condition: number; morale: number;
  popularity: number; respect: number; prestige: number; market_value: number; injured_until: string | null; yellow_acc?: number; suspended_games?: number; learned_positions?: string[] | null;
  is_coach: boolean; created_at: string;
  career?: "jogador" | "treinador"; money?: number; wardrobe?: Record<string, string> | null;
  photo_url: string | null; wiki_title: string | null; birth_date: string | null; is_real: boolean;
};

export type Coach = {
  id: string; club_id: string | null; is_ai: boolean; player_id: string | null; name: string; age: number;
  nationality: string; appearance: Appearance; personality: string; philosophy: string | null;
  preferred_formation: string; reputation: number; experience: number; status: string;
};

export type ClubRole = { id: string; club_id: string; role: string; player_id: string | null; coach_id: string | null; started_at: string };
export type Kit = { club_id: string; kind: "titular" | "reserva" | "terceiro" | "goleiro"; design: KitDesign };
