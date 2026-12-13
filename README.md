# Plateau

Persönliches Gym-Journal als Progressive Web App (PWA). Alle Daten bleiben lokal auf dem Gerät (IndexedDB).

## Voraussetzungen

- Node.js ≥ 20.19 (`node -v` prüfen)

## Lokal starten

```bash
npm install      # einmalig bzw. nach Änderungen an package.json
npm run dev      # Entwicklungsserver mit Live-Reload
```

Der Server zeigt zwei Adressen an:

- `Local:   http://localhost:5173/` → im Browser auf dem Mac öffnen
- `Network: http://192.168.x.x:5173/` → auf dem iPhone in Safari öffnen (gleiches WLAN)

Hinweis: Über die `http://192.168…`-Adresse laufen Offline-Modus und dauerhafter Speicher nicht,
weil das iPhone dafür HTTPS verlangt. Das klappt erst nach dem Deployment.

## Produktions-Build testen

```bash
npm run build    # erzeugt den Ordner dist/ (inkl. Service Worker)
npm run preview  # liefert dist/ unter http://localhost:4173 aus
```

## Splash-Screens

Die Startbilder für das iPhone (`public/splash/`) werden aus `public/icon.svg` erzeugt.
Nach einer Änderung am Icon neu erzeugen:

```bash
npm run splash
```

Das Skript (`scripts/make-splash.mjs`) trägt die passenden `<link>`-Tags automatisch in `index.html` ein.

## Offline testen (am Mac)

```bash
npm run build
npm run preview
```

`http://localhost:4173` einmal öffnen, dann den Server mit `Ctrl+C` beenden und die Seite neu laden:
Die App lädt weiter, weil der Service Worker alle Dateien gespeichert hat.

## Tests

```bash
npm test         # alle Tests einmal ausführen
npm run test:watch  # Tests bei jeder Änderung neu ausführen
```

## Projektstruktur

```
index.html          Einstiegsseite (Meta-Tags fürs iPhone, Icon)
vite.config.ts      Build-Konfiguration + PWA-Manifest
public/             Dateien, die unverändert ausgeliefert werden (Icons)
src/main.tsx        Startpunkt: rendert React, registriert Service Worker
src/App.tsx         App-Rahmen mit Tab-Leiste
src/db.ts           Datenbank (Dexie/IndexedDB) und Datentypen
src/seed.ts         Vorbefüllte Übungsliste (wird beim ersten Start angelegt)
src/exercise.ts     Logik rund um Messtypen und Graph-Metriken
src/logic.ts        Reine Logik: Formatierung, „Letztes Mal“, Vorbefüllung
src/chart.ts        Reine Logik für den Verlaufsgraphen (Werte pro Metrik, Zeitraum)
src/workoutStore.ts Datenbank-Funktionen für Trainings und Sätze
src/templateStore.ts Vorlagen speichern, Training aus Vorlage starten
src/backup.ts       JSON-Backup (Export/Import), CSV-Export, Backup-Erinnerung
src/share.ts        Datei über das Teilen-Menü weitergeben bzw. herunterladen
src/components/     Wiederverwendbare Bausteine (Screen, Toggle, Zahlenfelder, Übungsliste …)
src/index.css       Farben (CSS-Variablen) und Styles
src/screens/        Bildschirme der einzelnen Tabs (training/, history/, more/)
*.test.ts           Tests (Vitest)
```

## Backup

Alle Daten liegen nur auf dem Gerät (IndexedDB in Safari). So sicherst du sie:

1. In der App: **Mehr → Backup & Export → „Backup exportieren (JSON)“**
2. Im Teilen-Menü **„In Dateien sichern“** wählen, z. B. einen Ordner in iCloud Drive.

Wiederherstellen: **Mehr → Backup & Export → „Backup importieren …“** und die JSON-Datei wählen.
Achtung: Der Import **ersetzt** alle Daten auf dem Gerät (die App fragt vorher nach).

Ist das letzte Backup älter als 14 Tage, erscheint im Training-Tab ein Hinweis.

Zusätzlich gibt es einen **CSV-Export** aller Sätze (Semikolon-getrennt, Dezimalkomma) zum Anschauen
in Numbers oder Excel. Zum Wiederherstellen eignet sich nur die JSON-Datei.

Das JSON-Format hat ein Feld `schemaVersion`. Ändert sich das Datenformat in einer späteren Version,
wandelt die App ältere Backups beim Import um.

## Deployment (GitHub Pages)

Die App läuft unter **https://nicket04.github.io/plateau/**.

Veröffentlicht wird automatisch: Bei jedem `git push` auf `main` startet der Workflow
`.github/workflows/deploy.yml` auf GitHub. Er installiert die Abhängigkeiten, führt die Tests aus
(schlägt einer fehl, wird nichts veröffentlicht), baut die App mit `BASE_PATH=/plateau/` und lädt
sie auf GitHub Pages hoch. Das dauert etwa eine Minute; den Fortschritt siehst du im Repo unter
**Actions** oder im Terminal:

```bash
gh run watch
```

Einmalige Einrichtung (schon erledigt):

```bash
gh auth login                               # bei GitHub anmelden
gh auth refresh -h github.com -s workflow   # Recht, Workflows hochzuladen
gh repo create plateau --public --source=. --remote=origin --push
gh api -X POST repos/nicket04/plateau/pages -f build_type=workflow   # Pages über Actions
```

## Auf dem iPhone installieren

1. In **Safari** https://nicket04.github.io/plateau/ öffnen (andere Browser können unter iOS keine Web-App installieren).
2. Unten auf **Teilen** (Quadrat mit Pfeil nach oben) tippen.
3. Nach unten scrollen → **„Zum Home-Bildschirm“** → **Hinzufügen**.
4. Plateau ab jetzt nur noch über das Icon auf dem Home-Bildschirm öffnen.

Wichtig: Die installierte App hat einen **eigenen Speicher**, getrennt von Safari. Daten, die du
vorher im Safari-Tab eingegeben hast, sind in der installierten App nicht da (bei Bedarf per
Backup exportieren und in der App importieren).
