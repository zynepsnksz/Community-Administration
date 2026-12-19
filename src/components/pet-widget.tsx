"use client";

import Link from "next/link";
import { startTransition, useEffect, useRef, useState } from "react";
import { carePet } from "@/app/(app)/pets/actions";
import { PetSprite } from "@/components/pet-sprite";
import { happiness, moodLabel, type PetColor, type Species } from "@/lib/pets";

export type SidebarPet = {
  species: Species;
  color: PetColor;
  name: string;
  accessories: string[]; // only what it may wear now
  fedAt: string | null;
  playedAt: string | null;
};

const PET_W = 52;
const TICK_MS = 60;

type Mode = "idle" | "walk" | "chase" | "toFood" | "eat" | "happy";
type Scene = {
  x: number;
  facing: "left" | "right";
  mode: Mode;
  target: number;
  until: number;
  ball: { x: number; key: number } | null;
  bowl: number | null;
  hearts: number;
};

// The pet at the bottom of the left menu: it wanders, runs after a thrown
// ball, eats from its bowl and shows hearts when clicked. Care is saved
// (pet_care) only to keep it happy; it gives no points.
export function PetWidget({ pet, wide }: { pet: SidebarPet | null; wide: boolean }) {
  if (!pet) {
    return wide ? (
      <Link
        href="/pets"
        className="mx-2 mb-1 flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 hover:border-brand-400 hover:text-brand-700"
      >
        <span aria-hidden="true">🐾</span>
        Sanal hayvanını seç
      </Link>
    ) : (
      <Link href="/pets" title="Sanal hayvanını seç" className="mx-auto mb-1 block w-fit rounded-lg px-2 py-1 hover:bg-slate-100">
        🐾
      </Link>
    );
  }
  if (!wide) {
    return (
      <Link href="/pets" title={`${pet.name} · Hayvan Bahçesi`} className="mx-auto mb-1 block w-fit rounded-lg p-1 hover:bg-slate-100">
        <PetSprite species={pet.species} color={pet.color} accessories={pet.accessories} size={36} title={pet.name} />
      </Link>
    );
  }
  return <PetScene pet={pet} />;
}

function PetScene({ pet }: { pet: SidebarPet }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(200);
  const [fedAt, setFedAt] = useState(pet.fedAt);
  const [playedAt, setPlayedAt] = useState(pet.playedAt);
  const [now, setNow] = useState(() => Date.now());
  const [s, setS] = useState<Scene>({
    x: 20, facing: "right", mode: "idle", target: 20, until: 0, ball: null, bowl: null, hearts: 0,
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth || 200);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const save = (kind: "feed" | "play") => {
    const at = new Date().toISOString();
    if (kind === "feed") setFedAt(at);
    else setPlayedAt(at);
    startTransition(() => {
      void carePet(kind);
    });
  };

  // One step of the little world.
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      setS((prev) => {
        const max = Math.max(0, width - PET_W);
        const step = (speed: number) => {
          const dx = prev.target - prev.x;
          if (Math.abs(dx) <= speed) return { ...prev, x: prev.target, arrived: true };
          return { ...prev, x: prev.x + Math.sign(dx) * speed, facing: dx > 0 ? ("right" as const) : ("left" as const), arrived: false };
        };
        switch (prev.mode) {
          case "idle":
            if (t < prev.until) return prev;
            return { ...prev, mode: "walk", target: Math.round(Math.random() * max) };
          case "walk": {
            const n = step(1.1);
            return n.arrived ? { ...n, mode: "idle", until: t + 1500 + Math.random() * 3500 } : n;
          }
          case "chase": {
            const n = step(2.6);
            if (!n.arrived) return n;
            return { ...n, mode: "happy", ball: null, hearts: prev.hearts + 1, until: t + 1800 };
          }
          case "toFood": {
            const n = step(1.8);
            if (!n.arrived) return n;
            return { ...n, facing: (prev.bowl ?? 0) > n.x ? "right" : "left", mode: "eat", until: t + 2800 };
          }
          case "eat":
            if (t < prev.until) return prev;
            return { ...prev, bowl: null, mode: "happy", hearts: prev.hearts + 1, until: t + 1500 };
          case "happy":
            return t < prev.until ? prev : { ...prev, mode: "idle", until: t + 1200 };
        }
      });
    }, TICK_MS);
    return () => clearInterval(id);
  }, [width]);

  // Save care when the pet finishes eating or catches the ball.
  const lastMode = useRef<Mode>("idle");
  useEffect(() => {
    if (s.mode === "happy" && lastMode.current === "chase") save("play");
    if (s.mode === "happy" && lastMode.current === "eat") save("feed");
    lastMode.current = s.mode;
  }, [s.mode]);

  const busy = s.mode === "chase" || s.mode === "toFood" || s.mode === "eat";

  function throwBall() {
    if (busy) return;
    const max = Math.max(0, width - PET_W);
    // Throw it to the far side from the pet.
    const landing = s.x > max / 2 ? Math.random() * max * 0.3 : max * 0.7 + Math.random() * max * 0.3;
    const ballX = Math.round(landing + PET_W / 2 - 5);
    setS((p) => ({ ...p, ball: { x: ballX, key: Date.now() }, mode: "chase", target: Math.round(landing) }));
  }

  function feed() {
    if (busy) return;
    const max = Math.max(0, width - PET_W);
    const onRight = s.x < max / 2;
    const bowl = onRight ? width - 20 : 4;
    // Stand so the mouth is over the bowl.
    const target = onRight ? Math.min(max, bowl - PET_W + 10) : Math.max(0, bowl + 6);
    setS((p) => ({ ...p, bowl, mode: "toFood", target }));
  }

  function pet_() {
    setS((p) => (p.mode === "idle" || p.mode === "walk" ? { ...p, mode: "happy", hearts: p.hearts + 1, until: Date.now() + 1500 } : p));
  }

  const mood = happiness(fedAt, playedAt, new Date(now));
  const hungry = mood < 45 && (s.mode === "idle" || s.mode === "walk");

  return (
    <div className="mx-2 mb-1 rounded-xl border border-slate-200 bg-gradient-to-b from-sky-50 to-white">
      <div ref={box} className="relative h-[70px] overflow-hidden rounded-t-xl">
        {/* grass */}
        <div className="absolute inset-x-0 bottom-0 h-3 bg-gradient-to-t from-green-200 to-green-100" />
        {s.bowl !== null && (
          <svg viewBox="0 0 16 10" width="16" height="10" className="absolute bottom-1.5" style={{ left: s.bowl }} aria-hidden="true">
            <path d="M1 3 H15 L13 9 H3 Z" fill="#C7000B" />
            {s.mode !== "happy" && <ellipse cx="8" cy="3" rx="6" ry="1.6" fill="#A16207" />}
          </svg>
        )}
        {s.ball && (
          <span
            key={s.ball.key}
            className="pet-ball absolute bottom-1.5 h-2.5 w-2.5 rounded-full bg-lime-400 ring-1 ring-lime-600"
            style={{ left: s.ball.x }}
            aria-hidden="true"
          />
        )}
        <button
          type="button"
          onClick={pet_}
          title={`${pet.name}: sev`}
          aria-label={`${pet.name}'i sev`}
          className="absolute bottom-0.5 cursor-pointer"
          style={{ left: s.x, width: PET_W }}
        >
          <PetSprite
            species={pet.species}
            color={pet.color}
            accessories={pet.accessories}
            size={PET_W}
            walking={s.mode === "walk" || s.mode === "chase" || s.mode === "toFood"}
            eating={s.mode === "eat"}
            happy={s.mode === "happy"}
            facing={s.facing}
            title={pet.name}
          />
        </button>
        {s.mode === "happy" && (
          <span key={s.hearts} className="pet-heart pointer-events-none absolute text-xs" style={{ left: s.x + PET_W / 2 - 4, bottom: 44 }} aria-hidden="true">
            ❤️
          </span>
        )}
        {hungry && (
          <span className="pointer-events-none absolute rounded-full bg-white px-1 text-[10px] shadow-sm ring-1 ring-slate-200" style={{ left: Math.min(s.x + PET_W - 6, width - 22), bottom: 46 }} aria-hidden="true">
            🍖
          </span>
        )}
      </div>
      <div className="flex items-center gap-1 border-t border-slate-100 px-2 py-1.5 text-xs">
        <Link href="/pets" className="min-w-0 flex-1 truncate font-medium text-slate-700 hover:text-brand-700" title={`${moodLabel(mood)} · Hayvan Bahçesi`}>
          {pet.name}
          <span className="ml-1 font-normal text-slate-400">· {moodLabel(mood).toLocaleLowerCase("tr-TR")}</span>
        </Link>
        <button type="button" onClick={feed} disabled={busy} title="Besle" aria-label="Besle" className="rounded-md px-1.5 py-0.5 hover:bg-slate-100 disabled:opacity-40">
          🍖
        </button>
        <button type="button" onClick={throwBall} disabled={busy} title="Top at" aria-label="Top at" className="rounded-md px-1.5 py-0.5 hover:bg-slate-100 disabled:opacity-40">
          🎾
        </button>
      </div>
      <style>{`
        .pet-ball{animation:pet-ball-arc .7s ease-out}
        @keyframes pet-ball-arc{0%{transform:translateY(0)}35%{transform:translateY(-34px)}70%{transform:translateY(0)}85%{transform:translateY(-8px)}100%{transform:translateY(0)}}
        .pet-heart{animation:pet-heart 1.4s ease-out forwards}
        @keyframes pet-heart{from{opacity:1;transform:translateY(0)}to{opacity:0;transform:translateY(-18px)}}
        @media (prefers-reduced-motion: reduce){.pet-ball,.pet-heart{animation:none}}
      `}</style>
    </div>
  );
}
