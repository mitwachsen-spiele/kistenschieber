// Szene aus dem Spielzustand: was der Renderer zeichnet (Boden, Ziele, Schalter, Schranken, Luken und Tore, Kisten samt Markierung,
// Figur, Pfeile, Schmuck, Konfetti-Teilchen; geworfen und bewegt werden sie in confetti.ts). Rein: Zeit und Zufall kommen als Parameter, Farben und Modelle des Stils vom Aufrufer.
import type { Area } from '../oblique/camera';
import { FWD, type Part, type Pose } from '../oblique/models';
import {
  type CellType,
  type Dir,
  type Facing,
  type Level,
  SUNK,
  cellType,
  doorOpen,
  gateOpen,
  nb,
  stuckAt,
  type Sort,
  fits,
  goalSortAt,
} from './level';
import { type Game, arrowDirs } from './state';

export type Mark = 'sel' | 'hint' | 'stuck';
export type ArrowKind = 'hint' | 'sel' | 'dead';

export interface WorldCrate {
  readonly id: number;
  /** linke obere Ecke der Zelle (Spalte, Zeile), beim Schieben dazwischen */
  readonly x: number;
  readonly y: number;
  /** steht auf einem Ziel seiner Sorte (erst nach dem Schieben) */
  readonly ok: boolean;
  readonly mark: Mark | null;
  /** Sorte der Fracht (0 ohne) */
  readonly sort: Sort;
}

export interface WorldFig {
  /** Mitte der Figur */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly dir: Facing;
  readonly pose: Pose;
  /** Schwung −1…1 */
  readonly a: number;
}

export interface WorldArrow {
  readonly r: number;
  readonly c: number;
  readonly d: Dir;
  readonly kind: ArrowKind;
}

export interface Deco {
  readonly parts: readonly Part[];
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly dir: Facing;
  readonly sc: number;
}

export interface Particle {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly col: string;
  readonly t0: number;
}

/** Schalter: gedrückt, solange eine Kiste darauf steht */
export interface WorldPlate {
  readonly r: number;
  readonly c: number;
  readonly pressed: boolean;
}

/**
 * Schranke: offen (hochgeklappt), wenn ein Schalter gedrückt ist oder etwas in ihr steht; `across` = der Durchgang
 * führt von links nach rechts (Mauer oben und unten), sonst von oben nach unten
 */
export interface WorldGate {
  readonly r: number;
  readonly c: number;
  readonly open: boolean;
  readonly across: boolean;
}

/** Bodenluke: offen (dunkel) oder voll (Deckel) */
export interface WorldSink {
  readonly r: number;
  readonly c: number;
  readonly full: boolean;
}

/** Tor: offen (flach am Boden), sonst zu; `across` wie bei der Schranke */
export interface WorldDoor {
  readonly r: number;
  readonly c: number;
  readonly open: boolean;
  readonly across: boolean;
}

export interface World extends Area {
  readonly type: (r: number, c: number) => CellType;
  readonly goals: readonly { readonly r: number; readonly c: number; readonly sort: Sort }[];
  readonly plates: readonly WorldPlate[];
  readonly gates: readonly WorldGate[];
  readonly sinks: readonly WorldSink[];
  readonly doors: readonly WorldDoor[];
  readonly crates: readonly WorldCrate[];
  readonly figs: readonly WorldFig[];
  readonly arrows: readonly WorldArrow[];
  readonly deco: readonly Deco[];
  readonly fx: readonly Particle[];
}

/** Beim Schieben steht die Figur so weit vor ihrer Zelle */
export const PUSH_OFFSET = 0.22;
/** Ruck gegen eine Wand oder eine blockierte Kiste */
export const BUMP_JERK = 0.1;

const xy = (L: Pick<Level, 'W'>, k: number): [c: number, r: number] => [k % L.W, Math.floor(k / L.W)];

/**
 * Schalter, Schranken, Luken und Tore bei Kisten boxes, vollen Luken filled und Figur auf p. Eine Luke, in die gerade
 * eine Kiste rutscht, ist erst nach dem Schub voll (das Tor geht dann erst auf)
 */
function elements(
  L: Level,
  boxes: readonly number[],
  filled: readonly number[],
  p: number,
): Pick<World, 'plates' | 'gates' | 'sinks' | 'doors'> {
  const set = new Set(boxes);
  const pressed = gateOpen(L, set);
  const wall = (r: number, c: number) => r < 0 || c < 0 || r >= L.H || c >= L.W || L.walls.has(r * L.W + c);
  const doors = doorOpen(L, filled);
  return {
    sinks: [...L.sinks].map((k) => {
      const [c, r] = xy(L, k);
      return { r, c, full: filled.includes(k) };
    }),
    doors: [...L.doors].map((k) => {
      const [c, r] = xy(L, k);
      return { r, c, open: doors, across: wall(r - 1, c) && wall(r + 1, c) };
    }),
    plates: [...L.plates].map((k) => {
      const [c, r] = xy(L, k);
      return { r, c, pressed };
    }),
    gates: [...L.gates].map((k) => {
      const [c, r] = xy(L, k);
      return { r, c, open: pressed || set.has(k) || p === k, across: wall(r - 1, c) && wall(r + 1, c) };
    }),
  };
}

function base(L: Level, boxes: readonly number[], filled: readonly number[], p: number) {
  return {
    r0: 0,
    r1: L.H - 1,
    c0: 0,
    c1: L.W - 1,
    type: cellType(L),
    goals: [...L.goals].map((k) => {
      const [c, r] = xy(L, k);
      return { r, c, sort: goalSortAt(L, k) };
    }),
    ...elements(L, boxes, filled, p),
  };
}

/** Schmuck für ein Feld */
export interface DecoLook {
  readonly bollard: readonly Part[];
  readonly gull: readonly Part[];
  /** Höhe der Mauer, auf der der Schmuck steht */
  readonly wallHeight: number;
}

/**
 * Poller auf den Ecken und Mitten oben und unten, wo dort Mauer ist; auf dem zweiten Platz (oben rechts) sitzt
 * zusätzlich die Möwe, Blick nach links, etwas größer
 */
export function decoFor(L: Level, look: DecoLook): Deco[] {
  const out: Deco[] = [];
  const spots: [number, number][] = [
    [0, 0],
    [0, L.W - 1],
    [L.H - 1, 0],
    [L.H - 1, L.W - 1],
    [0, L.W >> 1],
    [L.H - 1, L.W >> 1],
  ];
  spots.forEach(([r, c], n) => {
    if (!L.walls.has(r * L.W + c)) return;
    out.push({ parts: look.bollard, x: c + 0.5, y: r + 0.5, z: look.wallHeight, dir: 'j', sc: 1 });
    if (n === 1) out.push({ parts: look.gull, x: c + 0.5, y: r + 0.5, z: look.wallHeight + 0.27, dir: '-i', sc: 1.2 });
  });
  return out;
}

/** Ruhebild eines Feldes (Start, Einstellungen, Levelkarten): Startstellung, Figur steht und schaut zur Kamera */
export function staticLevelWorld(L: Level, deco: readonly Deco[] = []): World {
  const [pc, pr] = xy(L, L.player);
  return {
    ...base(L, L.boxes, [], L.player),
    crates: L.boxes.map((k, id) => {
      const [c, r] = xy(L, k);
      return { id, x: c, y: r, ok: fits(L, id, k), mark: null, sort: L.boxSort[id] ?? 0 };
    }),
    figs: [{ x: pc + 0.5, y: pr + 0.5, z: 0, dir: 'j', pose: 'stand', a: 0 }],
    arrows: [],
    deco,
    fx: [],
  };
}

/** Fortschritt der laufenden Animation 0…1 (ohne Animation 1) */
export const animT = (g: Pick<Game, 'a'>, now: number): number => (g.a ? Math.min(1, (now - g.a.t0) / g.a.dur) : 1);

function figure(g: Game, now: number): WorldFig {
  const A = g.a;
  const t = animT(g, now);
  const lerp = (a: number, b: number) => a + (b - a) * t;
  let [pc, pr] = xy(g.L, g.p);
  let pose: Pose = 'stand';
  let a = 0;
  const [fi, fj] = FWD[g.dir];
  if (A && (A.kind === 'walk' || A.kind === 'push')) {
    const [fc, fr] = xy(g.L, A.from);
    const [tc, tr] = xy(g.L, A.to);
    pc = lerp(fc, tc);
    pr = lerp(fr, tr);
    pose = A.kind;
    a = Math.sin(t * Math.PI) * (A.n % 2 ? 1 : -1);
  } else if (A) {
    const k = Math.sin(t * Math.PI) * BUMP_JERK;
    pc += fi * k;
    pr += fj * k;
  }
  if (pose === 'push' || A?.kind === 'blocked') {
    pc += fi * PUSH_OFFSET;
    pr += fj * PUSH_OFFSET;
    pose = 'push';
  }
  return { x: pc + 0.5, y: pr + 0.5, z: 0, dir: g.dir, pose, a };
}

/** Kiste, die gerade in eine Luke rutscht (der Schub läuft noch), sonst null */
function sinking(g: Game, now: number): number | null {
  const A = g.a;
  return A?.kind === 'push' && g.boxes[A.box] === SUNK && animT(g, now) < 1 ? A.box : null;
}

/** Kisten; eingesackte nur, solange sie noch in die Luke rutschen */
function crates(g: Game, now: number): WorldCrate[] {
  const A = g.a;
  const t = animT(g, now);
  const sliding = sinking(g, now);
  return g.boxes.flatMap((k, id) => (k !== SUNK || id === sliding ? [crate(g, A, t, k, id)] : []));
}

function crate(g: Game, A: Game['a'], t: number, k: number, id: number): WorldCrate {
  let [c, r] = xy(g.L, k);
  let moving = false;
  if (A?.kind === 'push' && A.box === id) {
    const [fc, fr] = xy(g.L, A.bfrom);
    const [tc, tr] = xy(g.L, A.bto);
    c = fc + (tc - fc) * t;
    r = fr + (tr - fr) * t;
    moving = t < 1;
  }
  const mark: Mark | null = g.stuck.includes(id) ? 'stuck' : g.sel === id ? 'sel' : g.hint?.box === id ? 'hint' : null;
  return { id, x: c, y: r, ok: !moving && fits(g.L, id, k), mark, sort: g.L.boxSort[id] ?? 0 };
}

/**
 * Pfeile nur bei ausgewählter Kiste, ohne Animation und vor dem Sieg: je mögliche Richtung auf dem Feld, in das die
 * Kiste käme, Sackgasse grau, sonst gold. Gilt der Tipp dieser Kiste, nur sein einer türkiser Pfeil (Richtung über
 * den Namen verglichen, arrowDirs in state.ts): Mehrere Pfeile, nur farblich unterschieden, lasen sich auf dem Handy wie „hoch oder runter“.
 */
function arrows(g: Game): WorldArrow[] {
  const sel = g.sel;
  if (sel === null || g.a || g.won) return [];
  const k = g.boxes[sel];
  if (k === undefined) return [];
  const hinted = g.hint?.box === sel;
  return arrowDirs(g, sel).map((d) => {
    const t = nb(g.L, k, d);
    const [c, r] = xy(g.L, t);
    const kind: ArrowKind = hinted ? 'hint' : stuckAt(g.L, t, sel) ? 'dead' : 'sel';
    return { r, c, d, kind };
  });
}

/** Szene zum Zeitpunkt now: Figur und geschobene Kiste linear zwischen Start und Ziel der Animation */
export function gameWorld(
  g: Game,
  now: number,
  extra: { readonly deco?: readonly Deco[]; readonly fx?: readonly Particle[] } = {},
): World {
  return {
    ...base(g.L, g.boxes, sinking(g, now) === null ? g.filled : g.filled.slice(0, -1), g.p),
    crates: crates(g, now),
    figs: [figure(g, now)],
    arrows: arrows(g),
    deco: extra.deco ?? [],
    fx: extra.fx ?? [],
  };
}
