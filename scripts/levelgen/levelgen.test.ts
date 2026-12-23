import { describe, expect, it } from 'vitest';
import { parseLevel, parseLurd, solved } from '../../src/lib/games/sokoban/level.ts';
import { solveRun } from '../../src/lib/games/sokoban/solver.ts';
import { LEVELS } from '../../src/data/games/levels.ts';
import { type Draft, draft, mulberry, sortMix, trim } from './generate.ts';
import { moveOptimal } from './optimal.ts';
import { type Candidate, choose, entry, plain } from './pick.ts';

/** Erster brauchbarer Entwurf ab einem Startwert */
function firstDraft(seed: number, sorted: boolean): Draft {
  const rnd = mulberry(seed);
  for (let i = 0; i < 200; i++) {
    const d = draft(rnd, { boxes: 2, sorted, cap: 20_000 });
    if (d) return d;
  }
  throw new Error('kein Entwurf');
}

/** Die Lösung nachspielen (nur Laufen und Schieben, ohne Elemente) und prüfen, ob sie gewinnt */
function wins(xsb: string, sol: string): boolean {
  const L = parseLevel(xsb);
  const b = [...L.boxes];
  let p = L.player;
  for (const { dir, push } of parseLurd(sol)) {
    const to = p + dir[0] * L.W + dir[1];
    const bi = b.indexOf(to);
    if (L.walls.has(to) || bi >= 0 !== push) return false;
    if (bi >= 0) b[bi] = to + dir[0] * L.W + dir[1];
    p = to;
  }
  return solved(L, b);
}

describe('Generator', () => {
  it('mulberry: gleicher Startwert, gleiche Folge', () => {
    const a = mulberry(5);
    const b = mulberry(5);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(mulberry(6)()).not.toBe(mulberry(5)());
  });

  it('trim: Ränder aus reiner Wand fallen weg, eine Wand bleibt', () => {
    expect(trim(['######', '######', '##@ ##', '######', '######'])).toBe('####\n#@ #\n####');
  });

  it('sortMix: ohne Sorten nur 0, mit Sorten mindestens zwei Sorten', () => {
    const rnd = mulberry(1);
    expect(sortMix(4, false, rnd)).toEqual([0, 0, 0, 0]);
    for (const n of [4, 5]) {
      const m = sortMix(n, true, rnd);
      expect(m).toHaveLength(n);
      expect(new Set(m).size).toBeGreaterThanOrEqual(2);
    }
  });

  it.each([true, false])('draft (Sorten: %s): Tiefe der Rückwärtssuche = schubkürzeste Lösung des Lösers', (sorted) => {
    const d = firstDraft(3, sorted);
    const L = parseLevel(d.xsb);
    expect(L.W).toBeLessThanOrEqual(10);
    expect(L.H).toBeLessThanOrEqual(9);
    expect(L.boxes.some((k) => L.goals.has(k))).toBe(false);
    expect(L.boxSort.some((s) => s > 0)).toBe(sorted);
    expect(solveRun(L, L.boxes, L.player, 200_000).pushes).toBe(d.depth);
  });
});

describe('Zugkürzeste Lösung', () => {
  it.each([LEVELS[0]!, LEVELS[4]!, LEVELS[24]!, LEVELS[25]!])(
    'Level $n: so viele Züge wie gespeichert, gewinnt',
    (l) => {
      const m = moveOptimal(l.xsb)!;
      expect(m.moves).toBe(l.moves);
      expect(m.sol).toHaveLength(m.moves);
      expect([...m.sol].filter((c) => c !== c.toLowerCase())).toHaveLength(m.pushes);
      expect(wins(l.xsb, m.sol)).toBe(true);
    },
  );

  it('ohne Lösung null, über der Grenze null', () => {
    expect(moveOptimal('#####\n#@$.#\n#####')).toEqual({ sol: 'R', moves: 1, pushes: 1 });
    expect(moveOptimal('#####\n#$  #\n#@ .#\n#####')).toBeNull();
    expect(moveOptimal(LEVELS[24]!.xsb, 10)).toBeNull();
  });
});

describe('Auswahl und Ausgabe', () => {
  const c = (pushes: number, boxes: number, states = 100, xsb = `x${pushes}-${boxes}`): Candidate => ({
    xsb,
    pushes,
    states,
    plain: null,
    boxes,
  });

  it('plain: Fracht wird zu reinen Kisten', () => {
    expect(plain('#aB@bA#')).toBe('#$.@$.#');
  });

  it('choose: die meisten Schübe, höchstens fives mit fünf Kisten, ohne zu teure und doppelte, aufsteigend', () => {
    const all = [c(30, 4), c(50, 4), c(40, 5), c(60, 5), c(70, 4, 99_999), c(45, 4), c(45, 4, 100, 'x45-4')];
    expect(choose(all, 3, 1, 15_000).map((x) => [x.pushes, x.boxes])).toEqual([
      [45, 4],
      [50, 4],
      [60, 5],
    ]);
  });

  it('entry: Eintrag für levels.ts mit Tag und Element', () => {
    const out = entry(
      { title: 'Zollhof', xsb: '#@#\n#a#', opens: '2026-12-24', el: 'fracht' },
      { sol: 'uU', moves: 2, pushes: 1 },
    );
    expect(out).toBe(
      [
        '  {',
        "    title: 'Zollhof',",
        '    moves: 2,',
        '    pushes: 1,',
        "    sol: 'uU',",
        "    xsb: '#@#\\n#a#',",
        "    opens: '2026-12-24',",
        "    el: 'fracht',",
        '  },',
      ].join('\n'),
    );
    expect(entry({ title: 'T', xsb: '#', opens: '2027-01-01' }, { sol: '', moves: 0, pushes: 0 })).not.toContain('el:');
  });
});
