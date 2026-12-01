#!/usr/bin/env bash
# Run WebStorm's code inspections headlessly over src/ with the committed project profile.
# usage: WEBSTORM_HOME=/path/to/WebStorm scripts/jetbrains-inspect.sh [outdir]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/docs/jetbrains/inspection-latest}"
rm -rf "$OUT"
"${WEBSTORM_HOME:?set WEBSTORM_HOME}/bin/inspect.sh" "$ROOT" "$ROOT/.idea/inspectionProfiles/Project_Default.xml" "$OUT" -v2 -d "$ROOT/src"
python3 - "$OUT" <<'PY'
import sys, glob, xml.etree.ElementTree as ET
rows = []
for f in sorted(glob.glob(sys.argv[1] + "/*.xml")):
    if f.endswith(".descriptions.xml"): continue
    for p in ET.parse(f).getroot():
        rows.append((f.split("/")[-1][:-4], (p.findtext("file") or "").replace("file://$PROJECT_DIR$/", ""), p.findtext("line"), p.findtext("description")))
open(sys.argv[1] + "/SUMMARY.txt", "w").write("\n".join(f"{a}\t{b}:{c}\t{d}" for a, b, c, d in rows) + "\n")
print(f"{len(rows)} findings -> {sys.argv[1]}/SUMMARY.txt")
PY
