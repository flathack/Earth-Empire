# Großkarten für freie Partien

Im [Atlas](http://127.0.0.1:8080/atlas.html?kind=1&size=7&seats=2&seed=42) oder in der Lobby eine generierte Landschaft wählen. Alle sieben Landschaften bieten die beiden zusätzlichen Größen. Die Lobby erlaubt zwei bis acht Plätze, der Atlas auch eine Einzelvorschau. Der Szenarioeditor verwendet dieselbe Liste für zwei Seiten.

| Größe | Index | Seitenlänge | Spielbare Koordinaten je Achse | Fläche gegenüber Gigantisch |
| --- | ---: | ---: | ---: | ---: |
| Gigantisch | 5 | 448 m | −224 bis +224 m | 1,00× |
| Kolossal | 6 | 768 m | −384 bis +384 m | 2,94× |
| Titanisch | 7 | 1024 m | −512 bis +512 m | 5,22× |

Die beiden neuen Größen sind eigene Erweiterungen. Die bisherigen Indizes 0 bis 5, Geländefassung 3 und Ressourcenfassung 2 bleiben erhalten. Die Größenangabe steht wie bisher in `mapSize` beziehungsweise im Szenario in `size`. Die gemeinsame Prüfung von Server und Client fragt über `terrain_size_count()` die Anzahl beim Rust-Kern ab. Ältere Builds können die beiden neuen Indizes nicht laden. [Kartengenerator und Spielstandprüfung](kartengenerator.md#spielbetrieb) beschreiben die übrigen Angaben.

## Sicht, Bau und Bewegung

- Pro Platz bleiben 100 × 100 Sichtzellen gespeichert. Eine Zelle entspricht 7,68 bzw. 10,24 m. Die Sichtprüfung vergleicht die Abstände der Zellen mit dem Sichtradius. Bei 12 m Reichweite auf Titanisch sind die eigene Zelle und die vier direkten Nachbarn sichtbar. Diagonale Nachbarzellen können selbst dicht an einer Zellgrenze verborgen bleiben. Das gilt auch für die KI.
- Der Boden hat im spielbaren Bereich höchstens 512 Abschnitte je Achse. Bei den beiden neuen Größen liegen die Stützpunkte 1,5 bzw. 2 m auseinander. Sichtbare Küsten können deshalb geringfügig von der berechneten Wasserlinie abweichen. Klicks und Bauaufträge behalten die freien Weltkoordinaten. Die Geländehöhe und die Baufläche prüft der Kern an der tatsächlichen Position.
- Der direkte Weg wird in Abständen bis 0,5 m geprüft. Bei Hindernissen sucht A* mit 2 m Abstand zwischen Hilfspunkten. Auf Titanisch sind das bis zu 262.144 Punkte. Kosten und Vorgänger benötigen im WASM zusammen 2 MiB pro Suche, dazu kommt die Warteschlange. Viele weite Umwege im selben Takt können die Simulation verzögern. Sehr schmale Wege können ausfallen.
- Die KI-Tests prüfen Erkundung, Bau und mögliche Fährziele. Eine komplette Inselpartie bis zum Sieg ist damit nicht belegt.

## Lokale Stichprobe

Ryzen 7 7800X3D, Node.js 26.8.1, Release-WASM, Ebene mit acht Plätzen, Startwert 42, keine Befehle. Nach einem Aufwärmlauf wurde der Median aus sieben Läufen ermittelt. Der Start misst `createGame`. Für die Taktzeit wurde die Dauer der ersten Sichtberechnung und 20 Aufrufe von `step` mit jeweils anschließender Sichtberechnung durch 20 geteilt. Netzwerk und Grafik sind ausgenommen.

| Breite | Objekte nach 20 Takten | Start | Zeit pro Takt |
| ---: | ---: | ---: | ---: |
| 448 m | 763 | 1,13 ms | 0,63 ms |
| 768 m | 1844 | 2,78 ms | 1,40 ms |
| 1024 m | 3121 | 5,15 ms | 2,52 ms |

Ein separater Aufruf von `terrainPath` zwischen den beiden Stadtzentren auf Mittelmeer mit zwei Plätzen, Startwert 42 und ohne zusätzliche Gebäudehindernisse benötigte auf Titanisch rund 72 ms für 338 Zwischenpunkte. Das ist eine Einzelmessung. Sie zeigt die Kosten einer langen Suche um das Binnenmeer.

## Prüfungen

- `cargo test -p earth-sim --lib terrain::` prüft unter anderem einen 1023 m langen Querweg mit Hindernis und die Anlegestellen der KI. `cargo test -p earth-sim --test supplies --test terrain_access` prüft Startvorräte, Landverbindungen und Hafenrouten.
- Nach `npm run build:kernel` prüfen `node --test tests/{generated-match,generated-vision,harbor,scenarios,map-view,controls}.test.js` in Bash unter anderem ungerundete Bauplätze nach dem Laden, Replay, Nebel, KI, Hafenbau, Editor und Minikarte.
- Bei laufendem Spielserver prüft `MAP_SIZE=7 node tests/generated-match.mjs` die größte Mittelmeerkarte im Browser mit zwei Teilnehmern und erneutem Beitritt.
