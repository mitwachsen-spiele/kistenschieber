import { describe, expect, it } from 'vitest';
import { CHAPTERS, LEVEL_LEDE, TEASER, chapterName, chapterRange, playable, remaining, teaserLine } from './teaser';

describe('Ausblick auf die Level', () => {
  it('nur die Kapitel 1 bis 3, wörtlich aus dem Entwurf', () => {
    expect(CHAPTERS.map(chapterName)).toEqual(['Kapitel 1: Am Kai', 'Kapitel 2: Im Speicher', 'Kapitel 3: Zollhof']);
    expect(CHAPTERS.map(chapterRange)).toEqual([
      'Level 1 bis 12, 2 bis 3 Kisten',
      'Level 13 bis 24, 3 bis 5 Kisten',
      'Level 25 bis 36, 4 bis 5 Kisten',
    ]);
  });

  it('die Kapitel schließen lückenlos an, je zwölf Level, zusammen 36', () => {
    let next = 1;
    for (const c of CHAPTERS) {
      expect(c.from).toBe(next);
      expect(c.to - c.from + 1).toBe(12);
      next = c.to + 1;
    }
    expect(next - 1).toBe(36);
  });

  it('Ausblick „Weitere Level“ mit „kommen bald“ und der Notiz, dass sie noch nicht spielbar sind', () => {
    expect(TEASER).toEqual({ title: 'Weitere Level', pill: 'kommen bald', note: 'Noch nicht spielbar.' });
    expect(LEVEL_LEDE).toBe(
      'Die Level gehen wie ein Adventskalender auf: Level 1 am 1. Dezember, dann jeden Tag eins mehr. Kapitel 3 geht an Heiligabend ganz auf.',
    );
  });

  it('bei 6 spielbaren Leveln: Kapitel 1 bis Level 6, danach Level 7 bis 12 und Kapitel 2', () => {
    expect(playable(CHAPTERS, 6).map(chapterRange)).toEqual(['Level 1 bis 6, 2 bis 3 Kisten']);
    expect(remaining(CHAPTERS, 6).map(chapterRange)).toEqual([
      'Level 7 bis 12, 2 bis 3 Kisten',
      'Level 13 bis 24, 3 bis 5 Kisten',
      'Level 25 bis 36, 4 bis 5 Kisten',
    ]);
    expect(remaining(CHAPTERS, 12).map(chapterName)).toEqual(['Kapitel 2: Im Speicher', 'Kapitel 3: Zollhof']);
    expect(remaining(CHAPTERS, 24).map(chapterName)).toEqual(['Kapitel 3: Zollhof']);
    expect(playable(CHAPTERS, 0)).toEqual([]);
    expect(remaining(CHAPTERS, 36)).toEqual([]);
  });

  it('Kurzfassung für den Startbildschirm: ein Kapitel mit Nummer, mehrere nur mit Namen, dazu die Spanne; ohne Kapitel leer', () => {
    const plain = (s: string) => s.replaceAll('\u00a0', ' ');
    expect(plain(teaserLine(CHAPTERS))).toBe('Am Kai, Im Speicher und Zollhof, Level 1 bis 36');
    expect(plain(teaserLine(playable(CHAPTERS, 24)))).toBe('Am Kai und Im Speicher, Level 1 bis 24');
    expect(plain(teaserLine(CHAPTERS.slice(0, 1)))).toBe('Kapitel 1: Am Kai, Level 1 bis 12');
    // Umbrechen nur zwischen den Stücken
    expect(teaserLine(CHAPTERS.slice(0, 2)).split(/ /)).toEqual([
      'Am\u00a0Kai',
      'und',
      'Im\u00a0Speicher,',
      'Level\u00a01\u00a0bis\u00a024',
    ]);
    expect(teaserLine([])).toBe('');
  });
});
