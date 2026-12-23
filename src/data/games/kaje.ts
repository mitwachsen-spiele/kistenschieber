// Stil „An der Kaje“, wörtlich aus dem Entwurf: welche Textur auf welchem Block liegt, Maße, Farben von Zielen,
// Markierungen, Schatten und Konfetti, die Figur Frauke und der Schmuck (Poller, Möwe).
import { type Flat, ellipse, square } from '../../lib/games/oblique/geometry';
import { type Look, type Part, eyes, pair } from '../../lib/games/oblique/models';
import { type BlockFaces, granit, kai, kiste, klinker, wasser, wasserSeite } from '../../lib/games/oblique/textures';

/** Tinte: Konturen und Zielrahmen */
export const INK = '#1d2838';

/** Mauerhöhe (halbhoch) */
export const WH = 0.5;
/** Kistengröße, mittig in der Zelle */
export const K = 0.8;
/** Oberkante des Wasserrands, 0,3 unter dem Boden */
export const RING_Z = -0.3;

export type BlockKind = 'floor' | 'wall' | 'crate' | 'crateOk' | 'ring';

/** Texturen je Block: Klinker auf Granit, Kaimauer, Kiste (auf dem Ziel grün mit Haken), Wasser */
export const KAJE_BLOCKS: Readonly<Record<BlockKind, BlockFaces>> = {
  floor: { top: klinker, side: granit },
  wall: { top: kai, side: granit },
  crate: { top: kiste(), side: kiste({ brace: true }) },
  crateOk: { top: kiste({ ok: true, check: true }), side: kiste({ ok: true, brace: true }) },
  ring: { top: wasser, side: wasserSeite },
};

/** Höhe der Blöcke (Boden, Kiste und Wasser ganze Blöcke, Mauer halbhoch) */
export const BLOCK_HEIGHT: Readonly<Record<BlockKind, number>> = { floor: 1, wall: WH, crate: 1, crateOk: 1, ring: 1 };

/** Ziel: drei flache Quadrate (halbe Kante, Farbe, Höhe) */
export const GOAL: readonly { readonly half: number; readonly col: string; readonly z: number }[] = [
  { half: 0.38, col: INK, z: 0.004 },
  { half: 0.31, col: '#ffd23f', z: 0.006 },
  { half: 0.15, col: INK, z: 0.008 },
];

/**
 * Fracht nach Sorte (Kapitel 3): Farben aus dem Entwurf (Kaffee, Tee, Gewürze). Damit die Sorte nicht nur an der Farbe
 * hängt, tragen Ziel und Kiste dieselbe weiße Form: Kaffee Kreis, Tee Raute, Gewürze Quadrat.
 * Ziel: Tinte (halbe Kante 0,4), Farbe (0,33), Form in der Mitte; Kiste: kleine Platte obenauf (Tinte 0,3, Farbe 0,25)
 * mit derselben Form. Auf dem Ziel ihrer Sorte bleibt die Kiste grün mit Haken, ohne Platte
 */
export const FRACHT = {
  col: { 1: '#8a5a34', 2: '#3f9a3c', 3: '#e0503c' },
  shape: { 1: 'kreis', 2: 'raute', 3: 'quadrat' },
  mark: '#ffffff',
  goal: { rim: { half: 0.4, z: 0.004 }, core: { half: 0.33, z: 0.006 }, mark: { half: 0.13, z: 0.008 } },
  plate: { rim: 0.3, core: 0.25, mark: 0.11, lift: 0.002 },
} as const;

/** Sorte 1 bis 3 (0 ist ohne Sorte und sieht aus wie immer) */
export type FrachtSort = keyof typeof FRACHT.col;

/** Form der Sorte um (cx, cy) mit halber Größe h: Kreis, Raute (etwas größer, damit sie gleich schwer wirkt), Quadrat */
export function frachtShape(sort: FrachtSort, cx: number, cy: number, h: number): Flat[] {
  const shape = FRACHT.shape[sort];
  if (shape === 'kreis') return ellipse(cx, cy, h, h);
  if (shape === 'quadrat') return square(cx, cy, h * 0.85);
  const d = h * 1.25;
  return [
    [cx, cy - d],
    [cx + d, cy],
    [cx, cy + d],
    [cx - d, cy],
  ];
}

/** Warnfarbe von Schalter und Schrankenpfosten: Schalter und Schranke haben dieselbe Farbe */
export const HAZ = '#f0b429';

/** Schalter: drei flache Quadrate, innen grün, solange eine Kiste darauf steht, sonst grau */
export const PLATE = {
  rim: [
    { half: 0.4, col: INK, z: 0.004 },
    { half: 0.34, col: HAZ, z: 0.005 },
  ],
  core: { half: 0.25, z: 0.007, pressed: '#5fb36a', idle: '#9aa0ab' },
} as const;

/** Ein Quader der Schranke in Feldkoordinaten; `edge` = helle Oberkante, `bias` verschiebt ihn in der Tiefe */
export interface GateBox {
  readonly i: number;
  readonly j: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
  readonly col: string;
  readonly edge?: boolean;
  readonly bias?: number;
}

/** Schlagbaum in vier Stücken, rot und weiß im Wechsel */
const BAR = ['#e0442f', '#ffffff'] as const;

/**
 * Schranke auf Feld (r, c) wie im Entwurf: gelber Pfosten am Rand des Durchgangs, der Baum liegt zu quer darüber und
 * steht offen senkrecht. `across` = Durchgang von links nach rechts
 */
export function gateBoxes(r: number, c: number, open: boolean, across: boolean): GateBox[] {
  const seg = (n: number) => BAR[n % 2]!;
  const post: GateBox = across
    ? { i: c + 0.4, j: r + 0.02, z: 0, w: 0.2, d: 0.16, h: 0.62, col: HAZ, edge: true }
    : { i: c + 0.02, j: r + 0.42, z: 0, w: 0.16, d: 0.2, h: 0.62, col: HAZ, edge: true };
  const bar = [0, 1, 2, 3].map((n): GateBox => {
    if (across)
      return open
        ? { i: c + 0.43, j: r + 0.05, z: 0.62 + n * 0.24, w: 0.14, d: 0.12, h: 0.24, col: seg(n), bias: -0.3 }
        : { i: c + 0.43, j: r + 0.18 + n * 0.2, z: 0.44, w: 0.14, d: 0.2, h: 0.14, col: seg(n) };
    return open
      ? { i: c + 0.05, j: r + 0.43, z: 0.62 + n * 0.24, w: 0.12, d: 0.14, h: 0.24, col: seg(n) }
      : { i: c + 0.18 + n * 0.2, j: r + 0.43, z: 0.44, w: 0.2, d: 0.14, h: 0.14, col: seg(n) };
  });
  return [post, ...bar];
}

/** Bodenluke: drei flache Quadrate, innen dunkel; voll mit blauem Deckel und Griff */
export const SINK = {
  rim: [
    { half: 0.47, col: INK, z: 0.004 },
    { half: 0.43, col: HAZ, z: 0.005 },
  ],
  hole: { half: 0.36, z: 0.006, open: '#101722', full: '#3f6fb5' },
  lid: { half: 0.26, z: 0.007, col: '#5b8fd6' },
  /** Griff des Deckels: von (0,24|0,47) bis (0,76|0,53) in der Zelle */
  grip: { i0: 0.24, j0: 0.47, i1: 0.76, j1: 0.53, z: 0.008, col: '#3f6fb5' },
} as const;

/**
 * Tor auf Feld (r, c) wie im Entwurf: zu ein Holztor mit zwei Eisenbändern quer im Durchgang, offen ein flaches Brett
 * am Boden. `across` = Durchgang von links nach rechts
 */
export function doorBoxes(r: number, c: number, open: boolean, across: boolean): GateBox[] {
  const wood = '#9a6a3e';
  const iron = '#4a4f5a';
  if (open)
    return [
      across
        ? { i: c + 0.42, j: r, z: 0, w: 0.16, d: 1, h: 0.04, col: '#7a5432' }
        : { i: c, j: r + 0.42, z: 0, w: 1, d: 0.16, h: 0.04, col: '#7a5432' },
    ];
  const leaf: GateBox = across
    ? { i: c + 0.38, j: r, z: 0, w: 0.24, d: 1, h: 0.92, col: wood, edge: true }
    : { i: c, j: r + 0.38, z: 0, w: 1, d: 0.24, h: 0.92, col: wood, edge: true };
  const bands = [0.18, 0.68].map((z): GateBox =>
    across
      ? { i: c + 0.36, j: r + 0.02, z, w: 0.28, d: 0.96, h: 0.07, col: iron, bias: 0.01 }
      : { i: c + 0.02, j: r + 0.36, z, w: 0.96, d: 0.28, h: 0.07, col: iron, bias: 0.01 },
  );
  return [leaf, ...bands];
}

/** Rand einer Kiste: ausgewählt, Tipp, festgefahren */
export const MARK = { sel: '#f0a531', hint: '#2ec4b6', stuck: '#e0442f' } as const;
/** Pfeile: Tipp, wählbar, führt in eine Sackgasse */
export const ARROW_FILL = { hint: '#2ec4b6', sel: '#f0a531', dead: '#a3aab3' } as const;
/** Größe der Pfeile (1 = Feld-Pfeil des Entwurfs): Der Tipp steht allein und muss auch auf dem Handy auffallen */
export const ARROW_SCALE = { hint: 1.5, sel: 1, dead: 1 } as const;
/** Heller Saum um den Tipp-Pfeil, damit er sich vom gelb-schwarzen Ziel abhebt */
export const ARROW_HALO = 'rgba(255,255,255,.9)';

/** Linienbreiten in px bei Maßstab 1: Markierung, Pfeil-Kontur, helle Oberkanten */
export const LINE = { mark: 3.2, arrow: 2.2, edge: 1.1 } as const;

/** Helle Oberkante von Mauer, Kiste und Schrankenpfosten */
export const EDGE = {
  wall: 'rgba(255,255,255,.38)',
  crate: 'rgba(255,255,255,.4)',
  gate: 'rgba(255,255,255,.4)',
} as const;

/** Schatten: am Boden vor Mauern (Verlauf), unter Kisten (drei Lagen) und unter der Figur (rund) */
export const SHADOW = {
  contact: { from: 'rgba(20,24,34,.32)', to: 'rgba(20,24,34,0)', edge: 0.5, inner: 0.2, z: 0.003 },
  crate: [
    { half: 0.56, alpha: 0.07 },
    { half: 0.5, alpha: 0.08 },
    { half: 0.45, alpha: 0.1 },
  ],
  crateRgb: '29,40,56',
  figure: { rx: 0.34, ry: 0.3, from: 'rgba(29,40,56,.34)', to: 'rgba(29,40,56,0)', z: 0.01 },
} as const;

/** Konfetti beim Sieg, reihum */
export const CONFETTI = ['#ffd23f', '#3c9656', '#ffffff', '#f0a531'] as const;

/** Frauke, die Stauerin */
export const FRAUKE: Look = {
  skin: '#f1c6a3',
  skinD: '#dea582',
  hand: '#f1c6a3',
  shoe: '#6e4527',
  shoeH: 0.1,
  legs: '#3b4150',
  hips: '#3b4150',
  torso: '#3e6e4c',
  sleeve: '#8db4d6',
  extra: (l) => [
    [0.078 + l, -0.045, 0.43, 0.012, 0.09, 0.22, '#8db4d6', null, 'f'],
    ...pair([0.083 + l, 0.075, 0.46, 0.008, 0.055, 0.045, '#2f5a3c', null, 'f']),
    [-0.165 + l, -0.155, 0.72, 0.08, 0.31, 0.24, '#b0582a'],
    [0.13 + l, -0.14, 0.89, 0.03, 0.28, 0.05, '#b0582a', null, 'f'],
    [-0.245 + l, -0.04, 0.6, 0.08, 0.08, 0.26, '#b0582a'],
    [-0.24 + l, -0.045, 0.84, 0.07, 0.09, 0.03, '#d6453b'],
    [-0.165 + l, -0.165, 0.9, 0.33, 0.33, 0.05, '#b8352d'],
    [-0.15 + l, -0.15, 0.95, 0.3, 0.3, 0.08, '#d6453b'],
    [-0.05 + l, -0.05, 1.03, 0.1, 0.1, 0.08, '#f3eee4'],
    [0.15 + l, -0.03, 0.735, 0.006, 0.06, 0.016, '#a0473a', null, 'f'],
    ...pair([0.15 + l, 0.088, 0.76, 0.008, 0.035, 0.025, '#ea9a8c', null, 'f']),
  ],
};

export const FRAUKE_TEXT =
  'Rote Wollmütze mit Bommel, Zopf, grüne Weste mit Taschen über hellblauem Hemd, feste Stiefel.';

/** Poller auf der Kaimauer */
export const BOLLARD: readonly Part[] = [
  [-0.12, -0.12, 0, 0.24, 0.24, 0.18, '#2e3440'],
  [-0.155, -0.155, 0.18, 0.31, 0.31, 0.06, '#3a414e'],
  [-0.1, -0.1, 0.24, 0.2, 0.2, 0.03, '#4a5262'],
];

/** Möwe (sitzt auf dem Poller oben rechts) */
export const GULL: readonly Part[] = [
  [-0.12, -0.06, 0.05, 0.22, 0.12, 0.1, '#f2f2ee'],
  [0.08, -0.045, 0.12, 0.09, 0.09, 0.08, '#ffffff'],
  [0.17, -0.015, 0.14, 0.06, 0.03, 0.025, '#f2b52c'],
  ...pair([-0.1, 0.06, 0.08, 0.17, 0.02, 0.07, '#9aa3ad']),
  [-0.18, -0.04, 0.08, 0.06, 0.08, 0.04, '#3b3f46'],
  ...pair([0.0, 0.01, 0, 0.02, 0.02, 0.05, '#f2b52c']),
  ...eyes(0.17, 0.045, 0.16, 0.02, 0.02, 0.012),
];

/** Was decoFor (sokoban/scene.ts) für den Kai braucht */
export const KAJE_DECO = { bollard: BOLLARD, gull: GULL, wallHeight: WH } as const;
