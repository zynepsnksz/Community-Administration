"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { PetSprite } from "@/components/pet-sprite";
import { ACCESSORIES, type PetColor, type Slot, type Species } from "@/lib/pets";
import { wearAccessories } from "./actions";

const SLOTS: { id: Slot; label: string }[] = [
  { id: "head", label: "Baş" },
  { id: "eyes", label: "Göz" },
  { id: "neck", label: "Boyun" },
  { id: "back", label: "Sırt" },
];

const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

// "Dolap": one accessory per slot. Locked ones show what opens them.
export function Wardrobe({
  species,
  color,
  worn,
  unlocked,
  totalPoints,
}: {
  species: Species;
  color: PetColor;
  worn: string[];
  unlocked: string[];
  totalPoints: number;
}) {
  const initial = Object.fromEntries(
    SLOTS.map((slot) => [slot.id, worn.find((id) => ACCESSORIES.find((a) => a.id === id)?.slot === slot.id && unlocked.includes(id)) ?? ""]),
  ) as Record<Slot, string>;
  const [choice, setChoice] = useState(initial);
  const preview = Object.values(choice).filter(Boolean);

  return (
    <ActionForm action={wearAccessories} submitLabel="Giydir" className="grid gap-4">
      <div className="flex justify-center rounded-xl bg-gradient-to-b from-sky-50 to-green-50 py-3">
        <PetSprite species={species} color={color} accessories={preview} size={120} happy />
      </div>
      {SLOTS.map((slot) => {
        const items = ACCESSORIES.filter((a) => a.slot === slot.id);
        return (
          <fieldset key={slot.id}>
            <legend className="mb-1 text-sm text-slate-600">{slot.label}</legend>
            <div className="flex flex-wrap gap-2">
              <Choice slot={slot.id} value="" label="Yok" checked={choice[slot.id] === ""} onPick={() => setChoice({ ...choice, [slot.id]: "" })} />
              {items.map((a) => {
                const open = unlocked.includes(a.id);
                const hint = a.seasonMonths
                  ? `Dönemlik (${a.seasonMonths.map((m) => MONTHS[m - 1]).join(", ")}) · ayın ilk 3'üne`
                  : open
                    ? `${a.minPoints} puan`
                    : `${a.minPoints - totalPoints} puan daha`;
                return (
                  <Choice
                    key={a.id}
                    slot={slot.id}
                    value={a.id}
                    label={a.name}
                    hint={hint}
                    disabled={!open}
                    checked={choice[slot.id] === a.id}
                    onPick={() => setChoice({ ...choice, [slot.id]: a.id })}
                    seasonal={!!a.seasonMonths}
                  />
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </ActionForm>
  );
}

function Choice({
  slot, value, label, hint, disabled = false, checked, onPick, seasonal = false,
}: {
  slot: Slot; value: string; label: string; hint?: string; disabled?: boolean; checked: boolean; onPick: () => void; seasonal?: boolean;
}) {
  return (
    <label
      title={hint}
      className={`flex flex-col rounded-lg border px-2.5 py-1.5 text-xs ${
        disabled
          ? "cursor-not-allowed border-dashed border-slate-200 text-slate-400"
          : checked
            ? "cursor-pointer border-brand-500 bg-brand-50 text-brand-700"
            : "cursor-pointer border-slate-200 hover:bg-slate-50"
      }`}
    >
      <input type="radio" name={`slot_${slot}`} value={value} checked={checked} disabled={disabled} onChange={onPick} className="sr-only" />
      <span className="font-medium">
        {disabled ? "🔒 " : seasonal ? "✨ " : ""}
        {label}
      </span>
      {hint && <span className="text-[11px] opacity-80">{hint}</span>}
    </label>
  );
}
