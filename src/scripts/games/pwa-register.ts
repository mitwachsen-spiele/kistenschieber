// Das Spiel als App: meldet den Service Worker an (nachgeladen von KistenschieberGame.astro, nur im Build). Er
// speichert das Spiel, damit es auch ohne Netz startet. Fehler bleiben still, das Spiel läuft auch ohne.
// Als installierte App bittet die Seite still um dauerhaften Speicher (schützt die Spielstände); im Browser-Tab nicht,
// weil manche Browser dort nachfragen würden.
//
// Neue Versionen: Eine installierte App wird meist nur angehalten und beim Tipp aufs Symbol fortgesetzt, ohne neu zu
// laden – eine wartende Version käme so wochenlang nicht an. Darum übernimmt die Seite sie selbst, aber nur in einem
// sicheren Moment (Entscheidungen rein und getestet in pwa-update.ts): Startbildschirm, Levelwahl, Einstellungen oder
// „Geschafft!“. Auslöser: ein sicherer Moment beginnt (das Spiel meldet `SAFE_EVENT`), die Seite startet in einem,
// oder sie kommt nach langer Pause zurück. Dann fragt sie nach einer neuen Version, bittet eine wartende um
// skipWaiting und lädt einmal neu, sobald diese die Seite übernimmt – aber nur, wenn der Moment dann noch sicher ist
// (das Kind kann dazwischen eine Lektion öffnen); sonst erst beim nächsten Auslöser in einem sicheren Moment. Nach
// „Geschafft!“ kommt die Seite mit der nächsten Lektion zurück, wie nach „Weiter“. Mitten in einer Lektion wird nie
// von selbst neu geladen, Eltern müssen nichts tun.
//
// Sichtbar (Issue #37): Die Anmeldung meldet jeden Stand der Version (`VERSION_EVENT`, versionState in pwa-update.ts);
// die Einstellungen zeigen ihn und fragen auf Wunsch nach (`VERSION_CHECK_EVENT`), das Menü im Spiel bietet eine
// wartende Version an und übernimmt sie auf Wunsch sofort (`VERSION_NOW_EVENT`): Dann lädt die Seite gleich neu, auch
// mitten in der Lektion – das sagt der Knopf.
import { SERVICE_WORKER } from '../../data/pwa';
import { browserStore } from './browser-store';
import {
  SAFE_EVENT,
  VERSION_CHECK_EVENT,
  VERSION_EVENT,
  VERSION_NOW_EVENT,
  longPause,
  registrationOptions,
  safeMoment,
  shouldApply,
  shouldReload,
  versionState,
  type GameMoment,
} from './pwa-update';

/** Zuletzt übernommen (sessionStorage, übersteht das Neuladen): gegen eine Schleife von Neuladen */
const APPLIED_KEY = 'kistenschieber.updated';

/** Was das Spiel dafür anbietet (ks-kistenschieber.ts) */
type Game = Element & { updateMoment(): GameMoment };
const game = (): Game | null => {
  const el = document.querySelector('ks-kistenschieber');
  return el && 'updateMoment' in el ? (el as Game) : null;
};

const lastApplied = () => {
  try {
    return Number(sessionStorage.getItem(APPLIED_KEY)) || 0;
  } catch {
    return 0;
  }
};
const remember = (now: number) => {
  try {
    sessionStorage.setItem(APPLIED_KEY, String(now));
  } catch {
    /* dann schützt nur der Merker der Seite */
  }
};

/** Was die Teile der Anmeldung gemeinsam wissen */
type Flags = {
  armedAt: number; // letzter Auslöser
  applying: boolean; // um skipWaiting gebeten, die Übernahme steht aus
  taken: boolean; // die neue Version steuert die Seite, neu geladen wird im nächsten sicheren Moment
  wanted: boolean; // auf Wunsch (Menü) um skipWaiting gebeten: nach der Übernahme sofort neu laden
};

/** Stand der Version melden (Einstellungen, Menü) und nach einer neuen fragen */
function versionReport(reg: ServiceWorkerRegistration, f: Flags, found: () => void) {
  let checking = false; // eine Frage nach einer neuen Version läuft
  let checked = false; // seit dem Laden schon einmal fertig gefragt
  const report = () =>
    document.dispatchEvent(
      new CustomEvent(VERSION_EVENT, {
        detail: versionState({ waiting: !!reg.waiting || f.taken, installing: !!reg.installing, checking, checked }),
      }),
    );
  /** Nach einer neuen Version fragen; ist eine da, lädt sie im Hintergrund und meldet sich über updatefound */
  const ask = () => {
    checking = true;
    report();
    const end = (ok: boolean) => {
      checking = false;
      checked ||= ok;
      report();
      if (ok) found();
    };
    reg.update().then(
      () => end(true),
      () => end(false),
    );
  };
  return { report, ask };
}

/** Die Knöpfe zur Version: „Nach neuer Version suchen“ (Einstellungen) und „Jetzt starten“ (Menü) */
function versionButtons(reg: ServiceWorkerRegistration, f: Flags, ask: () => void) {
  // In den Einstellungen, einem sicheren Moment: Eine gefundene Version startet dann von selbst
  document.addEventListener(VERSION_CHECK_EVENT, () => {
    f.armedAt = Date.now();
    ask();
  });
  document.addEventListener(VERSION_NOW_EVENT, () => {
    // Die neue Version steuert die Seite schon (übernommen, aber der Moment war nicht mehr sicher): nur neu laden
    if (f.taken) return location.reload();
    const waiting = reg.waiting;
    if (f.applying || !waiting) return;
    f.applying = true;
    f.wanted = true;
    remember(Date.now());
    waiting.postMessage({ type: 'skip-waiting' });
  });
}

/** Ist das Spiel gerade in einem sicheren Moment? */
const safeNow = () => {
  const inGame = game()?.updateMoment();
  return (
    !!inGame &&
    safeMoment({
      ...inGame,
      persistent: browserStore().persistent, // ohne localStorage ginge der Spielstand mit dem Neuladen verloren
      visible: document.visibilityState === 'visible',
    })
  );
};

/** Übernimmt wartende Versionen an sicheren Stellen */
function watchUpdates(reg: ServiceWorkerRegistration) {
  const f: Flags = { armedAt: 0, applying: false, taken: false, wanted: false };
  let hiddenAt = 0; // seit wann die Seite verborgen ist

  const tryReload = () => {
    if (!shouldReload({ taken: f.taken, safe: safeNow(), armedAt: f.armedAt, now: Date.now() })) return;
    f.taken = false;
    // Nach „Geschafft!“ weiter mit der nächsten Lektion, sonst derselbe Bildschirm
    const resume = game()?.updateMoment().resume;
    if (resume) history.replaceState(history.state, '', resume);
    location.reload();
  };
  const tryApply = () => {
    const waiting = reg.waiting;
    if (f.applying || f.taken || !waiting || !navigator.serviceWorker.controller) return;
    const now = Date.now();
    if (!shouldApply({ waiting: true, armedAt: f.armedAt, lastApplied: lastApplied(), now, safe: safeNow() })) return;
    f.applying = true;
    remember(now);
    waiting.postMessage({ type: 'skip-waiting' });
  };
  const { report, ask } = versionReport(reg, f, tryApply);
  const trigger = () => {
    f.armedAt = Date.now();
    tryReload();
    tryApply();
    ask();
  };

  /** Ist die Version, die gerade lädt, fertig, zählt sie noch, solange das Fenster nach einem Auslöser offen ist */
  const watch = (next: ServiceWorker | null) =>
    next?.addEventListener('statechange', () => {
      report();
      if (next.state === 'installed') tryApply();
    });
  // Lädt beim Anmelden schon eine (der Browser fragt beim Aufruf der Seite selbst nach), kam ihr updatefound vor uns
  watch(reg.installing);
  reg.addEventListener('updatefound', () => {
    watch(reg.installing);
    report();
  });
  // Nur wenn die Seite selbst darum gebeten hat: Beim allerersten Besuch übernimmt clients.claim() die Seite auch.
  // Zwischen Bitte und Übernahme kann das Kind eine Lektion geöffnet haben: dann noch nicht, erst beim nächsten Auslöser
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!f.applying) return;
    f.applying = false;
    f.taken = true;
    // Auf Wunsch aus dem Menü: sofort, derselbe Bildschirm (eine Lektion beginnt neu)
    if (f.wanted) location.reload();
    else tryReload();
  });
  versionButtons(reg, f, ask);
  // 1. Ein sicherer Moment beginnt (Bildschirm gewechselt, „Geschafft!“ nach dem Konfetti)
  document.addEventListener(SAFE_EVENT, (e) => {
    const after = (e as CustomEvent<{ after?: number } | null>).detail?.after ?? 0;
    setTimeout(trigger, after);
  });
  // 2. Zurück nach langer Pause
  document.addEventListener('visibilitychange', () => {
    const now = Date.now();
    if (document.visibilityState === 'hidden') hiddenAt = now;
    else {
      if (longPause(hiddenAt, now)) trigger();
      hiddenAt = 0;
    }
  });
  report();
  // 3. Die Seite startet in einem sicheren Moment (auch nach einem Neuladen von Hand)
  if (safeNow()) trigger();
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const start = () => {
    navigator.serviceWorker
      .register(SERVICE_WORKER.url, registrationOptions(SERVICE_WORKER.scope))
      .then((reg) => {
        watchUpdates(reg);
        // Die Seite meldet sich: Ist sie die einzige Spielseite, räumt der Service Worker alte Caches weg
        navigator.serviceWorker.controller?.postMessage({ type: 'tidy' });
      })
      .catch(() => {});
    const installed =
      matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (installed) navigator.storage?.persist?.().catch(() => {});
  };
  // Erst nach dem Laden: Das Spiel startet zuerst
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}
