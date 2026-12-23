// Auswahl und Ausgabe des Level-Generators (Issue #75): welche Kandidaten ein Kapitel werden und wie ihr Eintrag in
// levels.ts aussieht. Rein und getestet.
import type { Optimal } from './optimal.ts';

/** Ein Kandidat aus `gen` (eine JSON-Zeile) */
export interface Candidate {
  readonly xsb: string;
  /** schubkürzeste Lösung laut Löser des Spiels */
  readonly pushes: number;
  /** bekannte Stellungen des Lösers von der Startstellung (für STATES) */
  readonly states: number;
  /** schubkürzeste Lösung ohne Sorten (null bei reinen Kisten) */
  readonly plain: number | null;
  readonly boxes: number;
}

/** Fracht als reine Kisten: a b c werden $, A B C werden . */
export const plain = (xsb: string): string => xsb.replace(/[abc]/g, '$').replace(/[ABC]/g, '.');

/**
 * n Kandidaten mit den meisten Schüben, davon höchstens fives mit fünf Kisten, ohne doppelte Felder und ohne solche,
 * bei denen der Löser mehr als maxStates Stellungen braucht; aufsteigend nach Schüben (das Kapitel wird schwerer)
 */
export function choose(all: readonly Candidate[], n: number, fives: number, maxStates: number): Candidate[] {
  const unique = [...new Map(all.filter((c) => c.states <= maxStates).map((c) => [c.xsb, c])).values()];
  const byPushes = unique.sort((a, b) => b.pushes - a.pushes);
  const five = byPushes.filter((c) => c.boxes >= 5).slice(0, fives);
  const rest = byPushes.filter((c) => c.boxes < 5).slice(0, n - five.length);
  return [...five, ...rest].sort((a, b) => a.pushes - b.pushes || a.boxes - b.boxes);
}

/** Was ein Eintrag außer der Lösung braucht */
export interface EntryMeta {
  readonly title: string;
  readonly xsb: string;
  readonly opens: string;
  readonly el?: string | undefined;
}

/** Eintrag für DEFS in levels.ts, so formatiert, wie Prettier ihn lässt */
export function entry(meta: EntryMeta, m: Optimal): string {
  const lines = [
    '  {',
    `    title: '${meta.title}',`,
    `    moves: ${m.moves},`,
    `    pushes: ${m.pushes},`,
    `    sol: '${m.sol}',`,
    `    xsb: '${meta.xsb.replaceAll('\n', '\\n')}',`,
    `    opens: '${meta.opens}',`,
  ];
  if (meta.el) lines.push(`    el: '${meta.el}',`);
  return [...lines, '  },'].join('\n');
}
