// Die Level nach der Einführung, wörtlich aus dem Entwurf „Kistenschieber“: Kapitel 1 „Am Kai“ (1 bis 12) und Kapitel 2
// „Im Speicher“ (13 bis 24). 1 bis 6 sind reine Kistenlevel, ab Level 7 gibt es Schranke und Schalter, ab Level 14
// Bodenluke und Tor, am Ende beides (`el`); die Schranken-Level haben eine Kiste mehr als Ziele. Sie gehen auf wie ein
// Adventskalender: Level N am N. Dezember 2026 um 0 Uhr deutscher Zeit, Level 24 an Heiligabend. Ab Level 13 wird es
// deutlich schwerer (Issues #49 und #52, Satz „klein“ aus dem Entwurf: kleine Felder, harte Rätsel, erzeugt und
// gegengeprüft). Kapitel 3 „Zollhof“ (25 bis 36) bringt Fracht nach Sorte (`fracht`): Kaffee, Tee und Gewürze müssen
// auf das Ziel ihrer Sorte (Issue #73, rückwärts erzeugt und gegengeprüft); alle zwölf gehen an Heiligabend auf.
// `sol` ist eine zugkürzeste Lösung in LURD (Großbuchstabe = Schub), `moves` ihre Länge, `pushes` die Zahl der Schübe.
import { dayStart } from '../../lib/games/calendar';

/** Spielelement eines Levels: Schranke und Schalter, Bodenluke und Tor, beides, oder Fracht nach Sorte (Kapitel 3) */
export type LevelElement = 'schranke' | 'luke' | 'beides' | 'fracht';

export interface LevelDef {
  readonly title: string;
  readonly moves: number;
  readonly pushes: number;
  readonly sol: string;
  /** Feld als XSB: # Wand, . Ziel, $ Kiste, * Kiste auf Ziel, @ Figur, + Figur auf Ziel */
  readonly xsb: string;
  /** Tag, an dem das Level aufgeht (JJJJ-MM-TT, deutsche Zeit) */
  readonly opens: string;
  /** Spielelement, das vorkommt (ohne: reine Kisten) */
  readonly el?: LevelElement;
}

export interface LevelEntry extends LevelDef {
  /** Nummer ab 1 */
  readonly n: number;
  /** Sprungmarke und Hash: level-N */
  readonly id: string;
}

/** Zeitzone des Kalenders: Die Türchen gehen in Deutschland um Mitternacht auf, egal wie die Uhr des Geräts steht */
export const ADVENT_ZONE = 'Europe/Berlin';

const DEFS: readonly LevelDef[] = [
  {
    title: 'Anleger',
    moves: 25,
    pushes: 10,
    sol: 'ddddrrUdrUUUruLLrddLLdlUU',
    xsb: '#######\n#+.   #\n#  #  #\n#     #\n#  $$ #\n#    ##\n#######',
    opens: '2026-12-01',
  },
  {
    title: 'Poller',
    moves: 27,
    pushes: 11,
    sol: 'lDDDrdLLdlluuruRurDDrdLrdLL',
    xsb: '#######\n#### @#\n### $ #\n## $ ##\n#  #  #\n# ..  #\n# . $ #\n#######',
    opens: '2026-12-02',
  },
  {
    title: 'Laufsteg',
    moves: 47,
    pushes: 14,
    sol: 'uuurrrrrrddLLLLLuurrDurrrddllLLdlUrruurrDrdLLLL',
    xsb: '##########\n#        #\n#  .#$#$ #\n# ..   $ #\n##@  #####\n##########',
    opens: '2026-12-03',
  },
  {
    title: 'Taurolle',
    moves: 41,
    pushes: 16,
    sol: 'RRurDDDldRllUUluRRurDDDuuurrddLruulldDrdL',
    xsb: '########\n##     #\n#@$  # #\n#  # $ #\n##$.  ##\n##  ..##\n########',
    opens: '2026-12-04',
  },
  {
    title: 'Ladekante',
    moves: 25,
    pushes: 9,
    sol: 'ddddrUUUrrrddLUUllddRdrUU',
    xsb: '#######\n#@. . #\n#   . #\n#  #$ #\n# $ $ #\n#     #\n#######',
    opens: '2026-12-05',
  },
  {
    title: 'Hafenbecken',
    moves: 31,
    pushes: 10,
    sol: 'uurrrdLLLdlUlldRlddrUURlddrruUU',
    xsb: '#########\n#  ..   #\n# .   $ #\n# $ @####\n# $# ####\n#    ####\n#########',
    opens: '2026-12-06',
  },
  {
    title: 'Schlagbaum',
    moves: 34,
    pushes: 11,
    sol: 'rrruulDrdrruLdlLulldRRRRuLulDrrrDD',
    xsb: '#########\n###  ####\n#  $ $ ##\n#@ _   ##\n######T##\n#     . #\n#       #\n#########',
    opens: '2026-12-07',
    el: 'schranke',
  },
  {
    title: 'Kaimauer',
    moves: 34,
    pushes: 12,
    sol: 'dRddrruuruulDDuullDDDuRRDrdLuuurDD',
    xsb: '#######\n##    #\n#@$#$ #\n# $   #\n#  #  #\n# .. .#\n#######',
    opens: '2026-12-08',
  },
  {
    title: 'Fischmarkt',
    moves: 31,
    pushes: 10,
    sol: 'ddddrUUUddlllluurDDDuuuluurDDDD',
    xsb: '########\n#  #  ##\n# $#@_##\n#  #   #\n# $#   #\n#  T $ #\n# .#   #\n# .#####\n########',
    opens: '2026-12-09',
    el: 'schranke',
  },
  {
    title: 'Lotsenhaus',
    moves: 39,
    pushes: 11,
    sol: 'dRdrrruuulllDRRurrddlUddllUUddlUluRRluR',
    xsb: '#########\n##  ..  #\n#@$$.   #\n# $ #   #\n##      #\n#########',
    opens: '2026-12-10',
  },
  {
    title: 'Leuchtfeuer',
    moves: 40,
    pushes: 16,
    sol: 'lluRdrruuullDDldRRRRRurDllluuLulDDldRRRR',
    xsb: '#########\n##   #  #\n# $$ #  #\n# $_ #  #\n#  @ T. #\n###### .#\n#########',
    opens: '2026-12-11',
    el: 'schranke',
  },
  {
    title: 'Fährhaus',
    moves: 42,
    pushes: 18,
    sol: 'urrDurrrdLLLDuulDDDRdrrUUdLLuuurrrdLLulDDD',
    xsb: '########\n#      #\n#@ $ $ #\n#   # ##\n##.  $##\n##..  ##\n########',
    opens: '2026-12-12',
  },
  {
    title: 'Sackkarre',
    moves: 125,
    pushes: 33,
    sol: 'LuurrrddLLUdrruulLdllDRlldRdrUURuurrddLLLdlluRuRDrrruullulDrrrddllUdlluRuRlddrUdllddrUluurrdLuuurDldlDrrrruuLLulDrrrddllULuRR',
    xsb: '########\n###  ###\n###   .#\n##. $# #\n#  $@$ #\n# . ## #\n##  ####\n########',
    opens: '2026-12-13',
  },
  {
    title: 'Ladeluke',
    moves: 90,
    pushes: 33,
    sol: 'UluluRRlddrUrULrruullDDrdLdlluuRDrruLrruLulDDrdLdLLulDrdLuuruRDrruulDrdLLLLdlUrrrrdLLLulUU',
    xsb: '#########\n#.###   #\n# ###$  #\n# # $   #\n#D     ##\n#.   $###\n#v  #@###\n#########',
    opens: '2026-12-14',
    el: 'luke',
  },
  {
    title: 'Kaffeelager',
    moves: 146,
    pushes: 42,
    sol: 'RuRRddrruLdlUrUUruulDllddldRRdrruLuLrddlUlUdrruUruulDDDLdlluRRddrruLUlldRurUruulDllDDrrUruLddlddrUUllldRurrddlUruUruulDDDDlluuuRldddrruuruulDllddR',
    xsb: '########\n#####  #\n###    #\n### #. #\n## $ .##\n#@$  $ #\n#### . #\n########',
    opens: '2026-12-15',
  },
  {
    title: 'Gewürzboden',
    moves: 171,
    pushes: 49,
    sol: 'DDldRdrrUULrdrruLdldlluRRRurDDDuullluRdllluRuurrDDLruulldDldRdrrUUdrruLLddlluRRlluuurrDDLruulldDrddrUUrrdLLulluurrDullddrRdrruLLddllURRuuulldDldRdrruuLrddlluUUdrrdLurrrdLL',
    xsb: '########\n##+  ###\n##$# ###\n#  $ $ #\n# ..$  #\n##   # #\n## ### #\n## ###.#\n########',
    opens: '2026-12-16',
  },
  {
    title: 'Bodenluke',
    moves: 152,
    pushes: 56,
    sol: 'RRlddrUrULdrrrULuurrdLulDrddllluuRDldlluRdrRuulDrdLulDDDldRRRlluuuururRurrdLdLrdLLLulDDDldRRRRRlllluuurrruruulDDrdLLLulDDDldRRRurrdLLLLuuuururDrdLLulDDD',
    xsb: '#########\n#####   #\n###     #\n#@$  $$##\n#  $   ##\n##  #####\n#  #   ##\n#..  vD.#\n#########',
    opens: '2026-12-17',
    el: 'luke',
  },
  {
    title: 'Zollschuppen',
    moves: 222,
    pushes: 64,
    sol: 'UruUlDuuurrrddLLdlUrrruullDurrddlLuurrrrdLulllddrrUdlluulldRurrRddlldlUrrruullDulldRdRluurrrdrruLLLLDlluRdddrddlUruUluuRRRdrruLLLLDlluRdrDDDlUddRRRRllluuuuluRdddlUruulldRurDDDuuuRRddLrurruLLLLdlluRdddrDldRRRlluuluurDDDldRR',
    xsb: '#########\n#  _    #\n#   # $ #\n## $$ ###\n##  #####\n##$ #####\n##@T ...#\n#########',
    opens: '2026-12-18',
    el: 'schranke',
  },
  {
    title: 'Seilwinde',
    moves: 149,
    pushes: 50,
    sol: 'LdLUlldRurUUllDlluRuRlddrUrrddldlUUdrrrdLLuruuruulDDDulLdlluRRluurDRllddrUddrdrruLuuLuLulDDurrdLdLruulDlDDuurrdLurrrruLLLulDDlDurrdLrdRdrUUUruLLLulDD',
    xsb: '#########\n##  #  ##\n## $   ##\n# $    ##\n#..$# ###\n#.#   $@#\n#.#. $ ##\n#########',
    opens: '2026-12-19',
  },
  {
    title: 'Waage',
    moves: 199,
    pushes: 74,
    sol: 'dddRRRRuurrdLDlddrUUllllluuurrDDuullddRdRRRUUrrdLulDrDLddrUUluurrdLulDDLLUlDDDldRRluuurrrrddlUruLLLulldRRRRdrUlllulluurrDDldRRRuurrdLulDrDLddrUUluurrdLulDDLLulDDDldRuuurrrrddlUruLLLulldRRRRdrUUluRdrU',
    xsb: '#########\n#@  # #.#\n# #$#   #\n# $ # $ #\n# $    ##\n##T##_ ##\n#  ##  ##\n#  ..# ##\n#########',
    opens: '2026-12-20',
    el: 'schranke',
  },
  {
    title: 'Teekisten',
    moves: 147,
    pushes: 51,
    sol: 'RRdrrUdlluRUUluurDDDDlddrruruLddlluRUrrdLulUUluurDDurrdLDDllddrrUUlldRurUUruLLulldRdRDDurUlluurDDrruLLdrddlUUlUdrruLuLLrrddddlddrUUUUlUdrruLuLrddlU',
    xsb: '########\n#... ###\n##     #\n###  $ #\n####$ ##\n#@$  $ #\n###  . #\n###   ##\n########',
    opens: '2026-12-21',
  },
  {
    title: 'Kontor',
    moves: 188,
    pushes: 56,
    sol: 'DDuurrddLDLruruulldDrruLdllDDlddrUrrUUUlldDuurrdLrddlLLrrruuuruullDDlDDuurrdLrddlLdlUrrruuuruLulDDlDDLruurrdddlLdlUlUUUluurrdLulDDrdddrrrruuLulDDLrurrddlLdlUlUUUUruLdddddrruLdlUUUluRdddlUU',
    xsb: '#########\n#.  #@  #\n#. .#$$ #\n#  #  $ #\n#  #  $##\n# D  # ##\n##v    ##\n###  ####\n#########',
    opens: '2026-12-22',
    el: 'luke',
  },
  {
    title: 'Packraum',
    moves: 146,
    pushes: 53,
    sol: 'rUUluRRuRRlldlddrUrUdrUlLuurDDldlluRdrUrrdLLuruulDDlDDDuuurrdLuuurrDurrdLLLulDDlDDuurrdLdlDldRRRRRlllluururrUluurrdLLulDDlDDuurrdLdlDldRRRurrdLLLL',
    xsb: '#########\n###     #\n### $   #\n#    $###\n# _$  ###\n##$ #####\n#@ #   ##\n#.vTD  .#\n#########',
    opens: '2026-12-23',
    el: 'beides',
  },
  {
    title: 'Kranhaus',
    moves: 206,
    pushes: 91,
    sol: 'UruurDDllddrUUruullllluurDldRRRDDrruuLLLLulDDDrddlUUUUrrrddrUruLLLLuulldRurDlDDDrddlUUUURRllUluRRRlddrRdrruLLLLulDDDrddlUUUUrrrddrddlUUUruLLLuulldRurDlDDDrddlUUUURRllUluRRRRRlllddrRdrruLLLLulDDDrddlUUUUUluR',
    xsb: '#########\n#  .TvD.#\n#  $#####\n##   _  #\n## ##  $#\n##  #$  #\n##  #@$ #\n##  #  ##\n#########',
    opens: '2026-12-24',
    el: 'beides',
  },
  {
    title: 'Zollhof',
    moves: 161,
    pushes: 39,
    sol: 'DDuuRurrdLddddrUdllllUUruuRurDDDDuuullddlddrUUddrRuLdlluurDldRurruuullDDuurrdddlLulluRdrddlUrrruuullDDulldRururrdddlLdlUrrrdLuruuulldDulldRdRRdrUllluurDldRRlldRR',
    xsb: '########\n####   #\n###@a  #\n#  b# ##\n#   #BB#\n##c aCb#\n##   AA#\n########',
    opens: '2026-12-24',
    el: 'fracht',
  },
  {
    title: 'Frachtbrief',
    moves: 139,
    pushes: 44,
    sol: 'uuuruRRllddRURuurrddLLLdlluRuRlddrUrrruullDurrddlLuurDldLdlluRuRRdLururrddLLrUlllDldddrrUrUULuRRdlddlUUdddlluuRluRuRRuRDldRullldRRddlUUluRR',
    xsb: '########\n####  B#\n## a AB#\n#  abAC#\n#  b ###\n# #c ###\n#@  ####\n########',
    opens: '2026-12-24',
    el: 'fracht',
  },
  {
    title: 'Plombe',
    moves: 151,
    pushes: 40,
    sol: 'DDuurrddLdLUdrddllluuRlddrUdrruLruulDrddllluuRRurDDulllddrrUdlluurRurruullDDrruLdlDllddrUdrUrUUlDrdLdlluuRRurruullDDDllddrrUrULLDldRuuruuurrdLulDDurrdL',
    xsb: '#######\n###@  #\n###bc #\n###Ba #\n#C B ##\n# ab ##\n#  AA##\n#######',
    opens: '2026-12-24',
    el: 'fracht',
  },
  {
    title: 'Kaffeesack',
    moves: 160,
    pushes: 44,
    sol: 'ddRRdRRllulldRRdrruuLLdlluuurrDDrrddlULuuullddRluurrdDDrruLLuurDlddrruLuullldddRRUrrddlUUddrrruLLdlUllluuurrDDuullddRdRUdRdrruLuLLdRurDlllluuurrDDuurDulllddRdRR',
    xsb: '#########\n#@   ####\n# #ab####\n# bCA ###\n# a cA  #\n###B B  #\n#########',
    opens: '2026-12-24',
    el: 'fracht',
  },
  {
    title: 'Teeballen',
    moves: 198,
    pushes: 49,
    sol: 'ldRRRULuurDDurrdLrddlUruulllddRluurDldlluRdrUrurrdLrddlULLrrruullDurrddlUlldRullldRRuruulDrdrruLLdLdlluRRRuulDrdLurrrdLrddlUruulllddRluurDldlluRdrUrurrdLrddlULLrrruullDurrddlUlldRullldRRuruulDDrrruL',
    xsb: '########\n###  ###\n### A  #\n# @cba #\n# aBCA #\n#####  #\n########',
    opens: '2026-12-24',
    el: 'fracht',
  },
  {
    title: 'Pfeffersack',
    moves: 168,
    pushes: 54,
    sol: 'uulLLLddllddrrruruLLulluRRRRurDrddLLddllUUUddrruLrrruulDullLdlluRRRRurDrddLLdllUUluRRRlldlldRlddrruUUddrruLrrruuulldlLdDrrrruuLDrdLLLLLururRurDDrdLLLLulluRRddrddlUdlluU',
    xsb: '#########\n#####   #\n#   Ab  #\n#C  ##  #\n# ABa a@#\n# #c  ###\n#     ###\n#########',
    opens: '2026-12-24',
    el: 'fracht',
  },
  {
    title: 'Stempelbank',
    moves: 138,
    pushes: 51,
    sol: 'luRRRRdrUllllddrURurrdLLLruruUruulDDDDrUUluurrdLulDDrdddLulLddlluuRRRRdrUUUluurrdLdddlllddlUluRRRRdrUUUUdlDrddlLuRdrUUUddllllddrUluRRRdrUU',
    xsb: '#########\n##### A #\n#####CB #\n#####aA##\n#####  ##\n# b    ##\n# @ca  ##\n#   #####\n#########',
    opens: '2026-12-24',
    el: 'fracht',
  },
  {
    title: 'Lagerschein',
    moves: 228,
    pushes: 59,
    sol: 'lDrddLLLLdlUrrrrruulDrdLLLuuRlddrruruulDllddLdlluRRRuurrrddlLdLUlldRurrrruulDrdLLLLdlluuuRRRRlllldddrrurUdrruruulDlLddldlluRRRuurrrddlLdLUlldRurrrruulDrdLLLLdlluuurRRRlllldddrrurUdldlluuurrRddrruruulDDrdLLLrdLuuuRlddrruruulDDrdL',
    xsb: '#########\n###### @#\n# b  ca #\n# B# #  #\n# BA Cb #\n#  Aa ###\n#########',
    opens: '2026-12-24',
    el: 'fracht',
  },
  {
    title: 'Warenprobe',
    moves: 129,
    pushes: 56,
    sol: 'RRRddrdLLLuRlLLulldRRRRddlUrrrruulDrdLLLuRlLLulldRRRRddlUrrrruulDrdLLLuRdrUUrULuurDDlddllLLulldRRRRRdldlUrrrUUUddllLLulldRRRRRdrU',
    xsb: '##########\n####  #  #\n####  #C #\n####@bA  #\n#   ###BB#\n#   b c  #\n####   a #\n####  ####\n##########',
    opens: '2026-12-24',
    el: 'fracht',
  },
  {
    title: 'Zollamt',
    moves: 189,
    pushes: 58,
    sol: 'RRRdLulDurrurrDLLddrUluurrdrdLLruulldRlLdlluRRRurrDLdLLuRurDlllldRlddrUUluRRRdLulDurrurrdLLddrUluurrdLulDLdlluRRRurrdLdLLuRurrdrdLuulldRlddrUlullldRRRuurrDLLddrUluurrdrdLLruulldDlluRdllddrU',
    xsb: '#########\n####   ##\n#@b CBb #\n# Ba c  #\n#  #A ###\n#  ######\n#########',
    opens: '2026-12-24',
    el: 'fracht',
  },
  {
    title: 'Freihafen',
    moves: 223,
    pushes: 59,
    sol: 'uRurrDDrddlUdllURRllUluurrrdDuulllddrddrrrUruLddlluRdrUllluluurrrdDRdLuuullDRurDDrddllluUluRdddrrULdlUUluurrrdDrdLuuullDRurDDrddllluUluRdddrrULdlUUluurrrdDrddlluRRuluullDRurDDrdLdlluUluRRldddrruLdlUUluRurrDDrddlluRlluuRurDD',
    xsb: '########\n#    ###\n# b a###\n#@ #  A#\n##acCBA#\n##    ##\n########',
    opens: '2026-12-24',
    el: 'fracht',
  },
  {
    title: 'Zollkutter',
    moves: 186,
    pushes: 59,
    sol: 'uluuRDuRRdLuuRRurrdLrddlULrruulDulDllddrUluRRurrdLrddlULrruullDllddrURRllllldRlddrUUluRRRdLulDurrRuurrdLulDrDLLdlluRuRRdLulDldlddrUUluRRRdLuurrurrdLdLruulDllddrUlllddrUluRRuRRRlllddrUluR',
    xsb: '#########\n#####   #\n### bB C#\n# a  BbA#\n# cc #C #\n#  ######\n# @######\n#########',
    opens: '2026-12-24',
    el: 'fracht',
  },
];

export const LEVELS: readonly LevelEntry[] = DEFS.map((d, i) => ({ ...d, n: i + 1, id: `level-${i + 1}` }));

/** Ab wann Level n spielbar ist (ms seit 1970); ein unbekanntes Level nie */
export function opensAt(n: number): number {
  const l = LEVELS[n - 1];
  return l ? dayStart(l.opens, ADVENT_ZONE) : Infinity;
}

/** Ist der Tag von Level n gekommen? */
export const isOpen = (n: number, now: number): boolean => now >= opensAt(n);

/** Zahl der Level, deren Tag gekommen ist (sie gehen der Reihe nach auf) */
export function openCount(now: number): number {
  let k = 0;
  while (k < LEVELS.length && isOpen(k + 1, now)) k++;
  return k;
}
