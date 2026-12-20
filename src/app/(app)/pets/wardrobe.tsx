"use client";

import { useState, type ReactNode } from "react";
import { ActionForm } from "@/components/action-form";
import { PetSprite } from "@/components/pet-sprite";
import { ACCESSORIES, type Accessory, type PetColor, type Slot, type Species } from "@/lib/pets";
import { wearAccessories } from "./actions";

const SLOTS: { id: Slot; label: string }[] = [
  { id: "head", label: "Baş" },
  { id: "eyes", label: "Göz" },
  { id: "neck", label: "Boyun" },
  { id: "back", label: "Sırt" },
];

const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

// "Dolap" and fitting room: one accessory per slot. Every piece can be
// tried on the preview; only the ones your points open can be saved
// (the database checks the same).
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
  const saved = Object.fromEntries(
    SLOTS.map((slot) => [
      slot.id,
      worn.find((id) => ACCESSORIES.find((a) => a.id === id)?.slot === slot.id && unlocked.includes(id)) ?? "",
    ]),
  ) as Record<Slot, string>;
  const [choice, setChoice] = useState(saved);
  const chosen = Object.values(choice).filter(Boolean);
  const locked = chosen.map((id) => ACCESSORIES.find((a) => a.id === id)!).filter((a) => !unlocked.includes(a.id));

  const hint = (a: Accessory) => {
    if (a.seasonMonths) return `Dönemlik · ${a.seasonMonths.map((m) => MONTHS[m - 1]).join(", ")} · ayın ilk 3'ü`;
    if (unlocked.includes(a.id)) return `${a.minPoints} puan · açık`;
    return `${a.minPoints} puan · ${a.minPoints - totalPoints} puan daha`;
  };

  return (
    <div className="grid gap-4">
      <div className="sticky top-0 z-10 -mx-5 -mt-1 flex flex-col items-center gap-1 bg-gradient-to-b from-sky-50 to-green-50 px-5 py-3">
        <PetSprite species={species} color={color} accessories={chosen} size={130} happy />
        <p className="text-xs text-slate-500">Senin puanın: {totalPoints}. Hepsini deneyebilirsin, açık olanları giyebilirsin.</p>
      </div>

      {SLOTS.map((slot) => (
        <fieldset key={slot.id}>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">{slot.label}</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            <Tile
              label="Yok"
              checked={choice[slot.id] === ""}
              onPick={() => setChoice({ ...choice, [slot.id]: "" })}
              name={`try_${slot.id}`}
            >
              <PetSprite species={species} color={color} size={44} />
            </Tile>
            {ACCESSORIES.filter((a) => a.slot === slot.id).map((a) => (
              <Tile
                key={a.id}
                label={a.name}
                hint={hint(a)}
                locked={!unlocked.includes(a.id)}
                seasonal={!!a.seasonMonths}
                checked={choice[slot.id] === a.id}
                onPick={() => setChoice({ ...choice, [slot.id]: a.id })}
                name={`try_${slot.id}`}
              >
                <PetSprite species={species} color={color} accessories={[a.id]} size={44} />
              </Tile>
            ))}
          </div>
        </fieldset>
      ))}

      <div className="sticky bottom-0 -mx-5 -mb-5 border-t border-slate-200 bg-white px-5 py-3">
        {locked.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <p className="flex-1 text-amber-800">
              🔒 Şu an deniyorsun: {locked.map((a) => a.name).join(", ")}.{" "}
              {locked.some((a) => a.seasonMonths) ? "Dönemlik parçalar ayın ilk 3'üne ve sezonunda açılır. " : ""}
              Puanın yetmediği için giydiremezsin.
            </p>
            <button
              type="button"
              onClick={() =>
                setChoice(
                  Object.fromEntries(
                    SLOTS.map((s) => [s.id, unlocked.includes(choice[s.id]) ? choice[s.id] : saved[s.id]]),
                  ) as Record<Slot, string>,
                )
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
            >
              Giyebildiklerime dön
            </button>
          </div>
        ) : (
          <ActionForm action={wearAccessories} submitLabel="Giydir" className="flex flex-wrap items-center justify-end gap-2">
            {SLOTS.map((s) => (
              <input key={s.id} type="hidden" name={`slot_${s.id}`} value={choice[s.id]} />
            ))}
          </ActionForm>
        )}
      </div>
    </div>
  );
}

function Tile({
  label, hint, locked = false, seasonal = false, checked, onPick, name, children,
}: {
  label: string; hint?: string; locked?: boolean; seasonal?: boolean; checked: boolean; onPick: () => void; name: string;
  children: ReactNode;
}) {
  return (
    <label
      title={hint}
      className={`relative flex cursor-pointer flex-col items-center gap-0.5 rounded-lg border px-1.5 py-1.5 text-center text-xs ${
        checked
          ? locked
            ? "border-amber-400 bg-amber-50 text-amber-900"
            : "border-brand-500 bg-brand-50 text-brand-700"
          : locked
            ? "border-dashed border-slate-300 text-slate-500 hover:bg-slate-50"
            : "border-slate-200 hover:bg-slate-50"
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onPick} className="sr-only" />
      <span className={locked && !checked ? "opacity-60" : undefined}>{children}</span>
      <span className="font-medium leading-tight">{label}</span>
      {hint && <span className="text-[10px] leading-tight opacity-75">{hint}</span>}
      {(locked || seasonal) && (
        <span className="absolute right-1 top-1 text-[10px]" aria-hidden="true">
          {locked ? "🔒" : "✨"}
        </span>
      )}
    </label>
  );
}
