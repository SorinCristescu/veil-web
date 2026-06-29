/**
 * Decorative cadastral-style city map for the hero — evokes an Ordnance-Survey
 * sheet: a gently-rotated street network with terraced building footprints
 * (filled) facing each street and thin parcel/plot lines. Everything is
 * generated deterministically (seeded PRNG) so the server and client render
 * identical markup (no hydration drift). Colour/opacity come from CSS, kept
 * very subtle so it sits quietly behind the hero content.
 */

const W = 1440;
const H = 900;
const ANGLE = -0.14; // whole town tilted a touch, like a real map sheet

/** mulberry32 — tiny deterministic PRNG for stable markup across renders. */
function makeRng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Pt = { x: number; y: number };
type Road = { pts: Pt[]; main: boolean };
type Building = { cx: number; cy: number; w: number; h: number; deg: number };
type Parcel = { x1: number; y1: number; x2: number; y2: number };

/** Walk a road from a start point/heading, drifting slightly for an organic feel. */
function makeRoad(x0: number, y0: number, dir0: number, len: number, step: number, seed: number): Pt[] {
  const rng = makeRng(seed);
  const pts: Pt[] = [];
  let x = x0;
  let y = y0;
  let dir = dir0;
  for (let s = 0; s <= len; s += step) {
    pts.push({ x, y });
    x += Math.cos(dir) * step;
    y += Math.sin(dir) * step;
    dir += (rng() - 0.5) * 0.05;
  }
  return pts;
}

const pathD = (pts: Pt[]) => pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");

function buildRoads(): Road[] {
  const roads: Road[] = [];
  const cx = 720;
  const cy = 450;
  const along = { x: Math.cos(ANGLE), y: Math.sin(ANGLE) };
  const norm = { x: Math.cos(ANGLE + Math.PI / 2), y: Math.sin(ANGLE + Math.PI / 2) };

  // main arterials running along the town's grain
  [-1.5, -0.5, 0.5, 1.5].forEach((k, i) => {
    const off = k * 230;
    roads.push({
      main: true,
      pts: makeRoad(cx + norm.x * off - along.x * 1000, cy + norm.y * off - along.y * 1000, ANGLE, 2100, 40, 1000 + i),
    });
  });

  // cross/residential streets perpendicular to the grain
  const a2 = ANGLE + Math.PI / 2;
  let idx = 0;
  for (let k = -4; k <= 4; k++) {
    const off = k * 185;
    roads.push({
      main: false,
      pts: makeRoad(cx + along.x * off - norm.x * 760, cy + along.y * off - norm.y * 760, a2, 1520, 34, 2000 + idx++),
    });
  }
  return roads;
}

const inBounds = (p: Pt) => p.x > -80 && p.x < W + 80 && p.y > -80 && p.y < H + 80;

function buildFeatures(roads: Road[]) {
  const rng = makeRng(424242);
  const buildings: Building[] = [];
  const parcels: Parcel[] = [];

  for (const r of roads) {
    const pts = r.pts;
    const frontage = r.main ? 40 : 34;
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      if (!inBounds(p)) continue;
      // tangent / normal from neighbouring samples
      const tx = pts[i + 1].x - pts[i - 1].x;
      const ty = pts[i + 1].y - pts[i - 1].y;
      const tl = Math.hypot(tx, ty) || 1;
      const nx = -ty / tl;
      const ny = tx / tl;
      const deg = (Math.atan2(ty, tx) * 180) / Math.PI;

      for (const side of [1, -1]) {
        // parcel/plot line running back from the street frontage
        if (rng() < 0.7) {
          const depth = 26 + rng() * 38;
          parcels.push({
            x1: p.x + nx * side * 6,
            y1: p.y + ny * side * 6,
            x2: p.x + nx * side * depth,
            y2: p.y + ny * side * depth,
          });
        }
        // terraced building footprint facing the street
        if (rng() < (r.main ? 0.42 : 0.6)) {
          const bd = 14 + rng() * 16;
          const offset = 8 + bd / 2;
          buildings.push({
            cx: p.x + nx * side * offset,
            cy: p.y + ny * side * offset,
            w: frontage - 6,
            h: bd,
            deg,
          });
        }
      }
    }
  }
  return { buildings, parcels };
}

export function HeroMap() {
  const roads = buildRoads();
  const { buildings, parcels } = buildFeatures(roads);

  return (
    <svg className="hero-map" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden>
      {/* plot/parcel boundary lines */}
      <g className="parcels">
        {parcels.map((s, i) => (
          <line key={i} x1={s.x1.toFixed(1)} y1={s.y1.toFixed(1)} x2={s.x2.toFixed(1)} y2={s.y2.toFixed(1)} />
        ))}
      </g>

      {/* filled building footprints, rotated to face their street */}
      <g className="buildings">
        {buildings.map((b, i) => (
          <rect
            key={i}
            x={(b.cx - b.w / 2).toFixed(1)}
            y={(b.cy - b.h / 2).toFixed(1)}
            width={b.w.toFixed(1)}
            height={b.h.toFixed(1)}
            transform={`rotate(${b.deg.toFixed(1)} ${b.cx.toFixed(1)} ${b.cy.toFixed(1)})`}
          />
        ))}
      </g>

      {/* street network */}
      <g className="streets">
        {roads.map((r, i) => (
          <path key={i} className={r.main ? "main" : undefined} d={pathD(r.pts)} />
        ))}
      </g>
    </svg>
  );
}
