"""Recalculer les comparaisons sans écrire dans le planning de référence."""
import json
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
def solve(variant):
    return json.loads(subprocess.check_output([sys.executable, str(root/"scripts/optimize-december.py"), variant]))

staff = solve("staff")
placement = solve("placement")
report = {"referenceKey": staff["referenceKey"], "staffGainBound": staff["boundMinutes"],
          "staffGain": staff["gainMinutes"], "maxPlaced":placement["bound"] if placement["bound"]==placement["people"] else None, "variants": {}}
for kind in ("time", "shift", "area", "both", "activation", "team", "reserve", "package"):
    result = solve(kind)
    assert result["referenceKey"] == report["referenceKey"]
    report["variants"][kind] = {"stamp": result["stamp"], "extra": result["assignments"], "upperBound": result["upperBound"]}
(root/"december-advice.mjs").write_text("// Généré par scripts/build-coverage-options.py pour le brouillon de décembre.\nexport default "
                                        +json.dumps(report, ensure_ascii=False, separators=(",", ":"))+";\n", encoding="utf8")
