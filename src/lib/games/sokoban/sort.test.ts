// Fracht nach Sorte (Kapitel 3, Issue #73): a b c Kiste, A B C Ziel; eine Kiste zählt nur auf einem Ziel ihrer Sorte.
// Regeln in level.ts, Löser und Szene an kleinen Feldern.
import { describe, expect, it } from 'vitest';
import { fits, goalSortAt, liveFor, parseLevel, solved, stuckAt } from './level';
import { gameWorld, staticLevelWorld } from './scene';
import { solve } from './solver';
import { newGame } from './state';

const W = 8;
const at = (r: number, c: number) => r * W + c;
// Kaffee (a) auf (1,2), Tee (b) auf (2,3); Tee-Ziel (1,5), Kaffee-Ziel (1,6)
const SORTS = '########\n#@a  BA#\n#  b   #\n#      #\n########';
const L = parseLevel(SORTS);

describe('Lesen', () => {
  it('a b c sind Fracht der Sorten 1 bis 3, A B C ihre Ziele; $ und . bleiben ohne Sorte', () => {
    expect(L.boxes).toEqual([at(1, 2), at(2, 3)]);
    expect(L.boxSort).toEqual([1, 2]);
    expect(goalSortAt(L, at(1, 5))).toBe(2);
    expect(goalSortAt(L, at(1, 6))).toBe(1);
    const M = parseLevel('#######\n#@$ c.#\n#   C #\n#######');
    expect(M.boxSort).toEqual([0, 3]);
    expect(goalSortAt(M, M.W + 5)).toBe(0);
    expect(goalSortAt(M, 2 * M.W + 4)).toBe(3);
  });

  it('passt nur auf ein Ziel der eigenen Sorte', () => {
    expect(fits(L, 0, at(1, 6))).toBe(true);
    expect(fits(L, 0, at(1, 5))).toBe(false);
    expect(fits(L, 1, at(1, 5))).toBe(true);
    expect(fits(L, 0, at(2, 2))).toBe(false);
  });

  it('gelöst erst, wenn jede Fracht auf ihrem Ziel steht', () => {
    expect(solved(L, [at(1, 6), at(1, 5)])).toBe(true);
    expect(solved(L, [at(1, 5), at(1, 6)])).toBe(false);
  });
});

describe('Festsitzen je Sorte', () => {
  it('in der Ecke ganz rechts sitzt Tee fest, Kaffee auf seinem Ziel nicht', () => {
    const corner = at(1, 6);
    expect(liveFor(L, 0).has(corner)).toBe(true);
    expect(liveFor(L, 1).has(corner)).toBe(false);
    expect(stuckAt(L, corner, 0)).toBe(false);
    expect(stuckAt(L, corner, 1)).toBe(true);
  });

  it('auf dem fremden Ziel in der oberen Reihe sitzt Kaffee nicht fest, er kann weiter nach rechts', () => {
    expect(stuckAt(L, at(1, 5), 0)).toBe(false);
  });
});

describe('Löser und Szene', () => {
  it('der Löser bringt jede Fracht auf ihr Ziel; vertauscht ist es nicht gelöst', () => {
    expect(solve(L, L.boxes, L.player)).toHaveProperty('box');
    expect(solve(L, [at(1, 6), at(1, 5)], at(2, 1))).toEqual({ done: true });
  });

  it('Szene: Ziele und Kisten tragen ihre Sorte, grün nur auf dem eigenen Ziel', () => {
    expect(staticLevelWorld(L).goals).toEqual([
      { r: 1, c: 5, sort: 2 },
      { r: 1, c: 6, sort: 1 },
    ]);
    const g = { ...newGame(L), boxes: [at(1, 5), at(2, 3)] };
    expect(gameWorld(g, 0).crates.map((c) => [c.sort, c.ok])).toEqual([
      [1, false],
      [2, false],
    ]);
    const h = { ...newGame(L), boxes: [at(1, 6), at(1, 5)] };
    expect(gameWorld(h, 0).crates.map((c) => [c.sort, c.ok])).toEqual([
      [1, true],
      [2, true],
    ]);
  });
});
