import { COLORS, type PetColor, type Species } from "@/lib/pets";

// Original pet drawings for the sidebar and "Hayvan Bahçesi": simple shapes
// on a 64×56 grid, side view facing right. Accessories sit on fixed anchor
// points of each species. No hooks, so it renders on the server too.

type Point = [number, number];
type Anchors = { head: Point; eyes: Point; neck: Point; back: Point };

const ANCHORS: Record<Species, Anchors> = {
  cat: { head: [45, 17], eyes: [48.5, 25], neck: [40, 32], back: [27, 27] },
  dog: { head: [45, 17], eyes: [48.5, 25], neck: [40, 32], back: [27, 27] },
  fox: { head: [45, 17], eyes: [48.5, 25], neck: [40, 32], back: [27, 27] },
  rabbit: { head: [42, 19], eyes: [45.5, 26], neck: [37, 33], back: [27, 29] },
  penguin: { head: [34, 14.5], eyes: [38.5, 21], neck: [34, 28], back: [17, 21] },
  canary: { head: [40, 16.5], eyes: [42.8, 23], neck: [36.5, 31], back: [25, 28] },
  owl: { head: [34, 15.5], eyes: [39.5, 25], neck: [34.5, 32.5], back: [22, 27] },
  octopus: { head: [32, 9.5], eyes: [37.5, 23], neck: [32, 32.5], back: [21, 20] },
};

// Drawn behind the body; everything else in front.
const BEHIND = new Set(["wings", "heartballoon"]);

const CSS = `
.pet-leg-a{animation:pet-step .36s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:top}
.pet-leg-b{animation:pet-step .36s ease-in-out infinite alternate-reverse;transform-box:fill-box;transform-origin:top}
.pet-still .pet-leg-a,.pet-still .pet-leg-b{animation:none}
.pet-tail{animation:pet-sway 1.6s ease-in-out infinite;transform-box:fill-box;transform-origin:right bottom}
.pet-wag .pet-tail{animation-duration:.28s}
.pet-eye{animation:pet-blink 4s infinite;transform-box:fill-box;transform-origin:center}
.pet-waddle{animation:pet-waddle .5s ease-in-out infinite alternate;transform-origin:32px 52px}
.pet-still .pet-waddle{animation:none}
.pet-eat .pet-head{transform:rotate(18deg);transform-box:view-box;transform-origin:40px 30px;animation:pet-chew .4s ease-in-out infinite alternate}
.pet-hop{animation:pet-hop .5s ease-out infinite}
@keyframes pet-step{from{transform:rotate(-14deg)}to{transform:rotate(14deg)}}
@keyframes pet-sway{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(8deg)}}
@keyframes pet-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
@keyframes pet-waddle{from{transform:rotate(-5deg)}to{transform:rotate(5deg)}}
@keyframes pet-chew{from{transform:rotate(16deg)}to{transform:rotate(24deg)}}
@keyframes pet-hop{0%,100%{transform:translateY(0)}40%{transform:translateY(-6px)}}
@media (prefers-reduced-motion: reduce){.pet-leg-a,.pet-leg-b,.pet-tail,.pet-waddle,.pet-hop,.pet-eye{animation:none!important}}
`;

const INK = "#2B2B33";
const PINK = "#F4A7B9";

export function PetSprite({
  species,
  color,
  accessories = [],
  size = 64,
  walking = false,
  eating = false,
  happy = false,
  facing = "right",
  title,
}: {
  species: Species;
  color: PetColor;
  accessories?: string[];
  size?: number;
  walking?: boolean;
  eating?: boolean;
  happy?: boolean;
  facing?: "left" | "right";
  title?: string;
}) {
  const palette = COLORS.find((c) => c.id === color) ?? COLORS[0];
  const a = ANCHORS[species];
  const classes = [walking ? "" : "pet-still", happy ? "pet-wag" : "", eating ? "pet-eat" : ""].join(" ");

  return (
    <svg
      viewBox="0 0 64 56"
      width={size}
      height={(size * 56) / 64}
      role="img"
      aria-label={title ?? "Sanal hayvan"}
      className={classes}
      style={{ overflow: "visible" }}
    >
      <style>{CSS}</style>
      <ellipse cx="32" cy="53" rx="18" ry="2.2" fill="#0F172A" opacity=".12" />
      <g transform={facing === "left" ? "translate(64 0) scale(-1 1)" : undefined}>
        <g className={happy ? "pet-hop" : undefined}>
          {accessories.filter((id) => BEHIND.has(id)).map((id) => (
            <AccessoryShape key={id} id={id} anchors={a} front={species === "owl" || species === "octopus"} />
          ))}
          <Body species={species} fur={palette.fur} shade={palette.shade} />
          {accessories.filter((id) => !BEHIND.has(id)).map((id) => (
            <AccessoryShape key={id} id={id} anchors={a} front={species === "owl" || species === "octopus"} />
          ))}
        </g>
      </g>
    </svg>
  );
}

function Body({ species, fur, shade }: { species: Species; fur: string; shade: string }) {
  if (species === "penguin") return <Penguin fur={fur} shade={shade} />;
  if (species === "rabbit") return <Rabbit fur={fur} shade={shade} />;
  if (species === "canary") return <Canary fur={fur} shade={shade} />;
  if (species === "owl") return <Owl fur={fur} shade={shade} />;
  if (species === "octopus") return <Octopus fur={fur} shade={shade} />;
  return <Quadruped species={species} fur={fur} shade={shade} />;
}

function Quadruped({ species, fur, shade }: { species: "cat" | "dog" | "fox"; fur: string; shade: string }) {
  const light = "#FBF7F0";
  return (
    <g>
      {/* Tail */}
      {species === "cat" && (
        <path className="pet-tail" d="M15 34 C 6 31, 5 19, 11 14" stroke={fur} strokeWidth="4" fill="none" strokeLinecap="round" />
      )}
      {species === "dog" && (
        <path className="pet-tail" d="M14 32 Q 7 27 9 20" stroke={shade} strokeWidth="3.6" fill="none" strokeLinecap="round" />
      )}
      {species === "fox" && (
        <g className="pet-tail">
          <path d="M15 35 C 3 38, -1 24, 7 17 C 11 23, 15 28, 15 35 Z" fill={fur} />
          <path d="M7 17 C 4.5 20, 4.5 23, 6 25 C 8 22, 9 20, 7 17 Z" fill={light} />
        </g>
      )}

      {/* Back legs, body, front legs */}
      <rect className="pet-leg-a" x="17" y="40" width="4.2" height="11" rx="2" fill={shade} />
      <rect className="pet-leg-b" x="23" y="40" width="4.2" height="11" rx="2" fill={fur} />
      <ellipse cx="28" cy="36" rx="15" ry="9" fill={fur} />
      {species === "fox" && <ellipse cx="38" cy="38" rx="5" ry="5" fill={light} />}
      <rect className="pet-leg-b" x="33" y="40" width="4.2" height="11" rx="2" fill={shade} />
      <rect className="pet-leg-a" x="39" y="40" width="4.2" height="11" rx="2" fill={fur} />

      {/* Head */}
      <g className="pet-head">
        {species === "cat" && (
          <>
            <polygon points="37.5,21 40,10.5 45,17" fill={fur} />
            <polygon points="45,17 50,10.5 52.5,21" fill={fur} />
            <polygon points="40,18 40.8,13.5 43,17" fill={PINK} />
            <polygon points="47.5,17 49.6,13.5 50.5,18" fill={PINK} />
          </>
        )}
        {species === "fox" && (
          <>
            <polygon points="37.5,21 39.5,8.5 45.5,17" fill={fur} />
            <polygon points="44.5,17 50.5,8.5 52.5,21" fill={fur} />
            <polygon points="38.8,13 39.5,8.5 41.6,11.5" fill={INK} />
            <polygon points="48.8,11.5 50.5,8.5 51,13" fill={INK} />
          </>
        )}
        <circle cx="45" cy="26" r="9" fill={fur} />
        {species === "dog" && (
          <ellipse cx="40" cy="25" rx="3.6" ry="7.5" fill={shade} transform="rotate(18 40 25)" />
        )}
        {species === "fox" && <path d="M47 27 L57.5 29 L50 33.5 Z" fill={light} />}
        {species === "dog" && <ellipse cx="52.5" cy="29.5" rx="4.6" ry="3.4" fill={light} />}
        {species === "cat" && <ellipse cx="51" cy="29.5" rx="3.4" ry="2.4" fill={light} />}
        <ellipse className="pet-eye" cx="48.5" cy="25" rx="1.5" ry="1.9" fill={INK} />
        <circle cx="49" cy="24.3" r=".5" fill="#fff" />
        <circle cx={species === "fox" ? 57.3 : species === "dog" ? 56.4 : 54.3} cy={species === "fox" ? 29 : 28.4} r="1.3" fill={INK} />
        {species === "cat" && (
          <g stroke={INK} strokeWidth=".45" strokeLinecap="round" opacity=".6">
            <line x1="52" y1="30" x2="58" y2="29" />
            <line x1="52" y1="31" x2="58" y2="32" />
          </g>
        )}
        <circle cx="47" cy="30" r="1.6" fill={PINK} opacity=".55" />
      </g>
    </g>
  );
}

function Rabbit({ fur, shade }: { fur: string; shade: string }) {
  return (
    <g>
      <circle cx="15.5" cy="35" r="4.2" fill="#FFFFFF" stroke={shade} strokeWidth=".5" />
      <ellipse className="pet-leg-a" cx="22" cy="48.5" rx="6.5" ry="3.2" fill={shade} />
      <ellipse cx="27" cy="38" rx="13" ry="10" fill={fur} />
      <rect className="pet-leg-b" x="34" y="41" width="4" height="10" rx="2" fill={fur} />
      <g className="pet-head">
        <ellipse cx="37.5" cy="12.5" rx="2.9" ry="9" fill={fur} transform="rotate(-12 37.5 12.5)" />
        <ellipse cx="37.5" cy="12.5" rx="1.3" ry="6.5" fill={PINK} transform="rotate(-12 37.5 12.5)" />
        <ellipse cx="43" cy="12" rx="2.9" ry="9" fill={fur} transform="rotate(10 43 12)" />
        <ellipse cx="43" cy="12" rx="1.3" ry="6.5" fill={PINK} transform="rotate(10 43 12)" />
        <circle cx="42" cy="27" r="8.5" fill={fur} />
        <ellipse className="pet-eye" cx="45.5" cy="26" rx="1.5" ry="1.9" fill={INK} />
        <circle cx="46" cy="25.3" r=".5" fill="#fff" />
        <ellipse cx="50.2" cy="29" rx="1.2" ry=".9" fill={PINK} />
        <circle cx="44.5" cy="30.5" r="1.6" fill={PINK} opacity=".55" />
      </g>
    </g>
  );
}

function Penguin({ fur, shade }: { fur: string; shade: string }) {
  const beak = "#F59E0B";
  return (
    <g className="pet-waddle">
      <ellipse className="pet-leg-a" cx="28.5" cy="51" rx="4.2" ry="2" fill={beak} />
      <ellipse className="pet-leg-b" cx="37" cy="51" rx="4.2" ry="2" fill={beak} />
      <ellipse cx="32" cy="32" rx="13" ry="18" fill={fur} />
      <ellipse cx="35" cy="35" rx="8.5" ry="13.5" fill="#FBFBF8" />
      <ellipse cx="25.5" cy="34" rx="3.8" ry="9.5" fill={shade} transform="rotate(14 25.5 34)" />
      <g className="pet-head">
        <ellipse className="pet-eye" cx="38.5" cy="21" rx="1.5" ry="1.9" fill={INK} />
        <circle cx="39" cy="20.3" r=".5" fill="#fff" />
        <polygon points="43,21.5 50.5,24 43,26.2" fill={beak} />
        <circle cx="39" cy="26" r="1.5" fill={PINK} opacity=".55" />
      </g>
    </g>
  );
}

function Canary({ fur, shade }: { fur: string; shade: string }) {
  const beak = "#F59E0B";
  return (
    <g>
      {/* tail feathers */}
      <path className="pet-tail" d="M19 37 L 6 39 L 8 42 L 5 44 L 19 42 Z" fill={shade} />
      {/* legs */}
      <g stroke={beak} strokeWidth="1.3" strokeLinecap="round" fill="none">
        <path className="pet-leg-a" d="M28 44 L 27.5 51 M 26 51 H 30" />
        <path className="pet-leg-b" d="M33 44 L 33.5 51 M 32 51 H 36" />
      </g>
      <ellipse cx="29" cy="36" rx="12.5" ry="10" fill={fur} />
      <ellipse cx="33" cy="40" rx="7" ry="5" fill="#FFFFFF" opacity=".35" />
      {/* wing */}
      <path d="M20 33 C 24 28, 32 29, 34 35 C 31 39, 24 40, 20 33 Z" fill={shade} />
      <path d="M23 34.5 C 26 33, 29 33.5, 31 35.5" stroke={fur} strokeWidth=".8" fill="none" opacity=".8" />
      <g className="pet-head">
        <path d="M38 17 C 37 13.5, 39 12.5, 40 15.5 C 40.5 12, 42.5 12.5, 41.5 16.5" fill={fur} stroke={shade} strokeWidth=".6" />
        <circle cx="40" cy="24" r="8" fill={fur} />
        <ellipse className="pet-eye" cx="42.8" cy="23" rx="1.4" ry="1.8" fill={INK} />
        <circle cx="43.3" cy="22.3" r=".5" fill="#fff" />
        <path d="M46.8 22.6 L 52 24.6 L 46.8 26.6 Z" fill={beak} />
        <path d="M46.8 24.6 L 51 24.6" stroke="#B45309" strokeWidth=".5" />
        <circle cx="42" cy="27.3" r="1.6" fill={PINK} opacity=".6" />
      </g>
    </g>
  );
}

function Owl({ fur, shade }: { fur: string; shade: string }) {
  const beak = "#F59E0B";
  const belly = "#FFF4DD";
  return (
    <g className="pet-waddle">
      {/* tail and feet */}
      <path className="pet-tail" d="M22 44 L 15 49 L 21 48 L 19 51 L 26 46 Z" fill={shade} />
      <g fill={beak}>
        <ellipse className="pet-leg-a" cx="29.5" cy="50.6" rx="3.2" ry="1.6" />
        <ellipse className="pet-leg-b" cx="37.5" cy="50.6" rx="3.2" ry="1.6" />
      </g>
      {/* body with ear tufts */}
      <path d="M22.5 18 L 24 9.5 L 29.5 15.5 Z" fill={shade} />
      <path d="M45.5 18 L 46 9.5 L 39.5 15.5 Z" fill={shade} />
      <ellipse cx="34" cy="33" rx="13.5" ry="17" fill={fur} />
      <ellipse cx="35" cy="39" rx="8.5" ry="10" fill={belly} />
      {[[31.5, 36], [36, 35.5], [33.5, 40], [38, 40], [35, 44.5]].map(([x, y]) => (
        <path key={`${x}${y}`} d={`M${x - 1.6} ${y} q 1.6 1.6 3.2 0`} stroke={shade} strokeWidth=".7" fill="none" opacity=".7" />
      ))}
      {/* wings */}
      <ellipse cx="22.5" cy="35" rx="4" ry="10" fill={shade} transform="rotate(10 22.5 35)" />
      <ellipse cx="46" cy="35" rx="3" ry="9" fill={shade} transform="rotate(-10 46 35)" opacity=".9" />
      {/* face: big eyes */}
      <g className="pet-head">
        <ellipse cx="34.5" cy="24.5" rx="11" ry="8" fill={belly} opacity=".55" />
        <circle cx="29.5" cy="24.5" r="5" fill="#FFFFFF" stroke={shade} strokeWidth=".8" />
        <circle cx="39.5" cy="24.5" r="5" fill="#FFFFFF" stroke={shade} strokeWidth=".8" />
        <ellipse className="pet-eye" cx="30.3" cy="25" rx="2.7" ry="2.9" fill={INK} />
        <ellipse className="pet-eye" cx="40.3" cy="25" rx="2.7" ry="2.9" fill={INK} />
        <circle cx="31.2" cy="23.8" r="1" fill="#fff" />
        <circle cx="41.2" cy="23.8" r="1" fill="#fff" />
        <circle cx="29.6" cy="26.2" r=".45" fill="#fff" />
        <circle cx="39.6" cy="26.2" r=".45" fill="#fff" />
        <path d="M33.3 27.5 L 36.7 27.5 L 35 31 Z" fill={beak} />
        <circle cx="26.5" cy="30.2" r="1.6" fill={PINK} opacity=".55" />
        <circle cx="43" cy="30.2" r="1.6" fill={PINK} opacity=".55" />
      </g>
    </g>
  );
}

function Octopus({ fur, shade }: { fur: string; shade: string }) {
  const arms = [
    "M21 29 C 15 36, 23 42, 15 49",
    "M26 31 C 23 40, 29 44, 24 51",
    "M32 32 C 32 40, 35 45, 32 51",
    "M38 31 C 41 40, 35 44, 40 51",
    "M43 29 C 49 36, 41 42, 49 49",
  ];
  return (
    <g>
      {/* arms, each wiggling */}
      {arms.map((d, i) => (
        <g key={d} className={i % 2 ? "pet-leg-a" : "pet-leg-b"}>
          <path d={d} stroke={fur} strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d={d} stroke={shade} strokeWidth="1.2" fill="none" strokeLinecap="round" strokeDasharray="0.1 3" opacity=".7" />
        </g>
      ))}
      {/* head */}
      <path d="M19 29 C 16 12, 26 7, 32 7 C 38 7, 48 12, 45 29 C 40 34, 24 34, 19 29 Z" fill={fur} />
      <ellipse cx="26.5" cy="13.5" rx="3" ry="2" fill="#FFFFFF" opacity=".35" transform="rotate(-25 26.5 13.5)" />
      <circle cx="37" cy="13" r="1.6" fill={shade} opacity=".6" />
      <circle cx="40.5" cy="17" r="1.1" fill={shade} opacity=".6" />
      <circle cx="34" cy="10" r=".9" fill={shade} opacity=".6" />
      <g className="pet-head">
        <circle cx="27" cy="23" r="4" fill="#FFFFFF" />
        <circle cx="37.5" cy="23" r="4" fill="#FFFFFF" />
        <ellipse className="pet-eye" cx="27.6" cy="23.4" rx="2.2" ry="2.5" fill={INK} />
        <ellipse className="pet-eye" cx="38.1" cy="23.4" rx="2.2" ry="2.5" fill={INK} />
        <circle cx="28.4" cy="22.4" r=".8" fill="#fff" />
        <circle cx="38.9" cy="22.4" r=".8" fill="#fff" />
        <path d="M30.5 28 Q 32.2 29.6 34 28" stroke={INK} strokeWidth=".8" fill="none" strokeLinecap="round" />
        <circle cx="23.5" cy="27.5" r="1.7" fill={PINK} opacity=".6" />
        <circle cx="41" cy="27.5" r="1.7" fill={PINK} opacity=".6" />
      </g>
    </g>
  );
}

// A heart centred on 0,0, about 6 wide.
const HEART = "M0 2.6 C -3.6 0.2, -3.4 -2.8, -1.4 -2.8 C -0.6 -2.8, 0 -2.2, 0 -1.6 C 0 -2.2, 0.6 -2.8, 1.4 -2.8 C 3.4 -2.8, 3.6 0.2, 0 2.6 Z";
const star = (cx: number, cy: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const rad = (Math.PI / 5) * i - Math.PI / 2;
    const len = i % 2 === 0 ? r : r * 0.45;
    return `${(cx + Math.cos(rad) * len).toFixed(2)},${(cy + Math.sin(rad) * len).toFixed(2)}`;
  }).join(" ");

// front: the pet faces us (owl), so ear pieces go on both sides of the head.
function AccessoryShape({ id, anchors, front = false }: { id: string; anchors: Anchors; front?: boolean }) {
  const [hx, hy] = anchors.head;
  const [ex, ey] = anchors.eyes;
  const [nx, ny] = anchors.neck;
  const [bx, by] = anchors.back;
  const at = (x: number, y: number, rotate = 0) => `translate(${x} ${y})${rotate ? ` rotate(${rotate})` : ""}`;
  switch (id) {
    // ---- head ----
    case "bow":
      return (
        <g transform={at(hx + 4, hy + 1, 15)}>
          <path d="M-1 1 L -3 6 L -1.5 5.4 L -0.4 6.6 Z" fill="#DB2777" />
          <path d="M1 1 L 3 6 L 1.5 5.4 L 0.4 6.6 Z" fill="#DB2777" />
          <path d="M0 0 C -3 -5, -8 -5, -7.5 -0.5 C -7 3.5, -3 3, 0 0 Z" fill="#EC4899" />
          <path d="M0 0 C 3 -5, 8 -5, 7.5 -0.5 C 7 3.5, 3 3, 0 0 Z" fill="#EC4899" />
          <path d="M-6 -1.6 C -5 -3, -3.4 -2.8, -2.6 -1.6" stroke="#FBCFE8" strokeWidth=".9" fill="none" strokeLinecap="round" />
          <circle r="1.9" fill="#BE185D" />
          <circle cx="-.5" cy="-.6" r=".6" fill="#F9A8D4" />
        </g>
      );
    case "partyhat":
      return (
        <g transform={at(hx, hy + 1, -10)}>
          <polygon points="-6,1 6,1 1,-12" fill="#8B5CF6" />
          <polygon points="-3.9,-2.9 4.5,-2.9 3.9,-4.5 -3.1,-4.5" fill="#FDE047" />
          <polygon points="-1.7,-7.1 2.9,-7.1 2.4,-8.4 -1,-8.4" fill="#FDE047" />
          <circle cx="-2" cy="-1" r=".7" fill="#F472B6" />
          <circle cx="2.4" cy="-6" r=".6" fill="#22D3EE" />
          <circle cx="1" cy="-12.6" r="2" fill="#FDE047" />
          <rect x="7" y="-8" width="1.4" height="1.4" fill="#F472B6" transform="rotate(30 7 -8)" />
          <rect x="-8" y="-6" width="1.2" height="1.2" fill="#22D3EE" transform="rotate(-20 -8 -6)" />
        </g>
      );
    case "headphones":
      if (front)
        return (
          <g transform={at(hx, hy)}>
            <path d="M-12 9 C -13 -4, 13 -4, 12 9" stroke="#1F2937" strokeWidth="2" fill="none" strokeLinecap="round" />
            {[-12, 12].map((x) => (
              <g key={x}>
                <rect x={x - 3} y="6" width="6" height="8.5" rx="3" fill="#C7000B" />
                <rect x={x - 1.8} y="7.6" width="3.6" height="5.4" rx="1.8" fill="#7F1D1D" />
              </g>
            ))}
          </g>
        );
      return (
        <g transform={at(hx, hy)}>
          <path d="M-8 8 C -9.5 -3.5, 9.5 -3.5, 8 8" stroke="#1F2937" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M-6.8 4 C -7 -1.5, 7 -1.5, 6.8 4" stroke="#4B5563" strokeWidth=".7" fill="none" />
          <rect x="-3.8" y="4" width="7.6" height="9" rx="3.6" fill="#C7000B" />
          <rect x="-2.4" y="5.6" width="4.8" height="5.8" rx="2.4" fill="#7F1D1D" />
          <circle cx="-1.4" cy="6.4" r=".7" fill="#FCA5A5" />
        </g>
      );
    case "cap":
      return (
        <g transform={at(hx, hy + 2)}>
          <path d="M-7.5 1 C -7.5 -7.5, 7.5 -7.5, 7.5 1 Z" fill="#C7000B" />
          <path d="M5 0.2 C 9 -0.6, 12.5 0.4, 13 1.8 C 9.5 2.6, 6.5 2.2, 4 1.6 Z" fill="#991B1B" />
          <path d="M0 -6.3 V 0.6 M -4.8 -4.5 C -3 -2, -3 -1, -3.4 0.6" stroke="#991B1B" strokeWidth=".5" fill="none" />
          <circle cy="-6.4" r="1" fill="#991B1B" />
          <text x="1" y="-1.4" fontSize="3.2" fontWeight="700" fill="#fff" fontFamily="sans-serif">HSD</text>
        </g>
      );
    case "beanie":
      return (
        <g transform={at(hx, hy + 2)}>
          <path d="M-8 1 C -8 -8.5, 8 -8.5, 8 1 Z" fill="#2563EB" />
          {[-5, -2.5, 0, 2.5, 5].map((x) => (
            <path key={x} d={`M${x} 0 C ${x * 0.9} -3, ${x * 0.7} -5, ${x * 0.5} -6.5`} stroke="#1D4ED8" strokeWidth=".6" fill="none" />
          ))}
          <rect x="-8.8" y="-0.6" width="17.6" height="3.6" rx="1.6" fill="#1E40AF" />
          {[-6.5, -4, -1.5, 1, 3.5, 6].map((x) => (
            <line key={x} x1={x} y1="-0.2" x2={x} y2="2.6" stroke="#3B82F6" strokeWidth=".6" />
          ))}
          <circle cy="-7.6" r="2.6" fill="#F8FAFC" />
          <circle cx="-.8" cy="-8.4" r=".8" fill="#fff" />
        </g>
      );
    case "tophat":
      return (
        <g transform={at(hx, hy + 1, -8)}>
          <ellipse rx="9" ry="1.9" fill="#111827" />
          <rect x="-5.5" y="-11" width="11" height="11" rx="1" fill="#1F2937" />
          <ellipse cy="-11" rx="5.5" ry="1.2" fill="#374151" />
          <rect x="-5.5" y="-3.2" width="11" height="2.2" fill="#C7000B" />
          <line x1="-3.8" y1="-10" x2="-3.8" y2="-4" stroke="#4B5563" strokeWidth=".8" />
        </g>
      );
    case "wizard":
      return (
        <g transform={at(hx, hy + 1, -6)}>
          <ellipse rx="10" ry="2.2" fill="#1E3A8A" />
          <path d="M-6 0 C -3 -7, -1 -12, 4 -17 C 4.5 -13, 5.2 -6, 6 0 Z" fill="#1E40AF" />
          <path d="M4 -17 C 6 -17.5, 7.5 -16, 7 -14.5" stroke="#1E40AF" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          <polygon points={star(-1, -4, 2)} fill="#FDE047" />
          <polygon points={star(2.5, -10, 1.4)} fill="#FDE047" />
          <circle cx="-3" cy="-8" r=".6" fill="#FDE047" />
          <rect x="-6.2" y="-1.6" width="12.2" height="1.6" fill="#FDE047" opacity=".9" />
        </g>
      );
    case "crown":
      return (
        <g transform={at(hx, hy)}>
          <polygon points="-7.5,2 -7.5,-5 -3.8,-1.5 0,-8 3.8,-1.5 7.5,-5 7.5,2" fill="#FACC15" stroke="#CA8A04" strokeWidth=".6" />
          <rect x="-7.5" y="0" width="15" height="2" fill="#EAB308" />
          <circle cx="-7.5" cy="-5.4" r="1.1" fill="#FDE047" />
          <circle cy="-8.4" r="1.2" fill="#FDE047" />
          <circle cx="7.5" cy="-5.4" r="1.1" fill="#FDE047" />
          <circle cx="-3.8" cy="1" r=".9" fill="#3B82F6" />
          <circle cy="0.6" r="1.3" fill="#DC2626" />
          <circle cx="3.8" cy="1" r=".9" fill="#22C55E" />
          <path d="M-5.6 -2.6 L -4.8 -0.6" stroke="#FEF9C3" strokeWidth=".8" strokeLinecap="round" />
        </g>
      );
    case "halo":
      return (
        <g transform={at(hx, hy - 4)}>
          <ellipse rx="7.5" ry="2.1" fill="none" stroke="#FEF08A" strokeWidth="3.2" opacity=".55" />
          <ellipse rx="7.5" ry="2.1" fill="none" stroke="#FACC15" strokeWidth="1.5" />
        </g>
      );
    case "newyear":
      return (
        <g transform={at(hx, hy + 1, 10)}>
          <path d="M-7 1 C -5 -6, 0 -12, 6 -10 C 8 -9, 9 -7, 8.5 -5 C 6 -8, 3 -6, 7 1 Z" fill="#DC2626" />
          <path d="M-3 -4 C -1 -7, 2 -9, 5 -9" stroke="#EF4444" strokeWidth=".8" fill="none" />
          {[-7, -4.5, -2, 0.5, 3, 5.5, 7.5].map((x) => (
            <circle key={x} cx={x} cy="1.2" r="1.7" fill="#F8FAFC" />
          ))}
          <circle cx="8.6" cy="-4.4" r="2.2" fill="#F8FAFC" />
        </g>
      );
    case "earmuffs":
      if (front)
        return (
          <g transform={at(hx, hy)}>
            <path d="M-12 9 C -13 -4, 13 -4, 12 9" stroke="#E5E7EB" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            {[-12, 12].map((x) => (
              <g key={x}>
                <circle cx={x} cy="10" r="4" fill="#F9A8D4" />
                <circle cx={x} cy="10" r="1.8" fill="#FDF2F8" />
              </g>
            ))}
          </g>
        );
      return (
        <g transform={at(hx, hy)}>
          <path d="M-8 8 C -9.5 -3.5, 9.5 -3.5, 8 8" stroke="#E5E7EB" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <circle cy="8.5" r="4.4" fill="#F9A8D4" />
          {[0, 72, 144, 216, 288].map((d) => (
            <circle key={d} cx={Math.cos((d * Math.PI) / 180) * 3.2} cy={8.5 + Math.sin((d * Math.PI) / 180) * 3.2} r="1.8" fill="#FBCFE8" />
          ))}
          <circle cy="8.5" r="1.8" fill="#FDF2F8" />
        </g>
      );
    case "flowers":
      return (
        <g transform={at(hx, hy + 1)}>
          <path d="M-8.5 2 Q 0 -2.5 8.5 2" stroke="#16A34A" strokeWidth="1" fill="none" />
          <ellipse cx="-4" cy="0.5" rx="1.8" ry=".8" fill="#22C55E" transform="rotate(-25 -4 0.5)" />
          <ellipse cx="4.5" cy="0.4" rx="1.8" ry=".8" fill="#22C55E" transform="rotate(25 4.5 0.4)" />
          {([[-6.5, 1, "#F472B6"], [-2, -1, "#FACC15"], [2.5, -1, "#60A5FA"], [7, 1, "#F472B6"]] as const).map(([cx, cy, fill]) => (
            <g key={cx} transform={`translate(${cx} ${cy})`}>
              {[0, 72, 144, 216, 288].map((d) => (
                <circle key={d} cx={Math.cos((d * Math.PI) / 180) * 1.3} cy={Math.sin((d * Math.PI) / 180) * 1.3} r="1.1" fill={fill} />
              ))}
              <circle r=".8" fill="#FEF3C7" />
            </g>
          ))}
        </g>
      );
    case "strawhat":
      return (
        <g transform={at(hx, hy + 1)}>
          <ellipse rx="12" ry="2.8" fill="#E9C46A" stroke="#B8902F" strokeWidth=".5" />
          <ellipse rx="9" ry="1.8" fill="none" stroke="#D4A843" strokeWidth=".5" />
          <path d="M-6 0 C -6 -7.5, 6 -7.5, 6 0 Z" fill="#EBC774" stroke="#B8902F" strokeWidth=".5" />
          <path d="M-5 -3 H 5 M -4 -5 H 4" stroke="#D4A843" strokeWidth=".4" />
          <rect x="-6" y="-2.4" width="12" height="2" fill="#2563EB" />
          <circle cx="4" cy="-1.4" r="1.4" fill="#F8FAFC" />
          <circle cx="4" cy="-1.4" r=".6" fill="#FACC15" />
        </g>
      );
    case "gradcap":
      return (
        <g transform={at(hx, hy)}>
          <path d="M-5 -2 H 5 V 2 C 2 3, -2 3, -5 2 Z" fill="#1F2937" />
          <polygon points="-10,-3 0,-7.5 10,-3 0,1.2" fill="#111827" />
          <polygon points="-10,-3 0,-7.5 0,-6.5 -8.6,-3" fill="#374151" />
          <circle cy="-3.2" r=".8" fill="#F97316" />
          <path d="M0 -3.2 L 8 -2.6 L 8 3" stroke="#F97316" strokeWidth=".9" fill="none" />
          <path d="M8 3 c -2.4 1, -1.8 4, 0 4.6 c 1.8 -0.6, 2.4 -3.6, 0 -4.6 Z" fill="#EA580C" />
          <path d="M8 3.4 V 7.2" stroke="#9A3412" strokeWidth=".4" />
        </g>
      );
    case "pumpkin":
      return (
        <g transform={at(hx, hy - 1)}>
          <ellipse rx="7.4" ry="5" fill="#F97316" />
          <ellipse rx="3.6" ry="5" fill="#FB923C" />
          <path d="M-3.6 -4.4 C -5 -1, -5 1, -3.6 4.4 M 3.6 -4.4 C 5 -1, 5 1, 3.6 4.4" stroke="#EA580C" strokeWidth=".6" fill="none" />
          <path d="M0 -4.8 C 0 -6.5, 1 -7.5, 2 -7.6" stroke="#15803D" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          <path d="M1 -6.2 C 3 -8.5, 5.5 -7.5, 5.6 -6 C 4 -5.4, 2.4 -5.4, 1 -6.2 Z" fill="#22C55E" />
        </g>
      );

    // ---- eyes ----
    case "roundglasses":
      return (
        <g transform={at(ex, ey)}>
          <circle r="3.1" fill="#E0F2FE" fillOpacity=".35" stroke="#78350F" strokeWidth=".9" />
          <path d="M3.1 -0.4 H 5.2" stroke="#78350F" strokeWidth=".9" />
          <path d="M-3.1 -0.6 L -7.5 -1.4" stroke="#78350F" strokeWidth=".8" />
          <path d="M-1.6 -1.8 L -0.6 -2.3" stroke="#fff" strokeWidth=".6" strokeLinecap="round" />
        </g>
      );
    case "sunglasses":
      return (
        <g transform={at(ex, ey)}>
          <path d="M-3.4 -2.4 H 3.4 C 3.6 0.5, 2.4 2.6, 0 2.6 C -2.4 2.6, -3.6 0.5, -3.4 -2.4 Z" fill="#111827" stroke="#CA8A04" strokeWidth=".5" />
          <path d="M3.4 -2 H 5.4" stroke="#CA8A04" strokeWidth=".7" />
          <line x1="-3.4" y1="-1.6" x2="-7.5" y2="-2" stroke="#CA8A04" strokeWidth=".7" />
          <path d="M-2.2 -1.4 L 0.2 -1.4 M -1.6 0 L 1 -1" stroke="#fff" strokeWidth=".55" opacity=".75" strokeLinecap="round" />
        </g>
      );
    case "heartglasses":
      return (
        <g transform={at(ex, ey)}>
          <path d={HEART} transform="scale(1.25)" fill="#F43F5E" stroke="#BE123C" strokeWidth=".5" />
          <path d="M-2 -2 L -1 -2.6" stroke="#FECDD3" strokeWidth=".6" strokeLinecap="round" />
          <path d="M3.6 -1.4 H 5.4" stroke="#BE123C" strokeWidth=".7" />
          <line x1="-3.6" y1="-1.4" x2="-7.5" y2="-2" stroke="#BE123C" strokeWidth=".7" />
        </g>
      );
    case "vrgoggles":
      return (
        <g transform={at(ex, ey)}>
          <line x1="-4" y1="-0.6" x2="-9.5" y2="-1.6" stroke="#1F2937" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="-4" y="-3.4" width="9.4" height="6.6" rx="2.2" fill="#334155" />
          <rect x="3.6" y="-2.6" width="2.2" height="5" rx="1" fill="#38BDF8" />
          <rect x="4" y="-2" width=".6" height="2" rx=".3" fill="#E0F2FE" />
          <circle cx="-1.6" cy="-2.2" r=".5" fill="#22C55E" />
        </g>
      );

    // ---- neck ----
    case "bandana":
      return (
        <g transform={at(nx, ny)}>
          <path d="M-4.5 -4 Q 2.5 -1.6 7.5 -5 L 3.5 6 Z" fill="#DC2626" />
          <path d="M-4.5 -4 Q 2.5 -1.6 7.5 -5 L 7 -3.4 Q 2.5 0 -4 -2.4 Z" fill="#B91C1C" />
          <path d="M-4.5 -4 L -7 -2 L -5.2 -1.6 Z" fill="#B91C1C" />
          {[[1.2, -0.4], [3.6, 0.4], [2.4, 2.6], [4.6, -1.6]].map(([cx, cy]) => (
            <circle key={`${cx}${cy}`} cx={cx} cy={cy} r=".6" fill="#fff" />
          ))}
        </g>
      );
    case "bowtie":
      return (
        <g transform={at(nx + 2, ny - 1, -12)}>
          <path d="M0 0 L -5 -3.4 C -6 -1, -6 1, -5 3.4 Z" fill="#1E3A8A" />
          <path d="M0 0 L 5 -3.4 C 6 -1, 6 1, 5 3.4 Z" fill="#1E3A8A" />
          <rect x="-1.3" y="-1.6" width="2.6" height="3.2" rx="1" fill="#1E40AF" />
          {[[-3.4, -1], [-3.2, 1.4], [3.4, -1], [3.2, 1.4]].map(([cx, cy]) => (
            <circle key={`${cx}${cy}`} cx={cx} cy={cy} r=".5" fill="#93C5FD" />
          ))}
        </g>
      );
    case "tie":
      return (
        <g transform={at(nx + 2, ny - 2, -18)}>
          <polygon points="-1.6,-1.6 1.6,-1.6 1.1,0.8 -1.1,0.8" fill="#B91C1C" />
          <polygon points="-1.1,0.8 1.1,0.8 2.2,8.4 0,10.4 -2.2,8.4" fill="#DC2626" />
          <path d="M-1.4 3 L 1.6 2 M -1.8 5.6 L 1.9 4.4 M -2 8.2 L 2.1 6.8" stroke="#FCA5A5" strokeWidth=".6" />
        </g>
      );
    case "medal":
      return (
        <g transform={at(nx + 1, ny - 3)}>
          <polygon points="-3,-1 -0.6,-1 1.4,6 -1,6" fill="#2563EB" />
          <polygon points="3,-1 0.6,-1 -1.4,6 1,6" fill="#DC2626" />
          <circle cy="8.6" r="3.4" fill="#FACC15" stroke="#CA8A04" strokeWidth=".6" />
          <polygon points={star(0, 8.6, 2)} fill="#FEF08A" />
        </g>
      );
    case "scarf":
      return (
        <g transform={at(nx, ny)}>
          <path d="M-5 -4 Q 2 -1 8 -5 L 8 -1 Q 2 3 -5 -0.4 Z" fill="#DC2626" />
          <path d="M-2.4 -2.6 V 1 M 2.6 -1.8 V 1.6 M 6 -3.6 V 0" stroke="#F8FAFC" strokeWidth="1" />
          <g transform="rotate(-12)">
            <rect x="-1" y="-1" width="3.6" height="9.5" rx="1" fill="#DC2626" />
            <path d="M-1 3 h3.6 M-1 5.6 h3.6" stroke="#F8FAFC" strokeWidth="1" />
            <path d="M-0.6 8.5 v1.6 M0.6 8.5 v1.6 M1.8 8.5 v1.6" stroke="#DC2626" strokeWidth=".6" />
          </g>
        </g>
      );
    case "floatie":
      return (
        <g transform={at(nx - 1, ny + 3)}>
          <ellipse rx="7.5" ry="3.6" fill="none" stroke="#EF4444" strokeWidth="3.4" />
          <ellipse rx="7.5" ry="3.6" fill="none" stroke="#F8FAFC" strokeWidth="3.4" strokeDasharray="3.6 3.6" />
          <path d="M-5 -2.6 C -3 -3.4, -1 -3.6, 1 -3.6" stroke="#fff" strokeWidth=".7" fill="none" opacity=".8" />
        </g>
      );
    case "leafscarf":
      return (
        <g transform={at(nx, ny)}>
          <path d="M-5 -4 Q 2 -1 8 -5 L 8 -1 Q 2 3 -5 -0.4 Z" fill="#C2410C" />
          <rect x="-1" y="-1" width="3.6" height="9" rx="1" fill="#C2410C" transform="rotate(-12)" />
          {([[1, -1.6, "#FACC15"], [5, -2.4, "#F59E0B"], [0.6, 4.4, "#FACC15"]] as const).map(([x, y, fill]) => (
            <path key={`${x}${y}`} d={`M${x} ${y} c 1.2 -1.6, 2.8 -1.2, 2.8 0 c -1 1.2, -2 1.2, -2.8 0 Z`} fill={fill} />
          ))}
        </g>
      );

    // ---- back ----
    case "cape":
      return (
        <g>
          <path
            d={`M${bx + 12} ${by + 3} C ${bx + 3} ${by - 3}, ${bx - 7} ${by - 2}, ${bx - 13} ${by + 7} L ${bx - 8} ${by + 13} C ${bx - 3} ${by + 8}, ${bx + 5} ${by + 7}, ${bx + 12} ${by + 6} Z`}
            fill="#7C3AED"
          />
          <path d={`M${bx - 13} ${by + 7} L ${bx - 8} ${by + 13} C ${bx - 7} ${by + 11}, ${bx - 6} ${by + 10}, ${bx - 4.5} ${by + 9.2}`} fill="#C4B5FD" opacity=".7" />
          <path d={`M${bx + 2} ${by - 0.4} C ${bx - 3} ${by + 1}, ${bx - 7} ${by + 3}, ${bx - 9} ${by + 6}`} stroke="#A78BFA" strokeWidth=".8" fill="none" />
          <circle cx={bx + 12} cy={by + 4.5} r="1.8" fill="#FACC15" stroke="#CA8A04" strokeWidth=".4" />
        </g>
      );
    case "backpack":
      return (
        <g transform={at(bx - 1, by - 1)}>
          <path d="M8 2 C 11 4, 13 6, 14 8" stroke="#92400E" strokeWidth="1.2" fill="none" />
          <rect x="-5" y="-2" width="11" height="10" rx="3" fill="#F59E0B" />
          <rect x="-3.6" y="3" width="8" height="4.4" rx="1.6" fill="#FBBF24" />
          <line x1="-3.6" y1="4.4" x2="4.4" y2="4.4" stroke="#B45309" strokeWidth=".5" />
          <rect x="-1" y="-2.8" width="4" height="1.6" rx=".8" fill="#B45309" />
        </g>
      );
    case "wings":
      return (
        <g transform={`${at(bx + 4, by)} scale(1.25)`}>
          <g transform="rotate(-14) translate(3 -1)" opacity=".8">
            <path d="M0 0 C -6 -10, -15 -8, -15 -2 C -11 -3, -11 0, -13 2 C -9 1, -8 4, -10 6 C -6 4, -3 3, 0 0 Z" fill="#DBEAFE" stroke="#93C5FD" strokeWidth=".6" />
          </g>
          <path d="M0 0 C -6 -10, -16 -8, -16 -2 C -12 -3, -12 0, -14 2 C -10 1, -9 4, -11 6 C -6 4, -3 3, 0 0 Z" fill="#F8FAFC" stroke="#60A5FA" strokeWidth=".8" />
          <path d="M-3 -2 C -6 -4, -9 -4, -12 -3 M -4 0 C -7 -0.5, -9 0, -11 1.4" stroke="#93C5FD" strokeWidth=".6" fill="none" />
        </g>
      );
    case "heartballoon":
      return (
        <g transform={at(bx, by)}>
          <path d="M0 0 C -2 -6, 2 -10, -2 -16" stroke="#64748B" strokeWidth=".5" fill="none" />
          <g transform="translate(-2 -20) scale(1.9)">
            <path d={HEART} fill="#F43F5E" />
            <path d="M-1.6 -1.2 C -1.4 -1.9, -0.9 -2.1, -0.5 -1.9" stroke="#FFE4E6" strokeWidth=".4" fill="none" strokeLinecap="round" />
          </g>
          <path d="M-2 -15 l -0.8 1 h 1.6 Z" fill="#E11D48" />
        </g>
      );
    case "butterfly":
      return (
        <g transform={at(bx + 1, by - 3, -10)}>
          <ellipse cx="-2.6" cy="-2" rx="2.8" ry="2" fill="#A855F7" transform="rotate(-30 -2.6 -2)" />
          <ellipse cx="2.6" cy="-2" rx="2.8" ry="2" fill="#C084FC" transform="rotate(30 2.6 -2)" />
          <ellipse cx="-2" cy="1.2" rx="1.8" ry="1.4" fill="#F472B6" />
          <ellipse cx="2" cy="1.2" rx="1.8" ry="1.4" fill="#F9A8D4" />
          <circle cx="-2.6" cy="-2.2" r=".6" fill="#FDF4FF" />
          <circle cx="2.6" cy="-2.2" r=".6" fill="#FDF4FF" />
          <rect x="-.45" y="-3" width=".9" height="5.6" rx=".45" fill="#3B0764" />
          <path d="M0 -3 L -1 -4.6 M 0 -3 L 1 -4.6" stroke="#3B0764" strokeWidth=".35" />
        </g>
      );
    default:
      return null;
  }
}
