// Suche und Löser: erreichbare Felder, kürzester Laufweg und A* über Schübe. Rein und browser-sicher. Geschlossene
// Schranken und Tore sind für Figur und Kiste eine Mauer, eine offene Luke nur für die Figur (blockers, pushBlocked in
// level.ts); eine Kiste in der Luke sackt ein (SUNK) und füllt sie. Fracht mit Sorte zählt nur auf Zielen ihrer Sorte.
import {
  D4,
  type Dir,
  type Level,
  SUNK,
  blockers,
  liveFor,
  nb,
  openSink,
  opposite,
  pushBlocked,
  solved,
} from './level';

/** Grenze für Tipp und „Lösung zeigen“ (bekannte Stellungen) */
export const SOLVE_CAP = 60000;
/** Grenze für die Prüfung nach jedem Schub, ob es noch aufgeht */
export const CHECK_CAP = 20000;

/** Felder, die die Figur von p aus erreicht (alles in boxSet ist Hindernis, meist blockers()) */
export function reach(L: Level, boxSet: ReadonlySet<number>, p: number): Set<number> {
  const seen = new Set([p]);
  const q = [p];
  for (let k = q.pop(); k !== undefined; k = q.pop()) {
    for (const d of D4) {
      const n = nb(L, k, d);
      if (n >= 0 && L.inside.has(n) && !boxSet.has(n) && !seen.has(n)) {
        seen.add(n);
        q.push(n);
      }
    }
  }
  return seen;
}

/**
 * Kürzester Laufweg ohne Schieben (Breitensuche in D4-Reihenfolge), alles in boxSet ist Hindernis (meist blockers()):
 * [] wenn schon da, null wenn unerreichbar
 */
export function findPath(L: Level, boxSet: ReadonlySet<number>, from: number, to: number): Dir[] | null {
  if (from === to) return [];
  const prev = new Map<number, readonly [number, Dir] | null>([[from, null]]);
  const q = [from];
  for (let h = 0; h < q.length; h++) {
    const k = q[h]!;
    for (const d of D4) {
      const n = nb(L, k, d);
      if (n < 0 || !L.inside.has(n) || boxSet.has(n) || prev.has(n)) continue;
      prev.set(n, [k, d]);
      if (n === to) return pathTo(prev, n);
      q.push(n);
    }
  }
  return null;
}

function pathTo(prev: ReadonlyMap<number, readonly [number, Dir] | null>, end: number): Dir[] {
  const out: Dir[] = [];
  for (let step = prev.get(end); step; step = prev.get(step[0])) out.push(step[1]);
  return out.reverse();
}

/** Schubdistanz jedes Feldes zum nächsten Ziel (leeres Feld, rückwärts gezogen): Grundlage der A*-Schätzung */
export function goalDist(L: Level): Map<number, number> {
  const dist = new Map([...L.goals].map((g) => [g, 0]));
  const q = [...L.goals];
  for (let h = 0; h < q.length; h++) {
    const k = q[h]!;
    const dk = dist.get(k)!;
    for (const d of D4) {
      const b = nb(L, k, d);
      const p = nb(L, k, d, 2);
      if (b >= 0 && p >= 0 && L.inside.has(b) && L.inside.has(p) && !dist.has(b)) {
        dist.set(b, dk + 1);
        q.push(b);
      }
    }
  }
  return dist;
}

/** Erster Schub einer schubkürzesten Lösung, schon gelöst, Suche zu groß, oder null = unlösbar */
export type Solution = { readonly done: true } | { readonly box: number; readonly d: Dir } | { readonly unknown: true };
type FirstPush = { readonly box: number; readonly d: Dir };

interface Node {
  readonly f: number;
  readonly g: number;
  readonly arr: readonly number[];
  /** volle Luken */
  readonly fl: readonly number[];
  readonly p: number;
  readonly first: FirstPush | null;
  readonly goal: boolean;
}

/** Binärer Min-Heap auf f, ohne Gleichstands-Regel (wie im Entwurf: Reihenfolge bestimmt die erste Lösung) */
class Heap {
  private readonly items: Node[] = [];

  push(x: Node): void {
    const heap = this.items;
    heap.push(x);
    let i = heap.length - 1;
    while (i > 0) {
      const j = (i - 1) >> 1;
      const parent = heap[j]!;
      if (parent.f <= x.f) break;
      heap[i] = parent;
      i = j;
    }
    heap[i] = x;
  }

  pop(): Node | undefined {
    const heap = this.items;
    const top = heap[0];
    if (!top) return undefined;
    const last = heap.pop()!;
    const n = heap.length;
    if (!n) return top;
    let i = 0;
    for (;;) {
      const m = this.smallerChild(i, last.f, n);
      if (m === i) break;
      heap[i] = heap[m]!;
      i = m;
    }
    heap[i] = last;
    return top;
  }

  private smallerChild(i: number, f: number, n: number): number {
    const l = 2 * i + 1;
    const r = l + 1;
    let m = i;
    let mv = f;
    if (l < n && this.items[l]!.f < mv) {
      m = l;
      mv = this.items[l]!.f;
    }
    if (r < n && this.items[r]!.f < mv) m = r;
    return m;
  }
}

/** Schubdistanz jedes Feldes zu jedem einzelnen Ziel: Schätzung für Level mit übrigen Kisten */
export function goalDistEach(L: Level): Map<number, number>[] {
  return [...L.goals].map((g) => goalDist({ ...L, goals: new Set([g]) }));
}

const estCache = new WeakMap<Level, (arr: readonly number[]) => number>();

/** Hat das Level Fracht mit Sorte? */
const sorted_ = (L: Level): boolean => L.boxSort.some((s) => s !== 0);

/**
 * A*-Schätzung, unterschätzt nie: Summe der Zielabstände der Kisten; mit übrigen Kisten oder Luken für jedes Ziel der
 * Abstand der nächsten Kiste, weil nicht jede Kiste ein Ziel braucht. Eingesackte Kisten (SUNK) zählen nicht
 */
function estimator(L: Level): (arr: readonly number[]) => number {
  let est = estCache.get(L);
  if (!est)
    estCache.set(
      L,
      (est = sorted_(L)
        ? estimateSorted(L)
        : L.spare > 0 || L.sinks.size > 0
          ? estimateEach(goalDistEach(L))
          : estimate(goalDist(L))),
    );
  return est;
}

/** Ergebnis samt Arbeit: wie viele Stellungen die Suche kennengelernt hat (für Tests ohne Wanduhr) */
export interface SolveRun {
  readonly result: Solution | null;
  readonly states: number;
  /** Schübe der gefundenen Lösung (schubkürzest); 0, wenn schon gelöst; null ohne Lösung */
  readonly pushes: number | null;
}

/**
 * A* über Schübe; die Figur wird auf das kleinste Feld ihrer Region normalisiert. Die Schätzung „Summe der
 * Zielabstände“ unterschätzt nie, also ist die Lösung schubkürzest. Schübe auf Felder außerhalb von live entfallen.
 * Eine Stellung sind Kisten, volle Luken (`filled`) und die Region der Figur. Kennt die Suche mehr als cap
 * Stellungen, gibt sie auf ({ unknown }).
 */
export function solveRun(
  L: Level,
  boxes: readonly number[],
  p: number,
  cap = SOLVE_CAP,
  filled: readonly number[] = [],
): SolveRun {
  const done = (arr: readonly number[]) => solved(L, arr);
  if (done(boxes)) return { result: { done: true }, states: 0, pushes: 0 };
  const est = estimator(L);
  const best = new Map([[keyOf(L, boxes, filled, norm(L, boxes, filled, p)), 0]]);
  const heap = new Heap();
  heap.push({ f: est(boxes), g: 0, arr: boxes, fl: filled, p, first: null, goal: false });
  for (let s = heap.pop(); s; s = heap.pop()) {
    if (s.goal) return { result: s.first, states: best.size, pushes: s.g };
    const set = new Set(s.arr);
    const R = reach(L, blockers(L, set, s.fl), s.p);
    for (let bi = 0; bi < s.arr.length; bi++) {
      for (const d of D4) {
        const next = pushed(L, s, bi, d, set, R);
        if (!next) continue;
        const [na, nf] = next;
        const b = s.arr[bi]!;
        const key = keyOf(L, na, nf, norm(L, na, nf, b));
        const g = s.g + 1;
        const known = best.get(key);
        if (known !== undefined && known <= g) continue;
        best.set(key, g);
        if (best.size > cap) return { result: { unknown: true }, states: best.size, pushes: null };
        const h = est(na);
        if (h === Infinity) continue;
        heap.push({ f: g + h, g, arr: na, fl: nf, p: b, first: s.first ?? { box: bi, d }, goal: h === 0 && done(na) });
      }
    }
  }
  return { result: null, states: best.size, pushes: null };
}

/** Erster Schub einer schubkürzesten Lösung (siehe solveRun) */
export function solve(
  L: Level,
  boxes: readonly number[],
  p: number,
  cap = SOLVE_CAP,
  filled: readonly number[] = [],
): Solution | null {
  return solveRun(L, boxes, p, cap, filled).result;
}

/**
 * Kisten und volle Luken nach einem Schub von Kiste bi in Richtung d, oder null, wenn der Schub nicht geht (auch
 * gegen eine geschlossene Schranke oder ein geschlossenes Tor) oder ins Aus führt; ohne übrige Kisten ist jedes Feld
 * außerhalb von live ein Aus. In eine offene Luke sackt die Kiste ein
 */
function pushed(
  L: Level,
  s: Pick<Node, 'arr' | 'fl'>,
  bi: number,
  d: Dir,
  set: ReadonlySet<number>,
  R: ReadonlySet<number>,
): [number[], readonly number[]] | null {
  const b = s.arr[bi]!;
  if (b === SUNK) return null;
  const from = nb(L, b, opposite(d));
  const to = nb(L, b, d);
  if (from < 0 || to < 0 || !R.has(from) || !L.inside.has(to) || pushBlocked(L, set, s.fl, to)) return null;
  if (L.spare <= 0 && !liveFor(L, bi).has(to)) return null;
  const na = s.arr.slice();
  if (openSink(L, s.fl, to)) {
    na[bi] = SUNK;
    return [na, [...s.fl, to]];
  }
  na[bi] = to;
  return [na, s.fl];
}

function estimate(gd: ReadonlyMap<number, number>): (arr: readonly number[]) => number {
  return (arr) => {
    let s = 0;
    for (const k of arr) {
      const v = gd.get(k);
      if (v === undefined) return Infinity;
      s += v;
    }
    return s;
  };
}

/**
 * Schätzung für Fracht mit Sorte: Summe der Abstände jeder Kiste zum nächsten Ziel ihrer Sorte (jede Sorte hat so
 * viele Ziele wie Kisten, ohne Luken und übrige Kisten)
 */
function estimateSorted(L: Level): (arr: readonly number[]) => number {
  const bySort = new Map<number, Map<number, number>>();
  for (const sort of new Set(L.boxSort)) {
    const own = [...L.goals].filter((g) => (L.goalSort.get(g) ?? 0) === sort);
    bySort.set(sort, goalDist({ ...L, goals: new Set(own) }));
  }
  const per = L.boxSort.map((sort) => bySort.get(sort)!);
  return (arr) => {
    let s = 0;
    for (let i = 0; i < arr.length; i++) {
      const v = per[i]!.get(arr[i]!);
      if (v === undefined) return Infinity;
      s += v;
    }
    return s;
  };
}

function estimateEach(each: readonly ReadonlyMap<number, number>[]): (arr: readonly number[]) => number {
  return (arr) => {
    let s = 0;
    for (const dm of each) {
      let m = Infinity;
      for (const k of arr) {
        const v = dm.get(k);
        if (v !== undefined && v < m) m = v;
      }
      if (m === Infinity) return Infinity;
      s += m;
    }
    return s;
  };
}

/**
 * Region der Figur als kleinstes Feld darin. Steht die Figur auf der geschlossenen Schranke (sie hat gerade eine Kiste
 * von dort geschoben), ist das eine eigene Stellung: Von dort kann sie noch schieben, wohin sie nach einem Schritt nicht
 * mehr zurückkommt. Sie bekommt einen eigenen, negativen Schlüssel statt der Region daneben
 */
function norm(L: Level, arr: readonly number[], filled: readonly number[], p: number): number {
  const block = blockers(L, new Set(arr), filled);
  if (block.has(p)) return -1 - p;
  let m = Infinity;
  for (const k of reach(L, block, p)) if (k < m) m = k;
  return m;
}

const sorted = (xs: readonly number[]) =>
  xs
    .slice()
    .sort((a, b) => a - b)
    .join(',');

/** Schlüssel einer Stellung: Kisten gleicher Sorte sind austauschbar, Kisten verschiedener Sorte nicht */
function keyOf(L: Level, arr: readonly number[], filled: readonly number[], n: number): string {
  const tagged = sorted_(L) ? arr.map((k, i) => k * 4 + (L.boxSort[i] ?? 0)) : arr;
  return `${sorted(tagged)}|${sorted(filled)}|${n}`;
}
