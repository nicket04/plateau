#!/bin/bash
# PostToolUse-Hook: formatiert jede Datei, die Claude mit Edit oder Write ändert, mit Prettier.
# Läuft still: Ein Formatierungsfehler soll Claude nicht aufhalten (Syntaxfehler findet der Typecheck).
export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
project="${CLAUDE_PROJECT_DIR:-$PWD}"
prettier="$project/node_modules/.bin/prettier"

# Prettier noch nicht installiert? Dann nichts tun.
[ -x "$prettier" ] || exit 0

# Pfad der geänderten Datei aus der Hook-Eingabe (JSON auf stdin) lesen.
file=$(node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(JSON.parse(s).tool_input?.file_path??"")}catch{}})')

# Nur existierende Dateien innerhalb des Projekts formatieren.
case "$file" in
  "$project"/*) ;;
  *) exit 0 ;;
esac
[ -f "$file" ] || exit 0

cd "$project" && "$prettier" --write --ignore-unknown --log-level silent "$file" >/dev/null 2>&1
exit 0
