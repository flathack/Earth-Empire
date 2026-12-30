# Stall und berittene Nahkämpfer

In einer neuen freien Partie der Epochen III bis IX Bürger auswählen, **Stall** anklicken und auf trockenem, freiem Boden platzieren. Die Weltkoordinaten bleiben auch beim Laden unverändert. Der Bau kostet ohne Boni 225 Holz und benötigt 90 Arbeitsschritte. Die Grundhaltbarkeit beträgt 1.250 LP.

![Ausbildung in der Bronzezeit](bilder/stall/auswahl.jpg)

Jeder Reiter belegt zwei Bevölkerungsplätze und zwei Plätze im Transportboot. Die Ausbildung reserviert die Bevölkerung sofort. Kosten in der Tabelle sind Nahrung und Gold vor Boni.

| Einheit | Epochen | Kosten | Schritte | LP | Angriff | Aufwertung vom Vorgänger |
|---|---|---|---:|---:|---:|---|
| Reiter | III–IX | 60 + 60 | 86 | 240 | 17 | – |
| Speerreiter | IV–VI | 60 + 60 | 86 | 290 | 23 | – |
| Kriegselefant | IV | 120 + 80 | 96 | 600 | 23 | – |
| Kataphrakt | V–IX | 60 + 60 | 86 | 440 | 24 | Reiter für 65 + 65 |
| Ritter | VI | 60 + 60 | 86 | 400 | 38 | Speerreiter für 80 + 80 |
| Königlicher Kürassier | VII–IX | 60 + 60 | 86 | 605 | 40 | Kataphrakt für 95 + 95 |
| Kaiserlicher Kürassier | IX | 60 + 60 | 86 | 655 | 60 | Königlicher Kürassier für 120 + 120 |

Eine Aufwertung dauert 100 Schritte und ersetzt den Vorgänger auch in laufenden Aufträgen und an Bord. Bei einem späten Spielstart gelten die bis zur Startepoche verfügbaren Aufwertungen als freigeschaltet. Ältere Spielstände und bestehende Szenarien bleiben ohne die Komponente `stable: 1`.

![Eigene Modelle der sieben Reitertypen](bilder/stall/reiter.jpg)

## Nachweise und Grenzen

Die Rust-Regeln stehen in [stable.rs](../crates/earth-sim/src/stable.rs). Nach dem WASM-Build vergleicht `node tools/check-stable.mjs` die privaten Tabellen Bauten, Objekte, Kampf, Upgrades und Typwechsel für EE und AoC. Maßgeblich für die Kürassier-Aufwertung sind Auslöser und Zielobjekt. Der Ereignisname nennt fälschlich Dragoner. Für die Schwertlinie und den Stall gilt laut gedrucktem Technologiebaum einschließlich IX bei Endwert 8. Die Umrechnung der Zeitwerte durch 500 folgt dem Bogenschießplatz. Eine Messung der Laufzeiten in Vergleichspartien steht aus.

Sondereinheiten wie die Gefährtenreiterei und maurische Reiter fehlen bewusst im regulären Angebot. Der Kriegselefant trifft bisher ein einzelnes Ziel. Der Technologiebaum nennt zusätzlich Trampelschaden (#297). Berittene Fernkämpfer am Stall folgen in #298. Gruppe 35 enthält Speerreiter und Ritter sowie Sonderfälle, Gruppe 36 die Familien 15 und 48 einschließlich Kriegselefant (#299).

`node --test tests/stable.test.js` prüft unter anderem die KI, manipulierte Zahlungen und Replay-Prüfsummen. `node tests/stable.mjs` prüft am laufenden Docker-Server Bau, Ausbildung und Neuladen in Deutsch und Englisch. Die [Nahansicht nach dem Laden](bilder/stall/stall.jpg) zeigt den aktuellen Grafikstand. Auf Ryzen 7 7800X3D und RTX 5070 Ti mit Chromium und Vulkan bei 1280 × 800 wurden in beiden kleinen Szenen über jeweils drei Sekunden 60 Browser-Bildcallbacks pro Sekunde gemessen. Die Messung belegt keine Bildrate für große Gefechte. Anatomie und Materialdetails bleiben in #228 offen.
