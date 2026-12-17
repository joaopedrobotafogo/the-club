"use client";
import type { InputHTMLAttributes } from "react";

/** Campo de dinheiro com ponto nos milhares (144.167.000). O valor guardado é só dígitos ("144167000"). */
export function MoneyInput({ value, onChange, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & { value: string; onChange: (digits: string) => void }) {
  const digits = value.replace(/\D/g, "");
  const shown = digits ? Number(digits).toLocaleString("pt-BR") : "";
  return <input {...rest} className={`input input-money ${rest.className ?? ""}`} type="text" inputMode="numeric" autoComplete="off" value={shown}
    onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 12))} />;
}

/** Valor por extenso com pontos: "€ 144.167.000" */
export const full = (v: number, cur: "€" | "R$" = "€") => `${cur} ${Math.round(v).toLocaleString("pt-BR")}`;
