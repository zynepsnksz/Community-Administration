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
};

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
          <Body species={species} fur={palette.fur} shade={palette.shade} />
          {accessories.includes("cape") && <Cape at={a.back} />}
          {accessories.map((id) => (
            <AccessoryShape key={id} id={id} anchors={a} />
          ))}
        </g>
      </g>
    </svg>
  );
}

function Body({ species, fur, shade }: { species: Species; fur: string; shade: string }) {
  if (species === "penguin") return <Penguin fur={fur} shade={shade} />;
  if (species === "rabbit") return <Rabbit fur={fur} shade={shade} />;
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

function Cape({ at: [x, y] }: { at: Point }) {
  return (
    <g>
      <path
        d={`M${x + 12} ${y + 3} C ${x + 3} ${y - 3}, ${x - 7} ${y - 2}, ${x - 13} ${y + 7} L ${x - 8} ${y + 13} C ${x - 3} ${y + 8}, ${x + 5} ${y + 7}, ${x + 12} ${y + 6} Z`}
        fill="#7C3AED"
      />
      <path d={`M${x - 13} ${y + 7} L ${x - 8} ${y + 13}`} stroke="#5B21B6" strokeWidth="1" />
      <circle cx={x + 12} cy={y + 4.5} r="1.7" fill="#FACC15" />
    </g>
  );
}

function AccessoryShape({ id, anchors }: { id: string; anchors: Anchors }) {
  const [hx, hy] = anchors.head;
  const [ex, ey] = anchors.eyes;
  const [nx, ny] = anchors.neck;
  switch (id) {
    case "bow":
      return (
        <g transform={`translate(${hx + 4} ${hy + 1}) rotate(15)`}>
          <polygon points="0,0 -5,-3.5 -5,3.5" fill="#EC4899" />
          <polygon points="0,0 5,-3.5 5,3.5" fill="#EC4899" />
          <circle r="1.6" fill="#BE185D" />
        </g>
      );
    case "beanie":
      return (
        <g transform={`translate(${hx} ${hy + 2})`}>
          <path d="M-8 1 C -8 -8, 8 -8, 8 1 Z" fill="#2563EB" />
          <rect x="-8.6" y="-0.5" width="17.2" height="3.2" rx="1.4" fill="#1E40AF" />
          <circle cy="-7" r="2.2" fill="#F8FAFC" />
        </g>
      );
    case "crown":
      return (
        <g transform={`translate(${hx} ${hy})`}>
          <polygon points="-7,2 -7,-5 -3.5,-1.5 0,-7 3.5,-1.5 7,-5 7,2" fill="#FACC15" stroke="#CA8A04" strokeWidth=".6" />
          <circle cy="-0.5" r="1.2" fill="#DC2626" />
        </g>
      );
    case "newyear":
      return (
        <g transform={`translate(${hx} ${hy + 1}) rotate(12)`}>
          <polygon points="-7,1 7,1 2,-12" fill="#DC2626" />
          <rect x="-8" y="-0.5" width="16" height="3" rx="1.5" fill="#F8FAFC" />
          <circle cx="2" cy="-12.5" r="2" fill="#F8FAFC" />
        </g>
      );
    case "flowers":
      return (
        <g transform={`translate(${hx} ${hy + 1})`}>
          {[
            [-6, 1, "#F472B6"],
            [-2, -1, "#FACC15"],
            [2.5, -1, "#60A5FA"],
            [6.5, 1, "#F472B6"],
          ].map(([cx, cy, fill]) => (
            <g key={`${cx}`}>
              <circle cx={cx as number} cy={cy as number} r="2.3" fill={fill as string} />
              <circle cx={cx as number} cy={cy as number} r=".8" fill="#FFFBEB" />
            </g>
          ))}
          <path d="M-8 2 Q 0 -2 8 2" stroke="#16A34A" strokeWidth=".8" fill="none" />
        </g>
      );
    case "strawhat":
      return (
        <g transform={`translate(${hx} ${hy + 1})`}>
          <ellipse rx="12" ry="2.6" fill="#E9C46A" stroke="#B8902F" strokeWidth=".5" />
          <path d="M-6 0 C -6 -7, 6 -7, 6 0 Z" fill="#E9C46A" stroke="#B8902F" strokeWidth=".5" />
          <rect x="-6" y="-2.2" width="12" height="1.8" fill="#DC2626" />
        </g>
      );
    case "gradcap":
      return (
        <g transform={`translate(${hx} ${hy})`}>
          <rect x="-5" y="-2" width="10" height="4" rx="1" fill="#1F2937" />
          <polygon points="-10,-3 0,-7 10,-3 0,1" fill="#111827" />
          <path d="M0 -3 L 8 -2.5 L 8 3" stroke="#F97316" strokeWidth=".9" fill="none" />
          <path d="M8 3 c -2 1, -1.5 3.5, 0 4 c 1.5 -0.5, 2 -3, 0 -4 Z" fill="#EA580C" />
        </g>
      );
    case "sunglasses":
      return (
        <g transform={`translate(${ex} ${ey})`}>
          <rect x="-3" y="-2.4" width="6.2" height="4.4" rx="1.8" fill="#111827" />
          <line x1="-3" y1="-1" x2="-7" y2="-1.6" stroke="#111827" strokeWidth=".9" />
          <line x1="-1.6" y1="-1.3" x2="0.4" y2="-1.3" stroke="#fff" strokeWidth=".6" opacity=".7" />
        </g>
      );
    case "bandana":
      return (
        <g transform={`translate(${nx} ${ny})`}>
          <path d="M-4 -4 Q 3 -2 7 -5 L 3 5 Z" fill="#DC2626" />
          <circle cx="1.5" cy="-1.5" r=".7" fill="#fff" />
          <circle cx="3" cy="1.5" r=".7" fill="#fff" />
        </g>
      );
    case "scarf":
      return (
        <g transform={`translate(${nx} ${ny})`}>
          <path d="M-5 -4 Q 2 -1 8 -5 L 8 -1.5 Q 2 2.5 -5 -0.5 Z" fill="#DC2626" />
          <rect x="-1" y="-1" width="3.4" height="9" rx="1" fill="#DC2626" transform="rotate(-12)" />
          <path d="M-1 3 h3.4 M-1 5.5 h3.4" stroke="#F8FAFC" strokeWidth=".9" transform="rotate(-12)" />
        </g>
      );
    default:
      return null;
  }
}
