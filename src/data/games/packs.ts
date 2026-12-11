// Die beiden Pakete des Spiels: e die Einführung mit ihren Lektionen, l die Level. Kennung im Speicher (best.e3, best.l2),
// Wort in Titeln und Knöpfen, und was ein Feld zum Spielen braucht.
import { LESSONS } from './lessons';
import { LEVELS } from './levels';

export type Pack = 'e' | 'l';

/** Wort für ein Feld des Pakets */
export const WORD = { e: 'Lektion', l: 'Level' } as const satisfies Record<Pack, string>;

/** Eine Lektion oder ein Level: Nummer, Sprungmarke, Titel, Feld und gespeicherte zugkürzeste Lösung */
export interface Puzzle {
  readonly n: number;
  readonly id: string;
  readonly title: string;
  readonly moves: number;
  readonly pushes: number;
  readonly sol: string;
  readonly xsb: string;
}

export const PUZZLES = { e: LESSONS, l: LEVELS } as const satisfies Record<Pack, readonly Puzzle[]>;

/** Zahl der Lektionen und der Level */
export const COUNTS = { e: LESSONS.length, l: LEVELS.length } as const satisfies Record<Pack, number>;

/** Ab diesem Level meldet das Spiel nach einem Schub nur noch festsitzende Kisten: Sackgassen erkennt man selbst */
export const SELF_CHECK_FROM = 13;

/** Prüft das Spiel nach jedem Schub mit dem Löser, ob es noch aufgeht? Einführung und Level 1 bis 12 ja */
export const solverCheck = (pack: Pack, n: number): boolean => pack === 'e' || n < SELF_CHECK_FROM;
