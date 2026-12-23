import { describe, expect, it } from 'vitest';
import { LEVELS } from './levels';
import { COUNTS, PUZZLES, WORD, solverCheck } from './packs';
import { CHAPTERS, playable } from './teaser';

describe('Pakete', () => {
  it('Einführung mit 15 Lektionen, dazu die Level ganzer Kapitel', () => {
    expect(COUNTS).toEqual({ e: 15, l: LEVELS.length });
    expect(COUNTS.l).toBeGreaterThanOrEqual(24);
    expect(playable(CHAPTERS, COUNTS.l).at(-1)?.to).toBe(CHAPTERS.find((c) => c.to === COUNTS.l)?.to);
    expect(PUZZLES.e.map((p) => p.id).slice(0, 2)).toEqual(['lektion-1', 'lektion-2']);
    expect(PUZZLES.l.map((p) => p.id).slice(0, 2)).toEqual(['level-1', 'level-2']);
    expect(WORD).toEqual({ e: 'Lektion', l: 'Level' });
  });

  it('der Löser prüft nach jedem Schub in der Einführung und bis Level 12, ab Level 13 nicht mehr', () => {
    expect(PUZZLES.e.every((p) => solverCheck('e', p.n))).toBe(true);
    expect(PUZZLES.l.filter((p) => solverCheck('l', p.n)).map((p) => p.n)).toEqual(
      Array.from({ length: 12 }, (_, i) => i + 1),
    );
  });
});
