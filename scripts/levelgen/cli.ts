// Level-Generator auf der Kommandozeile (Issue #75), siehe `npm run levels -- --help`. Zwei Schritte:
//   gen   erzeugt Kandidaten und hängt sie als JSON-Zeilen an eine Datei an (mehrere Läufe mit anderem --seed parallel)
//   pick  wählt aus allen Dateien zwölf Level, rechnet die zugkürzeste Lösung und schreibt die Einträge für levels.ts
//         samt der Werte für STATES in levels.test.ts
import { appendFileSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { parseLevel } from '../../src/lib/games/sokoban/level.ts';
import { SOLVE_CAP, solveRun } from '../../src/lib/games/sokoban/solver.ts';
import { draft, mulberry } from './generate.ts';
import { moveOptimal } from './optimal.ts';
import { type Candidate, choose, entry, plain } from './pick.ts';

const HELP = `Level-Generator für den Kistenschieber

npm run levels -- gen --seed 1 --boxes 4 --tries 5000 --out kandidaten.jsonl [--plain] [--min 28] [--cap 600000]
  Raum, Ziele, Rückwärtssuche; behält Level mit mindestens --min Schüben, die der Löser des Spiels unter SOLVE_CAP
  löst. Ohne --plain mit Sorten (Fracht), dann muss es ohne Sorten kürzer gehen.

npm run levels -- pick --in a.jsonl,b.jsonl --titles T1,...,T12 --opens 2026-12-24 [--el fracht] [--fives 6]
  [--max-states 15000]
  Wählt die Level mit den meisten Schüben (--fives davon mit 5 Kisten), sortiert nach Schüben und gibt Einträge für
  levels.ts und die Zeile für STATES aus.`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    seed: { type: 'string', default: '1' },
    boxes: { type: 'string', default: '4' },
    tries: { type: 'string', default: '1000' },
    out: { type: 'string', default: 'kandidaten.jsonl' },
    plain: { type: 'boolean', default: false },
    min: { type: 'string', default: '28' },
    cap: { type: 'string', default: '600000' },
    in: { type: 'string', default: 'kandidaten.jsonl' },
    titles: { type: 'string', default: '' },
    opens: { type: 'string', default: '' },
    el: { type: 'string' },
    fives: { type: 'string', default: '6' },
    'max-states': { type: 'string', default: '15000' },
    help: { type: 'boolean', default: false },
  },
});

function gen(): void {
  const rnd = mulberry(Number(values.seed));
  const boxes = Number(values.boxes);
  const sorted = !values.plain;
  for (let t = 0; t < Number(values.tries); t++) {
    const d = draft(rnd, { boxes, sorted, cap: Number(values.cap) });
    if (!d || d.depth < Number(values.min)) continue;
    const L = parseLevel(d.xsb);
    if (L.W > 10 || L.H > 9) continue;
    const run = solveRun(L, L.boxes, L.player, SOLVE_CAP);
    if (run.pushes === null) continue;
    let without: number | null = null;
    if (sorted) {
      const P = parseLevel(plain(d.xsb));
      without = solveRun(P, P.boxes, P.player, 400_000).pushes;
      if (without === null || without >= run.pushes) continue;
    }
    const c: Candidate = { xsb: d.xsb, pushes: run.pushes, states: run.states, plain: without, boxes };
    appendFileSync(values.out, `${JSON.stringify(c)}\n`);
    console.log(`Versuch ${t}: ${run.pushes} Schübe, ${run.states} Stellungen`);
  }
}

function pick(): void {
  const titles = values.titles.split(',').filter(Boolean);
  const all = values.in
    .split(',')
    .flatMap((f) => readFileSync(f, 'utf8').split('\n').filter(Boolean))
    .map((l) => JSON.parse(l) as Candidate);
  const chosen = choose(all, titles.length, Number(values.fives), Number(values['max-states']));
  const lines: string[] = [];
  chosen.forEach((c, i) => {
    const m = moveOptimal(c.xsb);
    if (!m) throw new Error(`Keine zugkürzeste Lösung für\n${c.xsb}`);
    lines.push(entry({ title: titles[i]!, xsb: c.xsb, opens: values.opens, el: values.el }, m));
  });
  console.log(lines.join('\n'));
  console.log(`// STATES: ${chosen.map((c) => c.states).join(', ')}`);
}

if (values.help || !positionals[0]) console.log(HELP);
else if (positionals[0] === 'gen') gen();
else if (positionals[0] === 'pick') pick();
else throw new Error(`Unbekannter Schritt „${positionals[0]}“ (gen oder pick)`);
