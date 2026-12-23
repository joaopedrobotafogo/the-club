// Salário no calendário do jogo: 40% no dia 20 (adiantamento) e 60% no dia 5 do mês seguinte (saldo). Mesma conta do banco: salary_part.
export type Folha = {
  id: string; part: "adiantamento" | "saldo"; ref_month: string; due_on: string; paid_on: string | null;
  total: number; people: number; mine: number | null; items: { name: string; human: boolean; amount: number }[] | null;
};
export type FolhaView = {
  today: string; is_president: boolean; president: string | null; budget: number; payroll: number; claimed: boolean; my_late: number; bills: Folha[];
};
export const NOME_PARTE: Record<Folha["part"], string> = { adiantamento: "Adiantamento (40%)", saldo: "Saldo (60%)" };
export const adiantamento = (salario: number) => Math.floor((salario * 40) / 100);
export const diaMes = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** dias de atraso (negativo = ainda não venceu) */
export const diasDeAtraso = (vence: string, hoje: string) => Math.round((Date.parse(hoje) - Date.parse(vence)) / 86400000);
