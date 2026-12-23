import { describe, expect, it } from 'vitest';
import {
  type Dir,
  SUNK,
  blockers,
  goalSortAt,
  nb,
  openSink,
  opposite,
  parseLevel,
  parseLurd,
  pushBlocked,
  solved,
} from '../../lib/games/sokoban/level';
import { CHECK_CAP, SOLVE_CAP, findPath, solve, solveRun } from '../../lib/games/sokoban/solver';
import { AUTO_SLOWER, DURATION, busy, dirKey, newGame, showSolution, tick, tip } from '../../lib/games/sokoban/state';
import { LEVELS, isOpen, openCount, opensAt } from './levels';
import { solverCheck } from './packs';

type L = ReturnType<typeof parseLevel>;
/** Stellung beim Nachspielen: Kisten (SUNK = eingesackt), volle Luken, Figur */
interface S {
  boxes: number[];
  filled: number[];
  p: number;
}
const start = (L: L): S => ({ boxes: [...L.boxes], filled: [], p: L.player });

/**
 * Ein Schritt nach den Sokoban-Regeln samt Schranke, Luke und Tor, unabhängig vom Spielzustand nachgebaut: laufen,
 * schieben (in eine offene Luke: einsacken) oder (null) geht nicht
 */
function step(L: L, s: S, d: Dir): { push: boolean } | null {
  const to = nb(L, s.p, d);
  if (to < 0 || !L.inside.has(to)) return null;
  const set = new Set(s.boxes);
  const bi = s.boxes.indexOf(to);
  if (bi < 0) {
    if (blockers(L, set, s.filled).has(to)) return null;
    s.p = to;
    return { push: false };
  }
  const behind = nb(L, to, d);
  if (behind < 0 || !L.inside.has(behind) || pushBlocked(L, set, s.filled, behind)) return null;
  if (openSink(L, s.filled, behind)) {
    s.boxes[bi] = SUNK;
    s.filled.push(behind);
  } else s.boxes[bi] = behind;
  s.p = to;
  return { push: true };
}

/** Die gespeicherte Lösung nachspielen; liefert die Stellung nach jedem Zug */
function replay(L: L, sol: string): S[] {
  const s = start(L);
  return parseLurd(sol).map((m, i) => {
    const r = step(L, s, m.dir);
    expect(r, `Zug ${i + 1} geht nicht`).not.toBeNull();
    expect(r!.push, `Zug ${i + 1}: Großbuchstabe genau bei Schub`).toBe(m.push);
    return { boxes: [...s.boxes], filled: [...s.filled], p: s.p };
  });
}

/**
 * Arbeit des Lösers von der Startstellung unter seiner Grenze im Spiel (bis Level 12 die Prüfung nach jedem Schub mit
 * 20000, ab Level 13 nur noch der Tipp mit 60000): bekannte Stellungen je Level (gemessen). Mehr heißt, der Löser ist
 * langsamer geworden; weniger ist erlaubt
 */
const STATES = [
  84, 62, 103, 220, 119, 236, 82, 216, 104, 122, 836, 291, 365, 677, 266, 2475, 4155, 16522, 8395, 10138, 2742, 3237,
  14101, 7662, 1824, 6949, 5858, 4728, 3590, 4164, 5642, 11787, 10107, 4569, 1352, 1873,
];

/** Titel von Kapitel 3 „Zollhof“ */
const ZOLLHOF = [
  'Zollhof',
  'Frachtbrief',
  'Plombe',
  'Kaffeesack',
  'Teeballen',
  'Pfeffersack',
  'Stempelbank',
  'Lagerschein',
  'Warenprobe',
  'Zollamt',
  'Freihafen',
  'Zollkutter',
];

const has = (el: string | undefined, x: 'schranke' | 'luke') => el === x || el === 'beides';

/** Dem Löser Schub für Schub folgen, jeden Laufweg und Schub nachgespielt; liefert die Zahl der Schübe bis zum Sieg */
function follow(L: L): number {
  const s = start(L);
  let pushes = 0;
  const next = () => solve(L, s.boxes, s.p, SOLVE_CAP, s.filled);
  for (let first = next(); first && 'box' in first; first = next()) {
    const b = s.boxes[first.box]!;
    const behind = nb(L, b, opposite(first.d));
    const walk = findPath(L, blockers(L, new Set(s.boxes), s.filled), s.p, behind);
    expect(walk, `Schub ${pushes + 1}: kein Weg hinter die Kiste`).not.toBeNull();
    for (const d of walk!) expect(step(L, s, d)?.push).toBe(false);
    expect(step(L, s, first.d)?.push, `Schub ${pushes + 1} geht nicht`).toBe(true);
    pushes++;
  }
  expect(solve(L, s.boxes, s.p, SOLVE_CAP, s.filled)).toEqual({ done: true });
  return pushes;
}
/** Grenze für die schubkürzeste Lösung eines Levels und seiner Fassungen ohne Element (nur im Test) */
const ELEMENT_CAP = 400_000;

describe('Level', () => {
  it('sind 36, nummeriert, mit id level-N, Titel bis 24 wörtlich aus dem Entwurf', () => {
    expect(LEVELS.map((l) => l.n)).toEqual(Array.from({ length: 36 }, (_, i) => i + 1));
    expect(LEVELS.map((l) => l.id)).toEqual(LEVELS.map((l) => `level-${l.n}`));
    expect(LEVELS.map((l) => l.title)).toEqual([
      'Anleger',
      'Poller',
      'Laufsteg',
      'Taurolle',
      'Ladekante',
      'Hafenbecken',
      'Schlagbaum',
      'Kaimauer',
      'Fischmarkt',
      'Lotsenhaus',
      'Leuchtfeuer',
      'Fährhaus',
      'Sackkarre',
      'Ladeluke',
      'Kaffeelager',
      'Gewürzboden',
      'Bodenluke',
      'Zollschuppen',
      'Seilwinde',
      'Waage',
      'Teekisten',
      'Kontor',
      'Packraum',
      'Kranhaus',
      ...ZOLLHOF,
    ]);
  });

  it.each(LEVELS)(
    'Level $n: höchstens 10 breit und 9 hoch; Kapitel 1 2 bis 3 Kisten, Kapitel 2 2 bis 5, Kapitel 3 4 bis 5',
    (l) => {
      const L = parseLevel(l.xsb);
      expect(L.W).toBeLessThanOrEqual(10);
      expect(L.H).toBeLessThanOrEqual(9);
      expect(L.boxes.length).toBeGreaterThanOrEqual(l.n <= 24 ? 2 : 4);
      expect(L.boxes.length).toBeLessThanOrEqual(l.n <= 12 ? 3 : 5);
    },
  );

  it.each(LEVELS)('Level $n: Elemente passen zu el; je Schalter eine Kiste mehr, je Luke eine Kiste dafür', (l) => {
    const L = parseLevel(l.xsb);
    expect(l.xsb).toMatch(l.el === 'fracht' ? /^[#@ abcABC\n]+$/ : /^[#.$*@+_Tv D\n]+$/);
    const gate = has(l.el, 'schranke');
    const sink = has(l.el, 'luke');
    expect([L.plates.size, L.gates.size]).toEqual(gate ? [1, 1] : [0, 0]);
    expect([L.sinks.size, L.doors.size]).toEqual(sink ? [1, 1] : [0, 0]);
    expect(L.spare).toBe(gate ? 1 : 0);
    expect(L.boxes.length).toBe(L.goals.size + L.sinks.size + L.spare);
  });

  it('Schranke ab Level 7, Luke ab Level 14, beides in 23 und 24, Fracht nach Sorte in ganz Kapitel 3', () => {
    expect(LEVELS.filter((l) => l.el === 'schranke').map((l) => l.n)).toEqual([7, 9, 11, 18, 20]);
    expect(LEVELS.filter((l) => l.el === 'luke').map((l) => l.n)).toEqual([14, 17, 22]);
    expect(LEVELS.filter((l) => l.el === 'beides').map((l) => l.n)).toEqual([23, 24]);
    expect(LEVELS.filter((l) => l.el === 'fracht').map((l) => l.n)).toEqual(
      Array.from({ length: 12 }, (_, i) => 25 + i),
    );
  });

  it.each(LEVELS.filter((l) => l.el === 'fracht'))(
    'Level $n: jede Kiste und jedes Ziel hat eine Sorte, je Sorte so viele Ziele wie Kisten, 2 bis 3 Sorten, keine Kiste startet auf einem Ziel',
    (l) => {
      const L = parseLevel(l.xsb);
      expect(L.boxSort.every((s) => s > 0)).toBe(true);
      expect([...L.goals].every((g) => goalSortAt(L, g) > 0)).toBe(true);
      const sorts = new Set(L.boxSort);
      expect(sorts.size).toBeGreaterThanOrEqual(2);
      expect(sorts.size).toBeLessThanOrEqual(3);
      for (const s of sorts)
        expect([...L.goals].filter((g) => goalSortAt(L, g) === s).length).toBe(L.boxSort.filter((b) => b === s).length);
      expect(L.boxes.some((b) => L.goals.has(b))).toBe(false);
      expect(L.spare).toBe(0);
    },
  );

  it.each(LEVELS.filter((l) => has(l.el, 'schranke')))(
    'Level $n: ohne Kiste auf dem Schalter geht es nicht, die Schranke ist zu, die Lösung führt hindurch',
    (l) => {
      const L = parseLevel(l.xsb);
      const plate = [...L.plates][0]!;
      expect(L.boxes.includes(plate)).toBe(false);
      expect(blockers(L, new Set(L.boxes)).has([...L.gates][0]!)).toBe(true);
      const through = replay(L, l.sol).some((s) => L.gates.has(s.p) || s.boxes.some((b) => L.gates.has(b)));
      expect(through).toBe(true);
    },
  );

  it.each(LEVELS.filter((l) => has(l.el, 'luke')))(
    'Level $n: das Tor ist zu, bis die Luke voll ist; die Lösung füllt sie und geht durchs Tor',
    (l) => {
      const L = parseLevel(l.xsb);
      const door = [...L.doors][0]!;
      expect(blockers(L, new Set(L.boxes)).has(door)).toBe(true);
      expect(pushBlocked(L, new Set(L.boxes), [], door)).toBe(true);
      const states = replay(L, l.sol);
      const filledAt = states.findIndex((s) => s.filled.length === L.sinks.size);
      const throughAt = states.findIndex((s) => s.p === door || s.boxes.includes(door));
      expect(filledAt).toBeGreaterThanOrEqual(0);
      expect(throughAt).toBeGreaterThan(filledAt);
    },
  );

  it.each(LEVELS)('Level $n: sol gewinnt mit genau moves Zügen und pushes Schüben', (l) => {
    const L = parseLevel(l.xsb);
    const states = replay(L, l.sol);
    expect(states.length).toBe(l.moves);
    expect(states.filter((s, i) => s.boxes.join() !== (states[i - 1]?.boxes ?? L.boxes).join()).length).toBe(l.pushes);
    expect(solved(L, states.at(-1)!.boxes)).toBe(true);
  });

  it.each(LEVELS)('Level $n: der Löser findet von der Startstellung einen ersten Schub unter seiner Grenze', (l) => {
    const L = parseLevel(l.xsb);
    const run = solveRun(L, L.boxes, L.player, solverCheck('l', l.n) ? CHECK_CAP : SOLVE_CAP);
    expect(run.result).toHaveProperty('box');
    expect(run.states).toBeLessThanOrEqual(STATES[l.n - 1]!);
  });

  it.each(LEVELS)('Level $n: dem Löser Schub für Schub folgen gewinnt mit höchstens pushes Schüben', (l) => {
    expect(follow(parseLevel(l.xsb))).toBeLessThanOrEqual(l.pushes);
  });

  it.each(LEVELS.filter((l) => l.el === 'fracht'))(
    'Level $n: die Sorten tragen das Level, ohne sie wäre es kürzer',
    (l) => {
      const optimum = (xsb: string) => {
        const L = parseLevel(xsb);
        return solveRun(L, L.boxes, L.player, ELEMENT_CAP).pushes;
      };
      const pushes = optimum(l.xsb)!;
      expect(pushes).toBeLessThanOrEqual(l.pushes);
      expect(optimum(l.xsb.replace(/[abc]/g, '$').replace(/[ABC]/g, '.'))).toBeLessThan(pushes);
    },
  );

  it.each(LEVELS.filter((l) => l.n >= 13 && l.el && l.el !== 'fracht'))(
    'Level $n: das Element trägt das Level, ohne Schranke oder ohne Luke und Tor wäre es kürzer',
    (l) => {
      const optimum = (xsb: string) => {
        const L = parseLevel(xsb);
        return solveRun(L, L.boxes, L.player, ELEMENT_CAP).pushes;
      };
      const pushes = optimum(l.xsb)!;
      expect(pushes).toBeLessThanOrEqual(l.pushes);
      if (has(l.el, 'schranke')) expect(optimum(l.xsb.replace('T', ' '))).toBeLessThan(pushes);
      if (has(l.el, 'luke')) expect(optimum(l.xsb.replace('v', ' ').replace('D', ' '))).toBeLessThan(pushes);
    },
  );

  it.each(LEVELS)('Level $n: Tipp am Start wie solve(), „Lösung zeigen“ spielt sol bis zum Sieg', (l) => {
    const g0 = Object.freeze(newGame(parseLevel(l.xsb), { sol: l.sol }));
    const r = solve(g0.L, g0.boxes, g0.p);
    if (!r || !('box' in r)) throw new Error('Startstellung muss lösbar sein');
    expect(tip(g0)).toMatchObject({ sel: r.box, hint: { box: r.box, d: dirKey(r.d) }, msg: 'tip' });
    let t = 0;
    let g = Object.freeze(showSolution(g0, t));
    expect(g.a?.dur).toBe(DURATION[g.a!.kind] * AUTO_SLOWER);
    for (let i = 0; i < 1000 && busy(g); i++) g = Object.freeze(tick(g, (t += 1000)));
    expect(g).toMatchObject({ won: true, shownWin: true, moves: l.moves, pushes: l.pushes });
  });
});

describe('Adventskalender', () => {
  it('Level N geht am N. Dezember 2026 auf, Kapitel 3 ganz an Heiligabend', () => {
    expect(LEVELS.map((l) => l.opens)).toEqual(
      LEVELS.map((l) => `2026-12-${String(Math.min(l.n, 24)).padStart(2, '0')}`),
    );
  });

  it('um 0 Uhr deutscher Zeit (Winterzeit, UTC+1), unabhängig von der Uhr des Geräts', () => {
    for (const l of LEVELS) expect(opensAt(l.n)).toBe(Date.UTC(2026, 10, 29 + Math.min(l.n, 24), 23));
    const midnight = Date.UTC(2026, 10, 30, 23);
    expect(isOpen(1, midnight - 1)).toBe(false);
    expect(isOpen(1, midnight)).toBe(true);
    expect(isOpen(2, midnight)).toBe(false);
  });

  it('ein unbekanntes Level geht nie auf', () => {
    expect(opensAt(0)).toBe(Infinity);
    expect(opensAt(37)).toBe(Infinity);
    expect(isOpen(37, Date.UTC(2030, 0, 1))).toBe(false);
  });

  it('openCount: vor dem 1. Dezember keins, dann eins mehr pro Tag, an Heiligabend alle 36', () => {
    expect(openCount(Date.UTC(2026, 10, 27, 12))).toBe(0);
    expect(openCount(Date.UTC(2026, 10, 30, 23))).toBe(1);
    expect(openCount(Date.UTC(2026, 11, 3, 12))).toBe(3);
    expect(openCount(Date.UTC(2026, 11, 5, 23))).toBe(6);
    expect(openCount(Date.UTC(2026, 11, 6, 22, 59))).toBe(6);
    expect(openCount(Date.UTC(2026, 11, 6, 23))).toBe(7);
    expect(openCount(Date.UTC(2026, 11, 11, 23))).toBe(12);
    expect(openCount(Date.UTC(2026, 11, 23, 22, 59))).toBe(23);
    expect(openCount(Date.UTC(2026, 11, 23, 23))).toBe(36);
    expect(openCount(Date.UTC(2027, 0, 1))).toBe(36);
  });
});
