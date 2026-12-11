// Schalter und Schranke (ab Level 7): Regeln in level.ts, Löser, Spielzustand und Szene an einem kleinen Feld.
import { describe, expect, it } from 'vitest';
import { DIRS, blockers, gateOpen, parseLevel, solved, stuckAt } from './level';
import { staticLevelWorld, gameWorld } from './scene';
import { findPath, goalDistEach, reach, solve, solveRun } from './solver';
import {
  type Game,
  act,
  busy,
  key,
  newGame,
  options,
  pushVia,
  showSolution,
  step,
  tick,
  toggleSelect,
  undo,
} from './state';

const W = 8;
const at = (r: number, c: number) => r * W + c;
// Kiste A (1,3) gehört auf den Schalter (1,5), Kiste B (2,3) durch die Schranke (3,4) auf das Ziel (4,4)
const GATE = '########\n#@ $ _ #\n#  $   #\n####T###\n#   .  #\n########';
const L = parseLevel(GATE);
const A = at(1, 3);
const B = at(2, 3);
const PLATE = at(1, 5);
const BAR = at(3, 4);
const GOAL = at(4, 4);

/** Zustand mit Figur auf p und Kisten boxes */
const pose = (p: number, boxes: readonly number[]): Game => ({ ...newGame(L), p, boxes });

describe('Level mit Schalter und Schranke', () => {
  it('liest _ als Schalter und T als Schranke; eine Kiste mehr als Ziele; hinter der Schranke ist begehbar', () => {
    expect([...L.plates]).toEqual([PLATE]);
    expect([...L.gates]).toEqual([BAR]);
    expect(L.spare).toBe(1);
    expect(L.inside.has(BAR)).toBe(true);
    expect(L.inside.has(GOAL)).toBe(true);
  });

  it('ohne Element: keine Schalter, keine Schranken, keine übrige Kiste', () => {
    const M = parseLevel('#####\n#@$.#\n#####');
    expect([M.plates.size, M.gates.size, M.spare]).toEqual([0, 0, 0]);
    expect(blockers(M, new Set(M.boxes))).toEqual(new Set(M.boxes));
  });

  it('die Schranke ist offen, solange eine Kiste auf dem Schalter steht; zu ist sie ein Hindernis', () => {
    const start = new Set(L.boxes);
    expect(gateOpen(L, start)).toBe(false);
    expect(blockers(L, start)).toEqual(new Set([A, B, BAR]));
    const pressed = new Set([PLATE, B]);
    expect(gateOpen(L, pressed)).toBe(true);
    expect(blockers(L, pressed)).toBe(pressed);
  });

  it('gelöst, wenn auf jedem Ziel eine Kiste steht, auch wenn eine übrig ist', () => {
    expect(solved(L, [PLATE, GOAL])).toBe(true);
    expect(solved(L, [A, GOAL])).toBe(true);
    expect(solved(L, L.boxes)).toBe(false);
  });

  it('mit übriger Kiste sitzt keine Kiste fest, ohne nur außerhalb von live', () => {
    expect(stuckAt(L, at(1, 6))).toBe(false);
    const M = parseLevel('######\n#.   #\n#  @ #\n#  $ #\n######');
    expect(stuckAt(M, M.W + 4)).toBe(true);
    expect(stuckAt(M, M.W + 1)).toBe(false);
  });
});

describe('Löser mit Schranke', () => {
  it('reach und findPath: die geschlossene Schranke ist eine Mauer, die offene nicht', () => {
    expect(reach(L, blockers(L, new Set(L.boxes)), L.player).has(GOAL)).toBe(false);
    expect(findPath(L, blockers(L, new Set(L.boxes)), at(2, 4), GOAL)).toBeNull();
    expect(findPath(L, blockers(L, new Set([PLATE, B])), at(2, 4), GOAL)).toEqual([DIRS.down, DIRS.down]);
  });

  it('Schätzung je Ziel: Abstand der nächsten Kiste, nicht jede Kiste braucht ein Ziel', () => {
    const each = goalDistEach(L);
    expect(each).toHaveLength(1);
    expect(each[0]!.get(GOAL)).toBe(0);
    expect(each[0]!.get(BAR)).toBe(1);
  });

  it('findet eine Lösung und erkennt die gelöste Stellung mit übriger Kiste', () => {
    const run = solveRun(L, L.boxes, L.player);
    expect(run.result).toHaveProperty('box');
    expect(run.states).toBeLessThan(200);
    expect(solve(L, [PLATE, GOAL], at(3, 4))).toEqual({ done: true });
  });

  it('ohne Kiste für den Schalter geht es nicht', () => {
    const M = parseLevel('########\n#@ $ _ #\n#      #\n####T###\n#   .  #\n########');
    expect(solve(M, M.boxes, M.player)).toBeNull();
  });
});

describe('Spielzustand mit Schranke', () => {
  it('Laufen gegen die geschlossene Schranke: kein Zug, Meldung „gate“', () => {
    const g = pose(at(2, 4), L.boxes);
    expect(step(g, DIRS.down).move).toEqual({ kind: 'bump', why: 'gate' });
    const k = key(g, DIRS.down, 0);
    expect(k).toMatchObject({ p: at(2, 4), moves: 0, msg: 'gate' });
  });

  it('eine Kiste gegen die geschlossene Schranke schieben: blockiert mit Meldung „gate“', () => {
    const g = pose(at(1, 4), [A, at(2, 4)]);
    expect(step(g, DIRS.down).move).toEqual({ kind: 'blocked', why: 'gate' });
    expect(key(g, DIRS.down, 0)).toMatchObject({ boxes: [A, at(2, 4)], moves: 0, msg: 'gate' });
    expect(options(g, 1)).not.toContainEqual(DIRS.down);
  });

  it('ist die Kiste auf dem Schalter, geht es durch die Schranke, laufend und schiebend', () => {
    expect(step(pose(at(2, 4), [PLATE, B]), DIRS.down).move).toEqual({ kind: 'walk', from: at(2, 4), to: BAR });
    const g = pose(at(1, 4), [PLATE, at(2, 4)]);
    expect(options(g, 1)).toContainEqual(DIRS.down);
    expect(step(g, DIRS.down).move).toMatchObject({ kind: 'push', bto: BAR });
  });

  it('pushVia läuft nicht durch die geschlossene Schranke', () => {
    expect(pushVia(pose(at(4, 2), [A, at(4, 5)]), 1, DIRS.right, 0)).not.toBeNull();
    expect(pushVia(pose(at(2, 4), [A, at(4, 5)]), 1, DIRS.right, 0)).toBeNull();
  });

  it('Sieg, sobald das Ziel belegt ist; die Kiste auf dem Schalter bleibt stehen', () => {
    let g = pose(at(2, 4), [PLATE, BAR]);
    g = act(g, [DIRS.down], 0);
    for (let t = 1000; busy(g); t += 1000) g = tick(g, t);
    expect(g).toMatchObject({ won: true, msg: 'win', boxes: [PLATE, GOAL] });
  });

  it('mit übriger Kiste keine Warnung „festsitzend“, aber „geht nicht mehr auf“, wenn der Schalter unerreichbar wird', () => {
    let g = pose(at(1, 4), [PLATE, B]);
    g = act(g, [DIRS.right], 0);
    for (let t = 1000; busy(g); t += 1000) g = tick(g, t);
    expect(g.boxes[0]).toBe(at(1, 6));
    expect(g).toMatchObject({ stuck: [], msg: 'unsolvable' });
    expect(undo(g).stuck).toEqual([]);
  });

  it('„Lösung zeigen“ Schub für Schub durch die Schranke bis zum Sieg', () => {
    let g = showSolution(newGame(L), 0);
    for (let t = 1000; busy(g) && t < 200000; t += 1000) g = tick(g, t);
    expect(g).toMatchObject({ won: true, shownWin: true });
    expect(solved(L, g.boxes)).toBe(true);
  });
});

describe('Szene mit Schalter und Schranke', () => {
  it('Start: Schalter grau, Schranke zu; Durchgang von oben nach unten', () => {
    const w = staticLevelWorld(L);
    expect(w.plates).toEqual([{ r: 1, c: 5, pressed: false }]);
    expect(w.gates).toEqual([{ r: 3, c: 4, open: false, across: false }]);
  });

  it('Kiste auf dem Schalter: gedrückt und offen; offen auch, solange etwas in der Schranke steht', () => {
    expect(gameWorld(pose(at(1, 4), [PLATE, B]), 0)).toMatchObject({
      plates: [{ pressed: true }],
      gates: [{ open: true }],
    });
    expect(gameWorld(pose(BAR, [A, B]), 0).gates[0]?.open).toBe(true);
    expect(gameWorld(pose(at(2, 4), [A, BAR]), 0).gates[0]?.open).toBe(true);
  });

  it('Durchgang von links nach rechts (Mauer oben und unten)', () => {
    const M = parseLevel('#######\n#@ T .#\n## ####\n#$_ ###\n#######');
    expect(staticLevelWorld(M).gates).toEqual([{ r: 1, c: 3, open: false, across: true }]);
  });

  it('ohne Element keine Schalter und Schranken', () => {
    const M = parseLevel('#####\n#@$.#\n#####');
    expect(staticLevelWorld(M)).toMatchObject({ plates: [], gates: [] });
  });

  it('mit übriger Kiste sind Pfeile in Ecken nicht grau', () => {
    const g = toggleSelect(pose(at(1, 4), [PLATE, B]), 0);
    const arrows = gameWorld(g, 0).arrows;
    expect(arrows).toContainEqual({ r: 1, c: 6, d: DIRS.right, kind: 'sel' });
    expect(arrows.every((a) => a.kind === 'sel')).toBe(true);
  });
});

describe('Löser mit Figur auf der geschlossenen Schranke', () => {
  // Level „Waage“ aus dem Entwurf: Frauke schiebt eine Kiste von der Schranke, während
  // sie schließt, und steht dann selbst darauf. Diese Stellung zählte früher wie die Region daneben; dem Löser zu
  // folgen kostete 86 statt 74 Schübe (Issue #51)
  const WAAGE = '#########\n#@  # #.#\n# #$#   #\n# $ # $ #\n# $    ##\n##T##_ ##\n#  ##  ##\n#  ..# ##\n#########';

  it('dem Löser Schub für Schub folgen gewinnt mit den kürzesten 74 Schüben und steht dabei auf der Schranke', () => {
    const WL = parseLevel(WAAGE);
    let g = newGame(WL);
    let pushes = 0;
    let onGate = false;
    for (let r = solve(WL, g.boxes, g.p); r && 'box' in r; r = solve(WL, g.boxes, g.p)) {
      const k = g.boxes[r.box]!;
      const path = findPath(WL, blockers(WL, new Set(g.boxes)), g.p, k - (r.d[0] * WL.W + r.d[1]))!;
      for (const d of [...path, r.d]) g = step(g, d).game;
      pushes++;
      onGate ||= WL.gates.has(g.p);
    }
    expect(solved(WL, g.boxes)).toBe(true);
    expect(onGate).toBe(true);
    expect(pushes).toBe(74);
  });
});
