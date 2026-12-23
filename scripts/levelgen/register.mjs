// Node mit Typ-Entfernung lädt .ts, findet aber Importe ohne Endung nicht (der Spielkern importiert './level'). Dieser
// Haken versucht dann dieselbe Datei mit .ts. Nur für `npm run levels` (Issue #75).
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (err) {
      if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) return next(`${specifier}.ts`, context);
      throw err;
    }
  },
});
