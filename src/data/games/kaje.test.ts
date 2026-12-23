import { describe, expect, it } from 'vitest';
import { makeCamera } from '../../lib/games/oblique/camera';
import { humanoid, modelCuboids } from '../../lib/games/oblique/models';
import { granit, kai, klinker, wasser, wasserSeite } from '../../lib/games/oblique/textures';
import { decoFor, staticLevelWorld } from '../../lib/games/sokoban/scene';
import { parseLevel } from '../../lib/games/sokoban/level';
import {
  HAZ,
  PLATE,
  SINK,
  doorBoxes,
  gateBoxes,
  ARROW_FILL,
  BLOCK_HEIGHT,
  BOLLARD,
  CONFETTI,
  FRACHT,
  FRAUKE,
  FRAUKE_TEXT,
  frachtShape,
  GOAL,
  GULL,
  INK,
  K,
  KAJE_BLOCKS,
  KAJE_DECO,
  MARK,
  RING_Z,
  SHADOW,
  WH,
} from './kaje';
import { LESSONS } from './lessons';

describe('Stil „An der Kaje“', () => {
  it('Maße wie im Entwurf: Mauer halbhoch, Kiste 0,8, Wasser 0,3 unter dem Boden', () => {
    expect([WH, K, RING_Z]).toEqual([0.5, 0.8, -0.3]);
    expect(BLOCK_HEIGHT).toEqual({ floor: 1, wall: 0.5, crate: 1, crateOk: 1, ring: 1 });
  });

  it('Texturen je Block', () => {
    expect(KAJE_BLOCKS.floor).toEqual({ top: klinker, side: granit });
    expect(KAJE_BLOCKS.wall).toEqual({ top: kai, side: granit });
    expect(KAJE_BLOCKS.ring).toEqual({ top: wasser, side: wasserSeite });
    expect(KAJE_BLOCKS.crate.top.name).toBe('kiste');
    expect(KAJE_BLOCKS.crate.side.name).toBe('kiste-strebe');
    expect(KAJE_BLOCKS.crateOk.top.name).toBe('kiste-ok-haken');
    expect(KAJE_BLOCKS.crateOk.side.name).toBe('kiste-ok-strebe');
  });

  it('Ziel: Quadrate 0,38 Tinte, 0,31 Gelb, 0,15 Tinte übereinander', () => {
    expect(INK).toBe('#1d2838');
    expect(GOAL.map((g) => [g.half, g.col])).toEqual([
      [0.38, INK],
      [0.31, '#ffd23f'],
      [0.15, INK],
    ]);
    expect(GOAL.map((g) => g.z)).toEqual([0.004, 0.006, 0.008]);
  });

  it('Markierungen und Pfeile', () => {
    expect(MARK).toEqual({ sel: '#f0a531', hint: '#2ec4b6', stuck: '#e0442f' });
    expect(ARROW_FILL).toEqual({ hint: '#2ec4b6', sel: '#f0a531', dead: '#a3aab3' });
  });

  it('Schatten und Konfetti', () => {
    expect(SHADOW.crate.map((s) => [s.half, s.alpha])).toEqual([
      [0.56, 0.07],
      [0.5, 0.08],
      [0.45, 0.1],
    ]);
    expect(SHADOW.contact.from).toBe('rgba(20,24,34,.32)');
    expect(SHADOW.figure).toMatchObject({ rx: 0.34, ry: 0.3 });
    expect(CONFETTI).toEqual(['#ffd23f', '#3c9656', '#ffffff', '#f0a531']);
  });
});

describe('Frauke', () => {
  it('Farben und Beschreibung wie im Entwurf', () => {
    expect(FRAUKE).toMatchObject({
      skin: '#f1c6a3',
      skinD: '#dea582',
      shoe: '#6e4527',
      shoeH: 0.1,
      legs: '#3b4150',
      torso: '#3e6e4c',
      sleeve: '#8db4d6',
    });
    expect(FRAUKE_TEXT).toBe(
      'Rote Wollmütze mit Bommel, Zopf, grüne Weste mit Taschen über hellblauem Hemd, feste Stiefel.',
    );
  });

  it('Mütze mit Bommel ganz oben (1,11), Zopf hinten, alles lehnt beim Schieben mit', () => {
    const parts = humanoid(FRAUKE, 'stand', 0);
    expect(parts).toHaveLength(21 + 13);
    const top = Math.max(...parts.map((p) => p[2] + p[5]));
    expect(top).toBeCloseTo(1.11, 12);
    const bommel = parts.find((p) => p[6] === '#f3eee4')!;
    expect(bommel[2] + bommel[5]).toBeCloseTo(1.11, 12);
    const pushed = humanoid(FRAUKE, 'push', 0).find((p) => p[6] === '#f3eee4')!;
    expect(pushed[0]).toBeCloseTo(bommel[0] + 0.04, 12);
  });

  it('von vorn sind Gesicht und Weste zu sehen, von hinten nicht', () => {
    const cam = makeCamera(20, 50);
    const front = modelCuboids(cam, humanoid(FRAUKE, 'stand', 0), 0, 0, 0, 'j');
    const back = modelCuboids(cam, humanoid(FRAUKE, 'stand', 0), 0, 0, 0, '-j');
    expect(front.some((c) => c.col === '#a0473a')).toBe(true);
    expect(back.some((c) => c.col === '#a0473a')).toBe(false);
  });
});

describe('Schmuck', () => {
  it('Poller aus drei Lagen, Möwe mit Schnabel und Augen', () => {
    expect(BOLLARD.map((p) => p[6])).toEqual(['#2e3440', '#3a414e', '#4a5262']);
    expect(GULL.filter((p) => p[6] === '#f2b52c')).toHaveLength(3);
    expect(GULL.filter((p) => p[6] === '#1d2233')).toHaveLength(4);
    expect(GULL).toHaveLength(12);
  });

  it('jede Lektion bekommt Poller nur auf Mauern', () => {
    for (const lesson of LESSONS) {
      const L = parseLevel(lesson.xsb);
      const deco = decoFor(L, KAJE_DECO);
      for (const d of deco) expect(L.walls.has((d.y - 0.5) * L.W + (d.x - 0.5))).toBe(true);
      expect(deco.filter((d) => d.parts === GULL).length).toBeLessThanOrEqual(1);
      expect(staticLevelWorld(L, deco).deco).toBe(deco);
    }
  });
});

describe('Schalter, Schranke, Luke und Tor (wie im Entwurf)', () => {
  /** liegt der Quader ganz in der Zelle (r, c)? */
  const inCell = (r: number, c: number) => (q: { i: number; j: number; w: number; d: number }) =>
    q.i >= c && q.i + q.w <= c + 1 && q.j >= r && q.j + q.d <= r + 1;

  it('Schalter und Luke tragen die Warnfarbe im Rand, wie der Schrankenpfosten', () => {
    expect(PLATE.rim.map((q) => q.col)).toEqual([INK, HAZ]);
    expect(SINK.rim.map((q) => q.col)).toEqual([INK, HAZ]);
    expect(gateBoxes(0, 0, false, false)[0]).toMatchObject({ col: HAZ, edge: true });
  });

  it('Schranke: Pfosten und vier Stücke rot-weiß; zu liegt der Baum quer in der Zelle, offen steht er senkrecht', () => {
    for (const across of [false, true]) {
      const shut = gateBoxes(2, 3, false, across);
      const open = gateBoxes(2, 3, true, across);
      expect(shut).toHaveLength(5);
      expect(shut.slice(1).map((q) => q.col)).toEqual(['#e0442f', '#ffffff', '#e0442f', '#ffffff']);
      expect(shut.every(inCell(2, 3))).toBe(true);
      expect(shut.slice(1).every((q) => q.z === 0.44)).toBe(true);
      expect(open.slice(1).map((q) => Math.round(q.z * 100) / 100)).toEqual([0.62, 0.86, 1.1, 1.34]);
      // quer über den Durchgang: von links nach rechts liegt der Baum längs j, sonst längs i
      const bar = shut.slice(1);
      const span = across ? bar.at(-1)!.j - bar[0]!.j : bar.at(-1)!.i - bar[0]!.i;
      expect(span).toBeCloseTo(0.6);
    }
  });

  it('Tor: zu ein Holzblatt mit zwei Eisenbändern in der Zelle, offen ein flaches Brett', () => {
    for (const across of [false, true]) {
      const shut = doorBoxes(1, 4, false, across);
      expect(shut).toHaveLength(3);
      expect(shut[0]).toMatchObject({ h: 0.92, edge: true });
      expect(shut.slice(1).map((q) => q.z)).toEqual([0.18, 0.68]);
      expect(shut.every(inCell(1, 4))).toBe(true);
      const open = doorBoxes(1, 4, true, across);
      expect(open).toHaveLength(1);
      expect(open[0]!.h).toBe(0.04);
      expect(open[0]![across ? 'd' : 'w']).toBe(1);
    }
  });
});

describe('Fracht nach Sorte', () => {
  it('Farben aus dem Entwurf: Kaffee, Tee, Gewürze', () => {
    expect(FRACHT.col).toEqual({ 1: '#8a5a34', 2: '#3f9a3c', 3: '#e0503c' });
  });

  it('jede Sorte hat ihre eigene Form, nicht nur eine Farbe: Kreis, Raute, Quadrat', () => {
    expect(FRACHT.shape).toEqual({ 1: 'kreis', 2: 'raute', 3: 'quadrat' });
    expect(frachtShape(1, 0.5, 0.5, 0.1)).toHaveLength(16);
    expect(frachtShape(2, 0.5, 0.5, 0.1)).toHaveLength(4);
    expect(frachtShape(3, 0.5, 0.5, 0.1)).toHaveLength(4);
    // Raute: Spitzen auf den Achsen; Quadrat: Ecken diagonal
    expect(frachtShape(2, 0, 0, 0.1)[0]).toEqual([0, -0.125]);
    const [x, y] = frachtShape(3, 0, 0, 0.1)[0]!;
    expect(x).toBeCloseTo(-0.085);
    expect(y).toBeCloseTo(-0.085);
  });

  it('Maße: Ziel 0,4 / 0,33, Platte auf der Kiste 0,3 / 0,25, kleiner als die Kiste', () => {
    expect(FRACHT.goal.rim.half).toBe(0.4);
    expect(FRACHT.goal.core.half).toBe(0.33);
    expect(FRACHT.plate.rim * 2).toBeLessThan(K);
    expect(FRACHT.plate.core).toBeLessThan(FRACHT.plate.rim);
  });
});
