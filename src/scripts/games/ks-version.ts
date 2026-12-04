// Neue Version sichtbar (Issue #37): Einstellungen zeigen den Stand und fragen auf Wunsch nach, das Menü im Spiel bietet
// eine wartende Version an. Den Stand meldet die nachgeladene Anmeldung (pwa-register.ts) über `VERSION_EVENT`; ohne
// Service Worker (Entwicklung, alte Browser) kommt nie einer, dann bleibt es bei der Versionszeile. Texte in
// data/games/texts.ts, welcher Stand gilt, rein in pwa-update.ts.
import { VERSION_STATUS } from '../../data/games/texts';
import { VERSION_CHECK_EVENT, VERSION_EVENT, type VersionState } from './pwa-moment';

const STATES: readonly VersionState[] = ['idle', 'checking', 'current', 'loading', 'waiting'];

/** Stand der Version an Einstellungen und Menü binden (root: das Spiel `<ks-kistenschieber>`) */
export function watchVersion(root: Element, signal: AbortSignal): void {
  const status = root.querySelector<HTMLElement>('[data-ks="version-status"]');
  const check = root.querySelector<HTMLButtonElement>('[data-ks="version-check"]');
  const menu = root.querySelector<HTMLElement>('[data-ks="menu-update"]');
  check?.addEventListener('click', () => document.dispatchEvent(new CustomEvent(VERSION_CHECK_EVENT)), { signal });
  document.addEventListener(
    VERSION_EVENT,
    (e) => {
      const detail = (e as CustomEvent<unknown>).detail;
      const state = STATES.find((s) => s === detail);
      if (!state) return;
      if (status) status.textContent = VERSION_STATUS[state];
      if (check) {
        check.hidden = false;
        // Während gefragt oder geladen wird, nicht noch einmal
        check.disabled = state === 'checking' || state === 'loading';
      }
      if (menu) menu.hidden = state !== 'waiting';
    },
    { signal },
  );
}
