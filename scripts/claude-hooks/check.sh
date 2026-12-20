#!/bin/bash
# Stop-Hook: Claude ist erst fertig, wenn Typecheck und Tests grün sind.
# Exit 2 schickt Claude mit der Fehlerausgabe (stderr) zurück an die Arbeit.
export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

# Seit dem letzten Commit nichts am Code geändert? Dann gibt es nichts zu prüfen.
if git rev-parse --git-dir >/dev/null 2>&1 &&
  [ -z "$(git status --porcelain -- src index.html vite.config.ts tsconfig.json package.json 2>/dev/null)" ]; then
  exit 0
fi

# Ohne installierte Abhängigkeiten lässt sich nichts prüfen (z. B. direkt nach dem Klonen).
[ -x node_modules/.bin/tsc ] || exit 0

if ! out=$(node_modules/.bin/tsc --noEmit 2>&1); then
  { echo "Typecheck fehlgeschlagen (npx tsc --noEmit):"; echo "$out" | head -n 60; } >&2
  exit 2
fi

if ! out=$(node_modules/.bin/vitest run --silent 2>&1); then
  { echo "Tests fehlgeschlagen (npm test):"; echo "$out" | tail -n 80; } >&2
  exit 2
fi

exit 0
