# Flugplätze und Abfangjäger

Der [Rust-Kern](../crates/earth-sim/src/aviation.rs) simuliert eine Staffel je Spieler. Der [Browseradapter](../web/aviation.js) betreibt jede Staffel in einer eigenen WASM-Instanz. Der Browservergleich läuft unabhängig vom Freispiel. In normalen Partien fehlen noch Baumenü, Modelle, Befehle, Sichtfilter, Speicherung und KI für die Luftfahrt.

## Referenzen

Das Grundspielhandbuch S. 115–116 beschreibt Flugzeit, Rückflug, Ausweichflugplätze, die Reihenfolge der Landungen und die Reparatur. Bei Zerstörung gehen alle Maschinen im Hangar verloren. Ein Flugplatz fasst 15 Flugzeuge. In der Luft befindliche Jäger suchen bei Verlust der Basis einen erreichbaren Platz. Beim Rückflug sind Angriff und Umleitung gesperrt. Vor dem nächsten Start muss die Maschine repariert und betankt sein.

Die lokalen Tabellen für Bau, Ausbildung, Kampf, Typwechsel und Aufrüstungen ergeben in beiden Profilen ab Epoche X einen Flugplatz für 425 Holz mit 11.000 Lebenspunkten und 140 Bautakten. Jede Maschine kostet je 100 Gold und Eisen und benötigt 100 Takte. Je Aufrüstung sind 120 Takte angesetzt. Die Zeitwerte nutzen wie die anderen Produktionslinien 500 Quellmillisekunden pro Simulationstakt.

| Epoche | Kampf-ID | LP | Angriff | Intervall in Takten | Aufrüstung je Gold und Eisen |
| --- | ---: | ---: | ---: | ---: | ---: |
| X | 72 | 425 | 17 | 1 | – |
| XI | 5 | 502 | 23 | 1 | 60 |
| XI | 77 | 550 | 26 | 1 | 60 |
| XII | 8 | 660 | 236 | 8 | 65 |
| XIII | 210 | 796 | 285 | 8 | 70 |
| XIV | 330 | 941 | 338 | 8 | 75 |

Beide Aufrüstungen in XI sind aufeinanderfolgende Schritte. Der Weltraumjäger der Erweiterung gehört zur Familie 57 und hat eine eigene Entwicklungslinie. Die Schadensmatrix für Angriffsklasse 12 ergibt gegen Flugzeuge 125 %, gegen Bomber 140 % und gegen gewöhnliche Gebäude 0 %. Der gemeinsame Kern rundet halbe Trefferwerte zur geraden Zahl.

## Ablauf und Grenzen

Der Host stellt fertig gebaute Flugplätze mit exakten Weltkoordinaten, Gold und Eisen sowie sichtbare feindliche Kontakte bereit. Eine Ausbildung reserviert einen Stellplatz. Pro Flugplatz läuft ein Auftrag gleichzeitig. Der Kern gibt Treffer an den Host zurück. Im Duell greifen beide Seiten vor der Schadensverteilung an.

Vorläufig gelten ein Start oder eine Landung je Bahn und Takt, Landungen zuerst, bei gleicher Ankunft die frühere Flugzeug-ID zuerst. Der Kern reserviert den direkten Rückweg beim Treibstoffverbrauch. Die Flugzeit einschließlich Rückweg und Wartezeit sowie die Reparatur- und Tankrate kommen aus dem Szenario. Die Browserprobe nutzt 90 Takte, 20 LP und 10 Treibstoffeinheiten pro Takt. Diese Werte, Warteschlangenzeiten, Kurvenflug, Bewegungsmaßstab, Zielpriorität, Projektilflug und Rundung müssen noch im Original gemessen werden. Derzeit bleiben Jäger am Patrouillenziel stehen und Treffer wirken unmittelbar. Trägerflugzeuge, Bomber und Hubschrauber folgen separat in #75.

## Prüfen

- Nach `npm run build:kernel` führt `node --test tests/aviation.test.js` beide Profile durch die komplette Jägerfolge.
- `cargo test -p earth-sim aviation` prüft unter anderem die letzte freie Reservierung, Ankunftsreihenfolge und Verlust der Basis.
- `node tools/check-aviation.mjs` benötigt die lokalen Tabellen in `local/recherche`. Der Prüfer vergleicht pro Profil sechs Jäger, fünf Aufrüstungen und alle Ziel- und Angriffsklassen der jeweiligen Matrix.
- `EARTH_URL=http://127.0.0.1:8081 node tests/aviation.mjs` lädt den ausgelieferten Kern in Chromium. Zwei Staffeln starten, fangen einander ab und kämpfen. Nach Verlust des Heimatplatzes landet der überlebende Jäger auf einem zweiten Flugplatz.
