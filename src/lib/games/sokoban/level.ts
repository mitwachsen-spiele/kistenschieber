// Sokoban-Level: XSB lesen, Nachbarn, begehbare Felder und Felder, auf denen eine Kiste noch ein Ziel erreicht; dazu
// Schalter und Schranke (ab Level 7): Steht eine Kiste auf einem Schalter, ist die Schranke offen, sonst ist sie für
// Figur und Kiste eine Mauer. Frauke ist für den Schalter zu leicht. Bodenluke und Tor (ab Level 14): Eine Kiste, die in
// eine offene Luke geschoben wird, sackt ein (ihr Feld wird SUNK) und die Luke ist voll, also Boden; in eine offene Luke
// tritt Frauke nicht. Sind alle Luken voll, ist das Tor offen, für immer. Fracht nach Sorte (ab Level 25): Kisten und
// Ziele haben eine Sorte (1 Kaffee, 2 Tee, 3 Gewürze, 0 ohne); eine Kiste zählt nur auf einem Ziel ihrer Sorte. Rein
// und browser-sicher. Gitter-Index
// k = r * W + c; Richtungen als [dr, dc].

/** Eine Richtung als [Zeilenschritt, Spaltenschritt] */
export type Dir = readonly [dr: -1 | 0 | 1, dc: -1 | 0 | 1];

export const DIRS = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
} as const satisfies Record<string, Dir>;

export type DirKey = keyof typeof DIRS;

/** Reihenfolge oben, unten, links, rechts: Sie entscheidet Gleichstände in Löser, Tipp und Laufweg */
export const D4: readonly Dir[] = [DIRS.up, DIRS.down, DIRS.left, DIRS.right];

/** Gegenrichtung (ohne -0) */
export function opposite([dr, dc]: Dir): Dir {
  return [(0 - dr) as Dir[0], (0 - dc) as Dir[1]];
}

/** Blickrichtung der Figur in Weltachsen (i = Spalte, j = Zeile) */
export type Facing = 'i' | '-i' | 'j' | '-j';

export function dirName(dr: number, dc: number): Facing {
  if (dr < 0) return '-j';
  if (dr > 0) return 'j';
  return dc > 0 ? 'i' : '-i';
}

export interface Level {
  readonly W: number;
  readonly H: number;
  readonly walls: ReadonlySet<number>;
  readonly goals: ReadonlySet<number>;
  /** Kistenfelder in Lesereihenfolge; der Index ist die Kisten-ID */
  readonly boxes: readonly number[];
  readonly player: number;
  /** begehbare Felder: Flutfüllung von der Figur durch alles außer Wänden */
  readonly inside: ReadonlySet<number>;
  /** Felder, von denen eine Kiste noch ein Ziel erreicht (rückwärts von den Zielen gezogen) */
  readonly live: ReadonlySet<number>;
  /** Schalter (_): Eine Kiste darauf öffnet die Schranken */
  readonly plates: ReadonlySet<number>;
  /** Schranken (T): zu, solange auf keinem Schalter eine Kiste steht */
  readonly gates: ReadonlySet<number>;
  /** Bodenluken (v): Eine Kiste darin sackt ein und füllt sie */
  readonly sinks: ReadonlySet<number>;
  /** Tore (D): zu, bis alle Luken voll sind */
  readonly doors: ReadonlySet<number>;
  /** Kisten mehr als Ziele und Luken (etwa die für den Schalter); dann muss nicht jede Kiste auf ein Ziel */
  readonly spare: number;
  /** Sorte je Kiste (Index = Kisten-ID): 0 ohne, sonst 1 Kaffee, 2 Tee, 3 Gewürze */
  readonly boxSort: readonly Sort[];
  /** Sorte je Ziel (fehlt: 0, ohne Sorte) */
  readonly goalSort: ReadonlyMap<number, Sort>;
  /** live je Sorte: Felder, von denen eine Kiste dieser Sorte noch ein Ziel ihrer Sorte (oder eine Luke) erreicht */
  readonly liveBy: ReadonlyMap<Sort, ReadonlySet<number>>;
}

/** Sorte einer Fracht: 0 ohne Sorte, 1 Kaffee, 2 Tee, 3 Gewürze */
export type Sort = 0 | 1 | 2 | 3;

/** Zeichen der Fracht und ihrer Ziele im XSB (wie im Entwurf): a b c Kiste, A B C Ziel */
const SORT_BOX: Readonly<Record<string, Sort>> = { a: 1, b: 2, c: 3 };
const SORT_GOAL: Readonly<Record<string, Sort>> = { A: 1, B: 2, C: 3 };

/** Sorte des Ziels auf k (0: ohne Sorte oder kein Ziel) */
export const goalSortAt = (L: Pick<Level, 'goalSort'>, k: number): Sort => L.goalSort.get(k) ?? 0;

/** Passt Kiste id auf das Ziel k? Nur ein Ziel ihrer Sorte */
export const fits = (L: Pick<Level, 'goals' | 'goalSort' | 'boxSort'>, id: number, k: number): boolean =>
  L.goals.has(k) && goalSortAt(L, k) === (L.boxSort[id] ?? 0);

/** live für Kiste id: Felder, von denen sie noch ein Ziel ihrer Sorte oder eine Luke erreicht */
export const liveFor = (L: Pick<Level, 'live' | 'liveBy' | 'boxSort'>, id: number): ReadonlySet<number> =>
  L.liveBy.get(L.boxSort[id] ?? 0) ?? L.live;

/** Feld einer eingesackten Kiste: Sie ist weg, ihre ID bleibt */
export const SUNK = -1;

/** Nachbar von k, n Schritte in Richtung d; -1 außerhalb des Rechtecks */
export function nb(L: Pick<Level, 'W' | 'H'>, k: number, [dr, dc]: Dir, n = 1): number {
  const r = Math.floor(k / L.W) + dr * n;
  const c = (k % L.W) + dc * n;
  return r < 0 || c < 0 || r >= L.H || c >= L.W ? -1 : r * L.W + c;
}

/**
 * XSB: # Wand, . Ziel, $ Kiste, * Kiste auf Ziel, @ Figur, + Figur auf Ziel, _ Schalter, T Schranke, v Bodenluke,
 * D Tor, a b c Fracht (Kaffee, Tee, Gewürze), A B C Ziel für diese Fracht, Leerzeichen.
 * Breite = längste Zeile
 */
export function parseLevel(xsb: string): Level {
  const rows = xsb.split('\n');
  const H = rows.length;
  const W = Math.max(...rows.map((r) => r.length));
  const walls = new Set<number>();
  const goals = new Set<number>();
  const boxes: number[] = [];
  const plates = new Set<number>();
  const gates = new Set<number>();
  const sinks = new Set<number>();
  const doors = new Set<number>();
  const boxSort: Sort[] = [];
  const goalSort = new Map<number, Sort>();
  let player = -1;
  rows.forEach((row, r) => {
    for (let c = 0; c < W; c++) {
      const ch = row[c] ?? ' ';
      const k = r * W + c;
      if (ch === '#') walls.add(k);
      if ('.*+'.includes(ch)) goals.add(k);
      if ('$*'.includes(ch)) {
        boxes.push(k);
        boxSort.push(0);
      }
      const bs = SORT_BOX[ch];
      if (bs) {
        boxes.push(k);
        boxSort.push(bs);
      }
      const gs = SORT_GOAL[ch];
      if (gs) {
        goals.add(k);
        goalSort.set(k, gs);
      }
      if ('@+'.includes(ch)) player = k;
      if (ch === '_') plates.add(k);
      if (ch === 'T') gates.add(k);
      if (ch === 'v') sinks.add(k);
      if (ch === 'D') doors.add(k);
    }
  });
  if (player < 0) throw new Error('Level ohne Figur (@ oder +)');
  const size = { W, H };
  const inside = new Set([player]);
  const q = [player];
  for (let k = q.pop(); k !== undefined; k = q.pop()) {
    for (const d of D4) {
      const n = nb(size, k, d);
      if (n >= 0 && !walls.has(n) && !inside.has(n)) {
        inside.add(n);
        q.push(n);
      }
    }
  }
  const live = pullFrom(size, inside, new Set([...goals, ...sinks]));
  const spare = boxes.length - goals.size - sinks.size;
  const liveBy = new Map<Sort, ReadonlySet<number>>();
  for (const sort of new Set(boxSort)) {
    const own = [...goals].filter((g) => (goalSort.get(g) ?? 0) === sort);
    liveBy.set(sort, pullFrom(size, inside, new Set([...own, ...sinks])));
  }
  return {
    W,
    H,
    walls,
    goals,
    boxes,
    player,
    inside,
    live,
    plates,
    gates,
    sinks,
    doors,
    spare,
    boxSort,
    goalSort,
    liveBy,
  };
}

/**
 * Rückwärts ziehen (von Zielen und Luken): Von k aus kann eine Kiste auf b = nb(k, d) nach k geschoben werden, wenn die Figur auf
 * p = nb(k, d, 2) steht und b und p begehbar sind. Liefert die Felder, die so ein Ziel erreichen.
 */
function pullFrom(size: Pick<Level, 'W' | 'H'>, inside: ReadonlySet<number>, goals: ReadonlySet<number>): Set<number> {
  const live = new Set(goals);
  const q = [...goals];
  for (let k = q.pop(); k !== undefined; k = q.pop()) {
    for (const d of D4) {
      const b = nb(size, k, d);
      const p = nb(size, k, d, 2);
      if (b >= 0 && p >= 0 && inside.has(b) && inside.has(p) && !live.has(b)) {
        live.add(b);
        q.push(b);
      }
    }
  }
  return live;
}

/** Ist die Schranke offen? Ja, solange auf einem Schalter eine Kiste steht */
export function gateOpen(L: Pick<Level, 'plates'>, boxes: ReadonlySet<number>): boolean {
  for (const k of L.plates) if (boxes.has(k)) return true;
  return false;
}

/** Ist das Tor offen? Ja, sobald alle Luken voll sind */
export const doorOpen = (L: Pick<Level, 'sinks'>, filled: readonly number[]): boolean =>
  L.sinks.size > 0 && filled.length >= L.sinks.size;

/** Ist k eine Luke, die noch offen (leer) ist? */
export const openSink = (L: Pick<Level, 'sinks'>, filled: readonly number[], k: number): boolean =>
  L.sinks.has(k) && !filled.includes(k);

type Elements = Pick<Level, 'plates' | 'gates' | 'sinks' | 'doors'>;

/**
 * Was der Figur im Weg steht: die Kisten, jede geschlossene Schranke, jedes geschlossene Tor und jede offene Luke.
 * Ohne Element dieselbe Menge
 */
export function blockers(L: Elements, boxes: ReadonlySet<number>, filled: readonly number[] = []): ReadonlySet<number> {
  const gates = L.gates.size > 0 && !gateOpen(L, boxes);
  const doors = L.doors.size > 0 && !doorOpen(L, filled);
  const sinks = filled.length < L.sinks.size;
  if (!gates && !doors && !sinks) return boxes;
  const out = new Set(boxes);
  if (gates) for (const k of L.gates) out.add(k);
  if (doors) for (const k of L.doors) out.add(k);
  for (const k of L.sinks) if (!filled.includes(k)) out.add(k);
  return out;
}

/** Kann keine Kiste auf k geschoben werden? Kiste, geschlossene Schranke oder geschlossenes Tor; eine offene Luke geht */
export const pushBlocked = (L: Elements, boxes: ReadonlySet<number>, filled: readonly number[], k: number): boolean =>
  boxes.has(k) || (L.gates.has(k) && !gateOpen(L, boxes)) || (L.doors.has(k) && !doorOpen(L, filled));

/** Gelöst: Auf jedem Ziel steht eine Kiste seiner Sorte (übrige Kisten dürfen stehen, wo sie wollen) */
export function solved(L: Pick<Level, 'goals' | 'goalSort' | 'boxSort'>, boxes: readonly number[]): boolean {
  for (const k of L.goals) {
    const id = boxes.indexOf(k);
    if (id < 0 || !fits(L, id, k)) return false;
  }
  return true;
}

/**
 * Sitzt eine Kiste (id) auf k fest? Nur, wenn jede Kiste ein Ziel oder eine Luke braucht (keine übrige Kiste) und von k
 * keins ihrer Sorte mehr erreichbar ist; eine eingesackte Kiste nie. Ohne id: eine Kiste ohne Sorte
 */
export const stuckAt = (
  L: Pick<Level, 'goals' | 'goalSort' | 'boxSort' | 'live' | 'liveBy' | 'spare'>,
  k: number,
  id = -1,
): boolean => {
  if (k === SUNK || L.spare > 0) return false;
  if (id < 0) return !L.goals.has(k) && !L.live.has(k);
  return !fits(L, id, k) && !liveFor(L, id).has(k);
};

export type CellType = 'out' | 'wall' | 'floor';

/** Art eines Feldes: außerhalb des Rechtecks oder der Mauern 'out', sonst Wand oder Boden */
export function cellType(L: Level): (r: number, c: number) => CellType {
  return (r, c) => {
    if (r < 0 || c < 0 || r >= L.H || c >= L.W) return 'out';
    const k = r * L.W + c;
    if (L.walls.has(k)) return 'wall';
    return L.inside.has(k) ? 'floor' : 'out';
  };
}

/** Ein Schritt einer LURD-Lösung: Großbuchstabe = Schub, Kleinbuchstabe = Laufschritt */
export interface LurdStep {
  readonly dir: Dir;
  readonly push: boolean;
}

const LURD: Readonly<Record<string, Dir>> = { u: DIRS.up, d: DIRS.down, l: DIRS.left, r: DIRS.right };

export function parseLurd(sol: string): LurdStep[] {
  return [...sol].map((ch) => {
    const dir = LURD[ch.toLowerCase()];
    if (!dir) throw new Error(`Unbekannter Zug „${ch}“ in der Lösung`);
    return { dir, push: ch !== ch.toLowerCase() };
  });
}
