"use client";
import { useLive } from "@/components/layout/GameProvider";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { timeOfDay, type TimeOfDay } from "./gfx";
import type { Levels } from "./ct";

export const LEVELS0: Levels = { academia: 1, ala_medica: 1, vestiario: 1, diretoria: 1, imprensa: 1 };

/** níveis das áreas do CT (club_facilities) + hora do dia em São Paulo */
export function useFacilities(clubId: string | null | undefined) {
  const [levels, setLevels] = useState<Levels>(LEVELS0);
  const [tick, setTick] = useState(0);
  const live = useLive("clube");   // obra concluída aparece pra todo o clube
  useEffect(() => {
    if (!clubId) return;
    supabase().from("club_facilities").select("area, level").eq("club_id", clubId).then(({ data }) => {
      if (!data) return;
      const l = { ...LEVELS0 };
      for (const r of data as { area: keyof Levels; level: number }[]) l[r.area] = r.level;
      setLevels(l);
    });
  }, [clubId, tick, live]);
  return { levels, reload: () => setTick((t) => t + 1) };
}

export function useTod(): TimeOfDay {
  const [tod, setTod] = useState<TimeOfDay>("dia");
  useEffect(() => { void Promise.resolve().then(() => setTod(timeOfDay())); const id = setInterval(() => setTod(timeOfDay()), 60000); return () => clearInterval(id); }, []);
  return tod;
}

export const clubColors = (c: { colors?: { primary: string; secondary: string } } | null | undefined) =>
  ({ p: c?.colors?.primary ?? "#c8102e", s: c?.colors?.secondary ?? "#ffffff" });
