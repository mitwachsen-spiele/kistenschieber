// Level-Generator (Issue #75), mit dem Kapitel 3 entstand: ein Raum aus Rechtecken, Ziele beieinander, dann eine
// Rückwärts-Breitensuche von allen gelösten Stellungen. Ihre Schicht ist der schubkürzeste Abstand zur Lösung, also ist
// eine Stellung aus der tiefsten Schicht ein Level, das genau so viele Schübe braucht. Kisten gleicher Sorte sind
// austauschbar, Kisten verschiedener Sorte nicht (Sorte 0: reine Kisten). Schranke und Luke kennt er nicht.
// Gitter-Index k = r * W + c wie in level.ts.

/** Zufall zwischen 0 und 1, reproduzierbar */
export type Rng = () => number;

/** Mulberry32: gleicher Startwert, gleiche Level */
export function mulberry(seed: number): Rng {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const between = (rnd: Rng, a: number, b: number): number => a + Math.floor(rnd() * (b - a + 1));

export interface Room {
  readonly W: number;
  readonly H: number;
  /** Boden je Feld */
  readonly floor: readonly boolean[];
}

const around = (W: number, k: number): number[] => [k - W, k + W, k - 1, k + 1];

/** Sackgassen (Boden mit höchstens einem Nachbarn) zumauern, bis keine mehr da ist */
function fillDeadEnds(W: number, floor: boolean[]): void {
  for (let changed = true; changed;) {
    changed = false;
    for (let k = 0; k < floor.length; k++) {
      if (floor[k] && around(W, k).filter((m) => floor[m]).length <= 1) {
        floor[k] = false;
        changed = true;
      }
    }
  }
}

/** Erreicht man von einem Bodenfeld aus jedes andere? */
function connected(W: number, floor: readonly boolean[], cells: readonly number[]): boolean {
  const first = cells[0];
  if (first === undefined) return false;
  const seen = new Set([first]);
  const q = [first];
  for (let k = q.pop(); k !== undefined; k = q.pop()) {
    for (const m of around(W, k))
      if (floor[m] && !seen.has(m)) {
        seen.add(m);
        q.push(m);
      }
  }
  return seen.size === cells.length;
}

/** Raum aus drei bis fünf Rechtecken mit ein paar Pfeilern, höchstens 10 × 9; null, wenn er nicht taugt */
export function makeRoom(rnd: Rng): Room | null {
  const W = between(rnd, 7, 10);
  const H = between(rnd, 6, 9);
  const floor: boolean[] = new Array<boolean>(W * H).fill(false);
  const rects = between(rnd, 3, 5);
  for (let i = 0; i < rects; i++) {
    const w = between(rnd, 2, Math.min(5, W - 2));
    const h = between(rnd, 2, Math.min(4, H - 2));
    const c = between(rnd, 1, W - 1 - w);
    const r = between(rnd, 1, H - 1 - h);
    for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) floor[y * W + x] = true;
  }
  const pillars = between(rnd, 1, 6);
  for (let i = 0; i < pillars; i++) floor[between(rnd, 1, H - 2) * W + between(rnd, 1, W - 2)] = false;
  fillDeadEnds(W, floor);
  const cells = floor.flatMap((f, k) => (f ? [k] : []));
  if (cells.length < 18 || cells.length > 40 || !connected(W, floor, cells)) return null;
  return { W, H, floor };
}

/** Ziele: n Felder nahe einem zufälligen Feld, mal dicht wie ein Lagerplatz, mal locker */
export function placeGoals(room: Room, n: number, rnd: Rng): number[] {
  const { W } = room;
  const cells = room.floor.flatMap((f, k) => (f ? [k] : []));
  const center = cells[Math.floor(rnd() * cells.length)] ?? 0;
  const dist = (k: number) =>
    Math.abs((k % W) - (center % W)) + Math.abs(Math.floor(k / W) - Math.floor(center / W)) + rnd() * 1.5;
  const near = cells
    .map((k) => [k, dist(k)] as const)
    .sort((a, b) => a[1] - b[1])
    .slice(0, rnd() < 0.5 ? n + 2 : n + 8)
    .map(([k]) => k);
  for (let i = near.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [near[i], near[j]] = [near[j]!, near[i]!];
  }
  return near.slice(0, n);
}

/** Sorten der Kisten: Mischungen aus Kaffee (1), Tee (2) und Gewürzen (3), 0 = reine Kisten */
export function sortMix(n: number, sorted: boolean, rnd: Rng): number[] {
  if (!sorted) return new Array<number>(n).fill(0);
  const mixes =
    n === 4
      ? [
          [1, 1, 2, 2],
          [1, 1, 2, 3],
          [1, 2, 2, 3],
        ]
      : [
          [1, 1, 2, 2, 3],
          [1, 1, 1, 2, 2],
          [1, 2, 2, 3, 3],
        ];
  return [...(mixes[Math.floor(rnd() * mixes.length)] ?? mixes[0]!)].slice(0, n);
}

/** Eine Stellung der Suche: Kisten (je Sorte sortiert) und Region der Figur (kleinstes Feld) */
interface Pos {
  readonly b: readonly number[];
  readonly p: number;
}

/** Was die Suche über ein Feld wissen muss */
interface Space {
  readonly room: Room;
  /** Sorte je Kiste, Kisten nach Sorte gruppiert */
  readonly boxSort: readonly number[];
}

/** Kisten je Sorte aufsteigend: austauschbare Kisten geben denselben Schlüssel */
function canon(S: Space, b: readonly number[]): number[] {
  const out = b.slice();
  for (let i = 0; i < out.length;) {
    let j = i;
    while (j < out.length && S.boxSort[j] === S.boxSort[i]) j++;
    const seg = out.slice(i, j).sort((x, y) => x - y);
    for (let t = i; t < j; t++) out[t] = seg[t - i]!;
    i = j;
  }
  return out;
}

/** Felder, die die Figur von p aus erreicht */
export function region(room: Room, b: readonly number[], p: number): number[] {
  const set = new Set(b);
  const seen = new Set([p]);
  const q = [p];
  for (let k = q.pop(); k !== undefined; k = q.pop()) {
    for (const m of around(room.W, k))
      if (room.floor[m] && !set.has(m) && !seen.has(m)) {
        seen.add(m);
        q.push(m);
      }
  }
  return [...seen];
}

const keyOf = (x: Pos): string => `${x.b.join(',')}|${x.p}`;

/** Gelöste Stellungen: Kisten auf ihren Zielen, die Figur in jeder freien Region */
function solvedPositions(S: Space, goals: readonly number[]): Pos[] {
  const b = canon(S, goals);
  const taken = new Set(b);
  const covered = new Set<number>();
  const out: Pos[] = [];
  S.room.floor.forEach((f, c) => {
    if (!f || taken.has(c) || covered.has(c)) return;
    const reg = region(S.room, b, c);
    for (const k of reg) covered.add(k);
    out.push({ b, p: Math.min(...reg) });
  });
  return out;
}

/** Alle Stellungen einen Zug rückwärts (die Figur zieht eine Kiste zu sich) */
function pulls(S: Space, x: Pos): Pos[] {
  const { room } = S;
  const set = new Set(x.b);
  const out: Pos[] = [];
  for (const pc of region(room, x.b, x.p)) {
    for (const d of [-room.W, room.W, -1, 1]) {
      const bi = x.b.indexOf(pc + d);
      const to = pc - d;
      if (bi < 0 || !room.floor[to] || set.has(to)) continue;
      const nb = x.b.slice();
      nb[bi] = pc;
      const b = canon(S, nb);
      out.push({ b, p: Math.min(...region(room, b, to)) });
    }
  }
  return out;
}

/** Tiefste Schicht der Rückwärtssuche */
export interface Deepest {
  readonly depth: number;
  readonly layer: readonly Pos[];
  /** bekannte Stellungen */
  readonly explored: number;
}

/**
 * Rückwärts-Breitensuche bis die Schichten leer sind oder cap Stellungen bekannt sind; dann zählt die letzte
 * vollständige Schicht (ihre Tiefe ist exakt)
 */
export function deepest(S: Space, goals: readonly number[], cap: number): Deepest {
  let frontier = solvedPositions(S, goals);
  const seen = new Set(frontier.map(keyOf));
  let last = frontier;
  let depth = 0;
  while (frontier.length) {
    const next: Pos[] = [];
    for (const x of frontier)
      for (const y of pulls(S, x)) {
        const k = keyOf(y);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push(y);
      }
    if (seen.size >= cap || !next.length) break;
    last = next;
    frontier = next;
    depth++;
  }
  return { depth, layer: last, explored: seen.size };
}

/** XSB des Levels: Kisten b mit ihren Sorten, Ziele mit Sorten, Figur auf p; reine Kisten als $ und . */
export function toXsb(
  room: Room,
  b: readonly number[],
  boxSort: readonly number[],
  goals: ReadonlyMap<number, number>,
  p: number,
): string {
  const rows: string[] = [];
  for (let r = 0; r < room.H; r++) {
    let s = '';
    for (let c = 0; c < room.W; c++) {
      const k = r * room.W + c;
      const bi = b.indexOf(k);
      const gs = goals.get(k);
      if (!room.floor[k]) s += '#';
      else if (k === p) s += '@';
      else if (bi >= 0) s += '$abc'[boxSort[bi] ?? 0];
      else if (gs !== undefined) s += '.ABC'[gs];
      else s += ' ';
    }
    rows.push(s);
  }
  return trim(rows);
}

/** Reihen und Spalten aus reiner Wand am Rand weg, außen bleibt eine Wand */
export function trim(rows: readonly string[]): string {
  const W = rows[0]?.length ?? 0;
  const used = rows.map((r) => /[^#]/.test(r));
  const cols = Array.from({ length: W }, (_, c) => rows.some((r) => r[c] !== '#'));
  const r0 = Math.max(0, used.indexOf(true) - 1);
  const r1 = Math.min(rows.length - 1, used.lastIndexOf(true) + 1);
  const c0 = Math.max(0, cols.indexOf(true) - 1);
  const c1 = Math.min(W - 1, cols.lastIndexOf(true) + 1);
  return rows
    .slice(r0, r1 + 1)
    .map((r) => r.slice(c0, c1 + 1))
    .join('\n');
}

/** Ein erzeugtes Level vor der Gegenprüfung */
export interface Draft {
  readonly xsb: string;
  /** schubkürzeste Lösung laut Rückwärtssuche */
  readonly depth: number;
  readonly explored: number;
}

export interface GenOptions {
  readonly boxes: number;
  /** mit Sorten (Fracht) oder reine Kisten */
  readonly sorted: boolean;
  /** Grenze der Rückwärtssuche (bekannte Stellungen) */
  readonly cap: number;
}

/** Ein Versuch: Raum, Ziele, Sorten, tiefste Stellung ohne Kiste auf einem Ziel; null, wenn nichts taugt */
export function draft(rnd: Rng, o: GenOptions): Draft | null {
  const room = makeRoom(rnd);
  if (!room) return null;
  const goals = placeGoals(room, o.boxes, rnd);
  if (goals.length < o.boxes) return null;
  const pairs = sortMix(o.boxes, o.sorted, rnd)
    .map((s, i) => [s, goals[i]!] as const)
    .sort((a, b) => a[0] - b[0]);
  const S: Space = { room, boxSort: pairs.map(([s]) => s) };
  const res = deepest(
    S,
    pairs.map(([, g]) => g),
    o.cap,
  );
  const goalSet = new Set(goals);
  const free = res.layer.filter((x) => x.b.every((k) => !goalSet.has(k)));
  const pick = free[Math.floor(rnd() * free.length)];
  if (!pick || res.depth === 0) return null;
  const reg = region(room, pick.b, pick.p);
  const player = reg[Math.floor(rnd() * reg.length)] ?? pick.p;
  const xsb = toXsb(room, pick.b, S.boxSort, new Map(pairs.map(([s, g]) => [g, s])), player);
  return { xsb, depth: res.depth, explored: res.explored };
}
