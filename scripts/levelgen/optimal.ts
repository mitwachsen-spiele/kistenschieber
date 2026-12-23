// Zugkürzeste Lösung eines Levels (Issue #75) für `sol` und `moves` in levels.ts: Dijkstra über Schübe, eine Kante ist
// der kürzeste Laufweg hinter die Kiste plus der Schub; bei gleich vielen Zügen gewinnt die mit weniger Schüben. Kisten
// auf Feldern, von denen sie kein Ziel ihrer Sorte mehr erreichen, fallen weg. Nur reine Kisten und Fracht nach Sorte,
// keine Schranke und keine Luke.
import { type Level, D4, liveFor, nb, opposite, parseLevel, solved } from '../../src/lib/games/sokoban/level.ts';

export interface Optimal {
  /** LURD, Großbuchstabe = Schub */
  readonly sol: string;
  readonly moves: number;
  readonly pushes: number;
}

interface Node {
  readonly b: readonly number[];
  readonly p: number;
  readonly g: number;
  readonly pu: number;
  readonly key: string;
}

const LETTER = ['u', 'd', 'l', 'r'] as const;

/** Min-Heap nach Zügen, dann Schüben */
class Queue {
  private readonly items: Node[] = [];

  private static less(a: Node, b: Node): boolean {
    return a.g < b.g || (a.g === b.g && a.pu < b.pu);
  }

  push(x: Node): void {
    const h = this.items;
    let i = h.push(x) - 1;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if (!Queue.less(x, h[j]!)) break;
      h[i] = h[j]!;
      i = j;
    }
    h[i] = x;
  }

  pop(): Node | undefined {
    const h = this.items;
    const top = h[0];
    const last = h.pop();
    if (!h.length || !last) return top;
    let i = 0;
    for (;;) {
      let m = i;
      let mv = last;
      for (const c of [2 * i + 1, 2 * i + 2])
        if (c < h.length && Queue.less(h[c]!, mv)) {
          m = c;
          mv = h[c]!;
        }
      if (m === i) break;
      h[i] = h[m]!;
      i = m;
    }
    h[i] = last;
    return top;
  }
}

/** Kürzeste Laufwege der Figur von p aus (als LURD), Kisten sind Hindernis */
function walks(L: Level, b: readonly number[], p: number): Map<number, string> {
  const set = new Set(b);
  const dist = new Map([[p, '']]);
  const q = [p];
  for (let h = 0; h < q.length; h++) {
    const k = q[h]!;
    D4.forEach((d, i) => {
      const m = nb(L, k, d);
      if (m < 0 || !L.inside.has(m) || set.has(m) || dist.has(m)) return;
      dist.set(m, dist.get(k)! + LETTER[i]!);
      q.push(m);
    });
  }
  return dist;
}

/** Zugkürzeste Lösung, oder null, wenn es keine gibt oder mehr als cap Stellungen nötig wären */
export function moveOptimal(xsb: string, cap = 4_000_000): Optimal | null {
  const L = parseLevel(xsb);
  const tag = (b: readonly number[]) =>
    b
      .map((k, i) => k * 4 + (L.boxSort[i] ?? 0))
      .sort((x, y) => x - y)
      .join(',');
  const best = new Map<string, number>();
  const prev = new Map<string, readonly [string | null, string]>();
  const q = new Queue();
  const k0 = `${tag(L.boxes)}|${L.player}`;
  best.set(k0, 0);
  prev.set(k0, [null, '']);
  q.push({ b: L.boxes, p: L.player, g: 0, pu: 0, key: k0 });
  for (let n = q.pop(); n; n = q.pop()) {
    if (best.get(n.key)! < n.g) continue;
    if (solved(L, n.b)) return { sol: path(prev, n.key), moves: n.g, pushes: n.pu };
    const dist = walks(L, n.b, n.p);
    const set = new Set(n.b);
    n.b.forEach((b, bi) =>
      D4.forEach((d, i) => {
        const walk = dist.get(nb(L, b, opposite(d)));
        const to = nb(L, b, d);
        if (walk === undefined || to < 0 || !L.inside.has(to) || set.has(to) || !liveFor(L, bi).has(to)) return;
        const moved = n.b.slice();
        moved[bi] = to;
        const key = `${tag(moved)}|${b}`;
        const g = n.g + walk.length + 1;
        if ((best.get(key) ?? Infinity) <= g) return;
        best.set(key, g);
        prev.set(key, [n.key, walk + LETTER[i]!.toUpperCase()]);
        q.push({ b: moved, p: b, g, pu: n.pu + 1, key });
      }),
    );
    if (best.size > cap) return null;
  }
  return null;
}

function path(prev: ReadonlyMap<string, readonly [string | null, string]>, end: string): string {
  let s = '';
  for (let cur: string | null = end; cur;) {
    const step: readonly [string | null, string] = prev.get(cur)!;
    s = step[1] + s;
    cur = step[0];
  }
  return s;
}
