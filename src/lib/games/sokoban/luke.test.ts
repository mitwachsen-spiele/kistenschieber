// Bodenluke und Tor (ab Level 14): Regeln in level.ts, Löser, Spielzustand, Szene und Konfetti an einem kleinen Feld.
import { describe, expect, it } from 'vitest';
import { confetti } from './confetti';
import { DIRS, SUNK, blockers, doorOpen, openSink, parseLevel, pushBlocked, solved, stuckAt } from './level';
import { gameWorld, staticLevelWorld } from './scene';
import { solve, solveRun } from './solver';
import {
  type Game,
  act,
  busy,
  key,
  newGame,
  options,
  pushVia,
  restart,
  showSolution,
  step,
  tick,
  undo,
  walls,
} from './state';

const W = 8;
const at = (r: number, c: number) => r * W + c;
// Kiste A (1,3) gehört in die Luke (1,5), Kiste B (2,3) durch das Tor (3,4) auf das Ziel (4,4)
const LUKE = '########\n#@ $ v #\n#  $   #\n####D###\n#   .  #\n########';
const L = parseLevel(LUKE);
const A = at(1, 3);
const B = at(2, 3);
const SINK = at(1, 5);
const DOOR = at(3, 4);
const GOAL = at(4, 4);

/** Zustand mit Figur auf p, Kisten boxes und vollen Luken filled */
const pose = (p: number, boxes: readonly number[], filled: readonly number[] = []): Game => ({
  ...newGame(L),
  p,
  boxes,
  filled,
});

/** Takte, bis nichts mehr läuft */
function settle(g: Game, t0 = 0): Game {
  let s = g;
  for (let t = t0 + 1000; busy(s) && t < t0 + 200000; t += 1000) s = tick(s, t);
  return s;
}

describe('Level mit Luke und Tor', () => {
  it('liest v als Luke und D als Tor; die Kiste für die Luke ist keine übrige Kiste', () => {
    expect([...L.sinks]).toEqual([SINK]);
    expect([...L.doors]).toEqual([DOOR]);
    expect(L.spare).toBe(0);
    expect(L.inside.has(GOAL)).toBe(true);
    expect(L.live.has(SINK)).toBe(true);
    expect(L.live.has(at(1, 4))).toBe(true);
  });

  it('das Tor ist zu, bis alle Luken voll sind; eine volle Luke ist Boden', () => {
    expect(doorOpen(L, [])).toBe(false);
    expect(doorOpen(L, [SINK])).toBe(true);
    expect(doorOpen(parseLevel('#####\n#@$.#\n#####'), [])).toBe(false);
    expect(openSink(L, [], SINK)).toBe(true);
    expect(openSink(L, [SINK], SINK)).toBe(false);
    const start = new Set(L.boxes);
    expect(blockers(L, start)).toEqual(new Set([A, B, SINK, DOOR]));
    expect(blockers(L, new Set([SUNK, B]), [SINK])).toEqual(new Set([SUNK, B]));
  });

  it('eine Kiste kann in die offene Luke, nicht durch das geschlossene Tor', () => {
    const set = new Set(L.boxes);
    expect(pushBlocked(L, set, [], SINK)).toBe(false);
    expect(pushBlocked(L, set, [], DOOR)).toBe(true);
    expect(pushBlocked(L, set, [SINK], DOOR)).toBe(false);
  });

  it('eine eingesackte Kiste sitzt nie fest und zählt für kein Ziel', () => {
    expect(stuckAt(L, SUNK)).toBe(false);
    expect(solved(L, [SUNK, GOAL])).toBe(true);
    expect(solved(L, [SUNK, B])).toBe(false);
  });
});

describe('Löser mit Luke und Tor', () => {
  it('findet von der Startstellung eine Lösung, mit voller Luke auch von dort', () => {
    const run = solveRun(L, L.boxes, L.player);
    expect(run.result).toHaveProperty('box');
    expect(run.states).toBeLessThan(100);
    expect(solve(L, [SUNK, at(2, 4)], at(1, 4), undefined, [SINK])).toEqual({ box: 1, d: DIRS.down });
    expect(solve(L, [SUNK, GOAL], DOOR, undefined, [SINK])).toEqual({ done: true });
  });

  it('ohne Kiste für die Luke geht es nicht', () => {
    const M = parseLevel('########\n#@   v #\n#  $   #\n####D###\n#   .  #\n########');
    expect(solve(M, M.boxes, M.player)).toBeNull();
  });
});

describe('Spielzustand mit Luke und Tor', () => {
  it('Frauke tritt nicht in die offene Luke und nicht ins geschlossene Tor: Meldung „luke“ bzw. „door“', () => {
    expect(step(pose(at(1, 6), L.boxes), DIRS.left).move).toEqual({ kind: 'bump', why: 'luke' });
    expect(key(pose(at(1, 6), L.boxes), DIRS.left, 0)).toMatchObject({ p: at(1, 6), moves: 0, msg: 'luke' });
    expect(key(pose(at(2, 4), L.boxes), DIRS.down, 0)).toMatchObject({ p: at(2, 4), moves: 0, msg: 'door' });
  });

  it('eine Kiste gegen das geschlossene Tor: blockiert mit Meldung „door“, kein Pfeil dorthin', () => {
    const g = pose(at(1, 4), [A, at(2, 4)]);
    expect(step(g, DIRS.down).move).toEqual({ kind: 'blocked', why: 'door' });
    expect(key(g, DIRS.down, 0)).toMatchObject({ boxes: [A, at(2, 4)], msg: 'door' });
    expect(options(g, 1)).not.toContainEqual(DIRS.down);
  });

  it('in die Luke geschoben sackt die Kiste ein: SUNK, Luke voll, Tor offen, Frauke darf darüber', () => {
    const g = pose(at(1, 3), [at(1, 4), B]);
    const { game, move } = step(g, DIRS.right);
    expect(move).toMatchObject({ kind: 'push', box: 0, bto: SINK });
    expect(game).toMatchObject({ boxes: [SUNK, B], filled: [SINK], pushes: 1 });
    expect(walls(game)).toEqual(new Set([SUNK, B]));
    expect(options(game, 0)).toEqual([]);
    expect(pushVia(game, 0, DIRS.right, 0)).toBeNull();
    expect(step(game, DIRS.right).move).toEqual({ kind: 'walk', from: at(1, 4), to: SINK });
  });

  it('eine weitere Kiste fährt über die volle Luke wie über Boden', () => {
    const g = pose(at(1, 3), [SUNK, at(1, 4)], [SINK]);
    expect(step(g, DIRS.right).game).toMatchObject({ boxes: [SUNK, SINK], filled: [SINK] });
  });

  it('Zug zurück holt die Kiste aus der Luke, Neustart leert sie', () => {
    let g = settle(act(pose(at(1, 3), [at(1, 4), B]), [DIRS.right], 0));
    expect(g.filled).toEqual([SINK]);
    const back = undo(g);
    expect(back).toMatchObject({ boxes: [at(1, 4), B], filled: [], stuck: [] });
    g = restart(g);
    expect(g).toMatchObject({ boxes: L.boxes, filled: [] });
  });

  it('Sieg durch das offene Tor; die Prüfung nach dem Einsacken meldet nichts', () => {
    let g = settle(act(pose(at(1, 3), [at(1, 4), B]), [DIRS.right], 0));
    expect(g.msg).toBeNull();
    g = settle(act({ ...g, p: at(1, 4), boxes: [SUNK, at(2, 4)] }, [DIRS.down, DIRS.down], 0));
    expect(g).toMatchObject({ won: true, msg: 'win', boxes: [SUNK, GOAL] });
  });

  it('„Lösung zeigen“ Schub für Schub über die Luke durch das Tor bis zum Sieg', () => {
    const g = settle(showSolution(newGame(L), 0));
    expect(g).toMatchObject({ won: true, shownWin: true, filled: [SINK] });
  });
});

describe('Szene mit Luke und Tor', () => {
  it('Start: Luke offen, Tor zu; Durchgang von oben nach unten', () => {
    const w = staticLevelWorld(L);
    expect(w.sinks).toEqual([{ r: 1, c: 5, full: false }]);
    expect(w.doors).toEqual([{ r: 3, c: 4, open: false, across: false }]);
  });

  it('während die Kiste hineinrutscht, ist sie zu sehen und die Luke noch offen; danach weg, Luke voll, Tor offen', () => {
    const g = act(pose(at(1, 3), [at(1, 4), B]), [DIRS.right], 0);
    const mid = gameWorld(g, 50);
    expect(mid.crates.map((c) => c.id)).toEqual([0, 1]);
    expect(mid).toMatchObject({ sinks: [{ full: false }], doors: [{ open: false }] });
    const after = gameWorld(settle(g), 2000);
    expect(after.crates.map((c) => c.id)).toEqual([1]);
    expect(after).toMatchObject({ sinks: [{ full: true }], doors: [{ open: true }] });
  });

  it('Tor von links nach rechts (Mauer oben und unten)', () => {
    const M = parseLevel('#######\n#@$vD.#\n#######');
    expect(staticLevelWorld(M).doors).toEqual([{ r: 1, c: 4, open: false, across: true }]);
  });

  it('Konfetti nur über Kisten, die noch da sind', () => {
    expect(confetti(L, [SUNK, GOAL], 0, () => 0.5, ['#fff'])).toHaveLength(18);
  });
});
