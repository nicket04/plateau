# Plateau

Persönliches Gym-Journal als PWA (Vite, React, TypeScript, Dexie/IndexedDB) für das iPhone.
Die Spezifikation steht in `plateau-spec.md` (nur lokal, nicht im Repo). `gym-journal-spec.md` ist eine alte Kopie davon.
Bedienung, Deployment und iPhone-Installation sind in `README.md` beschrieben.

## Befehle
- Typecheck: `npx tsc --noEmit`
- Alle Tests: `npm test` · eine Datei: `npx vitest run src/logic.test.ts`
- Build wie auf GitHub: `npm run build` · Dev-Server: `npm run dev`
- Node kommt aus Homebrew. Wird `node` nicht gefunden: `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"`

## Regeln
- UI-Texte und Code-Kommentare auf Deutsch.
- Datenbank-Änderungen: in `src/db.ts` eine neue `db.version(n)` hinzufügen, alte Versionen nie ändern. Dazu `SCHEMA_VERSION` in `src/backup.ts` erhöhen und ältere Backups in `parseBackup` umwandeln. Die echten Trainingsdaten liegen nur auf dem iPhone und dürfen bei einem Update nicht verloren gehen.

## Stolperfallen
- `git push` auf `main` veröffentlicht sofort auf GitHub Pages (wenn die Tests grün sind).
- Zielplattform ist Safari auf dem iPhone: Safe Areas, Touch statt Hover, die installierte App hat einen eigenen Speicher getrennt von Safari.
- Service Worker und Offline-Modus laufen nicht über `http://192.168…` (iOS verlangt HTTPS). Offline nur mit `npm run build && npm run preview` testen.
- Icons und Startbilder erzeugt `npm run icons` (`scripts/make-icons.mjs`, schreibt auch `index.html`). Verwendet werden die Dateien in `public/`, die Icons im Hauptordner sind nur Vorlagen.
- Hooks in `.claude/settings.json`: Prettier formatiert jede bearbeitete Datei, und vor dem Beenden laufen Typecheck und Tests (`scripts/claude-hooks/`). Schlägt etwas fehl, kommt die Fehlerausgabe zurück.
