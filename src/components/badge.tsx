import type { ReactNode } from "react";

const TONES = {
  slate: "bg-slate-100 text-slate-700",
  gray: "bg-slate-200 text-slate-600",
  blue: "bg-blue-100 text-blue-800",
  amber: "bg-amber-100 text-amber-800",
  green: "bg-green-100 text-green-800",
  red: "bg-red-100 text-red-800",
};

export type BadgeTone = keyof typeof TONES;

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: BadgeTone }) {
  return <span className={`inline-block max-w-full truncate whitespace-nowrap rounded-full px-2 py-0.5 align-middle text-xs ${TONES[tone]}`}>{children}</span>;
}
