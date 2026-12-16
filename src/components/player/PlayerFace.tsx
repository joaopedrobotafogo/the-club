"use client";
import { useState } from "react";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import type { Appearance, KitDesign } from "@/lib/game/pixel";

/** Foto real (Wikimedia Commons) quando existe; senão o boneco pixel. */
export function PlayerFace({ photo, appearance, kit, size = 48, goalkeeper, rounded = true }: {
  photo?: string | null; appearance?: Appearance | null; kit?: KitDesign | null; size?: number; goalkeeper?: boolean; rounded?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  if (photo && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={photo} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)}
        className={`shrink-0 border-2 border-ink bg-panel2 object-cover object-top ${rounded ? "rounded-md" : ""}`} style={{ width: size, height: size }} />
    );
  }
  return <PixelPlayer appearance={appearance} kit={kit} size={Math.round(size * 0.75)} shadow={false} goalkeeper={goalkeeper} />;
}
