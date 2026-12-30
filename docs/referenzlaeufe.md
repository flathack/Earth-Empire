# Wiederholbare Messungen am Rust-Kern

[Fallformat v1](../tests/fixtures/river-v1.json) · [Vergleich](../tools/reference.mjs) · [Messprotokoll](recherche/spielumfang.md#messprotokoll)

Im Projektstamm mit der [Rust-Toolchain](rust.md) und Node 24 ausführen.

```sh
npm ci
npm test
mkdir -p build
node tools/reference.mjs > build/reference.json
node tools/reference.mjs --legacy > build/reference-alt.json
```

Der Bericht enthält die Git-Revision, alle Eingaben, die Sollwerte und drei Ist-Reihen pro Fall. Ein Fehler liefert Exitcode 1. `first` nennt den frühesten abweichenden Tick, den Lauf und beide Werte. Der Vergleich erkennt auch zu frühe oder ausgelassene Übergänge, selbst wenn der Endzustand stimmt.

## Messung

Die Ausgangswerte stammen aus 468a97c. Mit `--legacy` bleibt der alte Duellwert von 10 und 0 Lebenspunkten in Schritt 51 erhalten. Die Tabelle zeigt die [aktuelle Trefferregel](treffer.md#gleichzeitige-landtreffer). Ein erneuter Lauf auf 73cfae0 nach dem Rust-Port der Bau- und Produktionsregeln ergab dieselben Übergänge. In beiden Profilen starten zwei Plätze ohne KI im Mehrspielermodus auf der Flusskarte in Epoche 3 mit Szenariovorräten. Jeder Lauf erzeugt das Spiel und die Sicht neu. Die Eingaben gehen in der aufgezeichneten Reihenfolge durch den Replay-Validator. Die Messung erfolgt nach den Befehlen des jeweiligen Ticks, vor dem nächsten Simulationsschritt.

| Profil | Fall | Letzte gemessene Änderung | Drei Läufe in Ticks | Spannweite |
| --- | --- | --- | --- | --- |
| EE | Holz abliefern | 580 Holz | 184, 184, 184 | 0 ms |
| AoC | Holz abliefern | 580 Holz | 184, 184, 184 | 0 ms |
| EE | Duell an der Brücke | 0 und 0 Lebenspunkte | 51, 51, 51 | 0 ms |
| AoC | Duell an der Brücke | 0 und 0 Lebenspunkte | 51, 51, 51 | 0 ms |
| EE | Aufstieg nach Kasernenbau | Epoche 4 | 420, 420, 420 | 0 ms |
| AoC | Aufstieg nach Kasernenbau | Epoche 4 | 420, 420, 420 | 0 ms |

Ein Tick entspricht 100 ms Spielzeit. Die Messung läuft ohne Bildausgabe und ohne Wartezeit. Die Spannweite ist Maximum minus Minimum des letzten Änderungszeitpunkts. Wandzeit und Bildrate sind keine Messgrößen. Eine Messzeile enthält den Tick und die in `fields` benannten Werte. Sie gilt bis zur nächsten Zeile einschließlich des letzten unveränderten Abschnitts bis `until`. Ein besiegter Soldat zählt mit null Lebenspunkten.

## Vergleichsgrenzen

`scenario` enthält vorläufige Werte des Projekts. Kartenaufbau, Bau und Warteschlangen nutzen den WASM-Kern aus `earth-sim`. Der Replay-Host in JavaScript übergibt die Berechnung von Ernte und Treffern an Rust. Der Epochenwechsel dauert im Szenario 270 Ticks ab dem Auftrag bei Tick 150. Die [Szenariobeschleunigung](prototyp.md) beeinflusst diesen Wert.

`reference` bleibt pro Profil auf `null`, bis vollständige Messungen der Gold Edition mit belegtem Versionsstand und vergleichbaren Startbedingungen vorliegen. Der Bericht weist das als „offen“ aus. Die [isolierten Messungen](recherche/laufzeit.md) belegen keine vollständige Partie. Die Spannweite oben gilt nur für den Prototyp.
