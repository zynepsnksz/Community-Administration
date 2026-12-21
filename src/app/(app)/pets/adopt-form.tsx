"use client";

import { useState } from "react";
import { ActionForm, inputClass } from "@/components/action-form";
import { PetSprite } from "@/components/pet-sprite";
import { COLORS, SPECIES, type PetColor, type Species } from "@/lib/pets";
import { adoptPet } from "./actions";

const DEFAULT_COLOR: Record<Species, PetColor> = {
  cat: "gray", dog: "brown", rabbit: "white", fox: "orange", penguin: "black", canary: "yellow", owl: "brown", octopus: "orange",
};

// Pick (or change) your pet: species, colour and name, with a live preview.
export function AdoptForm({
  current,
}: {
  current: { species: Species; color: PetColor; name: string; accessories: string[] } | null;
}) {
  const [species, setSpecies] = useState<Species>(current?.species ?? "cat");
  const [color, setColor] = useState<PetColor>(current?.color ?? "gray");

  return (
    <ActionForm action={adoptPet} submitLabel={current ? "Kaydet" : "Sahiplen"} className="grid gap-4">
      <div className="flex justify-center rounded-xl bg-gradient-to-b from-sky-50 to-green-50 py-3">
        <PetSprite species={species} color={color} accessories={current?.accessories ?? []} size={120} walking happy />
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm text-slate-600">Tür</legend>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {SPECIES.map((s) => (
            <label
              key={s.id}
              className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-1.5 text-xs ${
                species === s.id ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 hover:bg-slate-50"
              }`}
            >
              <input
                type="radio"
                name="species"
                value={s.id}
                checked={species === s.id}
                onChange={() => {
                  setSpecies(s.id);
                  if (!current) setColor(DEFAULT_COLOR[s.id]);
                }}
                className="sr-only"
              />
              <PetSprite species={s.id} color={species === s.id ? color : DEFAULT_COLOR[s.id]} size={44} />
              {s.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-sm text-slate-600">Renk</legend>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => (
            <label key={c.id} title={c.label} className="cursor-pointer">
              <input type="radio" name="color" value={c.id} checked={color === c.id} onChange={() => setColor(c.id)} className="peer sr-only" />
              <span
                className="block h-7 w-7 rounded-full ring-1 ring-slate-300 peer-checked:ring-2 peer-checked:ring-brand-600 peer-checked:ring-offset-2 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400"
                style={{ background: `linear-gradient(135deg, ${c.fur} 60%, ${c.shade} 60%)` }}
              />
              <span className="sr-only">{c.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="grid gap-1 text-sm">
        <span className="text-slate-600">Adı</span>
        <input name="name" required maxLength={20} defaultValue={current?.name ?? ""} placeholder="ör. Pamuk" className={inputClass} />
      </label>
    </ActionForm>
  );
}
