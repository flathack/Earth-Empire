# Sammeln, Abliefern und Quellenwechsel

Neue Partien verwenden `harvest: 1`. Wer zehn Einheiten trägt, liefert vor der nächsten Entnahme ab. Das gilt auch bei erneutem Rechtsklick. Bei einem Wechsel auf eine andere Rohstoffart geht die bisherige Teilladung zuerst ins Lager. Ist das nächste Lager vollständig umbaut, prüft der Bürger weitere fertige eigene Lager. Ohne erreichbares Ziel stoppt er und behält die Ladung.

Das Grundspielhandbuch beschreibt auf S. 71 und 81 die automatische Fortsetzung an nahen Quellen. Nach Erschöpfung wählt der Bürger ein erreichbares Vorkommen desselben Typs in eigener Sicht. Die Entfernung zur alten Quelle entscheidet, bei Gleichstand die kleinere Objekt-ID. Volle Minen werden übersprungen. Die Suchweite von zwölf Karteneinheiten, die Kapazität von zehn Einheiten und die Auswahl bei Gleichstand sind Szenarioentscheidungen. Die Sichtprüfung verwendet den aktuellen Sichtbereich des Bürgers, auch bei aufgedeckter Karte.

Der [Rust-Kern](../crates/earth-sim/src/harvest.rs) berechnet Arbeitsaufwand, Forschungsabschläge, Ladung, Entnahme, Rückkehr und Minenlimit. Die [Anbindung](../src/harvest.js) verknüpft Arbeiter mit sichtbaren Quellen. Der JavaScript-Host sucht Wege und wendet die Ergebnisse auf die Welt an.

## Vergleichsmessung

Nach `npm run build:kernel` im Projektordner ausführen.

```sh
node tools/bench-harvest.mjs build/ernte.json
node tools/bench-harvest.mjs build/ernte-alt.json --legacy
node --test tests/harvest.test.js
```

Der Versuch umfasst 24 Einzelläufe mit je einem Bürger in der Kupferzeit, sechs Quellen, zwei Karten und den Profilen EE und AoC. Startwert der Ebene ist 42. Für Feldarbeit beginnt die Messung nach Bau von Kornspeicher und Feld. Die JSON-Datei enthält Anfangspositionen, Hin- und Rückwege, Arbeit, Abgaben, Leerlauf, Bestände und Ladung. 10 Schritte entsprechen einer Spielsekunde.

| Quelle | Gutschrift nach 60 s | Gutschrift nach 300 s | Restladung nach 300 s | Hin- und Rückweg zusammen nach 300 s |
| --- | ---: | ---: | ---: | ---: |
| Beeren | 170 | 900 | 7 | 109,5 s |
| Feld | 190 | 960 | 10 | 96,4 s |
| Baum | 100 | 530 | 10 | 186,7 s |
| Gold | 110 | 580 | 1 | 177,9 s am Fluss, 178,0 s auf der Ebene |
| Eisen | 130 | 690 | 0 | 155,1 s |
| Stein | 140 | 740 | 7 | 165,6 s |

Die Gutschriften sind bei diesen Startbedingungen auf beiden Karten und in beiden Profilen gleich. Die erste Goldlieferung erreicht das Lager nach 75 bzw. 76 Schritten. Die alte Regel liefert nur 500 Holz, weil der Bürger nach dem ersten Baum stehen bleibt. Der Messlauf mit `--legacy` stimmt bytegenau mit der vor dem Port gemessenen Ausgabe aus 73cfae0 überein.

Die Werte stammen aus Earth Empire. Die [Jagd](jagd.md) hat eigene Messreihen. Vergleichsläufe der installierten Gold Edition und Fischfang bleiben unter [#67](https://github.com/flathack/Earth-Empire/issues/67) offen. Die Tests sichern zusätzlich Teilladungen, sechs konkurrierende Bergleute, blockierte Lager, Save/Load und Replay. Alte Spielstände ohne Ernteversion verwenden weiterhin den alten Ablauf. Bei abweichenden Versionen in Spielstand und Replay lehnt der Server das Laden ab.
