# Großkarten für freie Partien

Im [Atlas](http://127.0.0.1:8080/atlas.html?kind=1&size=7&seats=2&seed=42) oder in der Lobby eine generierte Landschaft wählen. Alle sieben Landschaften bieten die beiden zusätzlichen Größen. Die Lobby erlaubt zwei bis acht Plätze, der Atlas auch eine Einzelvorschau. Der Szenarioeditor verwendet dieselbe Liste für zwei Seiten.

| Größe | Index | Seitenlänge | Spielbare Koordinaten je Achse | Fläche gegenüber Gigantisch |
| --- | ---: | ---: | ---: | ---: |
| Gigantisch | 5 | 448 m | −224 bis +224 m | 1,00× |
| Kolossal | 6 | 768 m | −384 bis +384 m | 2,94× |
| Titanisch | 7 | 1024 m | −512 bis +512 m | 5,22× |

Die beiden neuen Größen sind eigene Erweiterungen. Die bisherigen Indizes 0 bis 5, Geländefassung 3 und Ressourcenfassung 2 bleiben erhalten. Die Größenangabe steht wie bisher in `mapSize` beziehungsweise im Szenario in `size`. Die gemeinsame Prüfung von Server und Client fragt über `terrain_size_count()` die Anzahl beim Rust-Kern ab. Ältere Builds können die beiden neuen Indizes nicht laden. [Kartengenerator und Spielstandprüfung](kartengenerator.md#spielbetrieb) beschreiben die übrigen Angaben.

## Sicht, Bau und Bewegung

- Neue Partien auf Kolossal und Titanisch prüfen die tatsächliche Entfernung zum Mittelpunkt des Kontakts. Bei 12 m Sicht ist ein Ziel genau 12 m entfernt sichtbar. Ein weiter entferntes Ziel bleibt selbst in derselben Geländezelle verborgen. Die Entscheidung gilt auch für die KI, geteilte Sicht, Verfolgung, Angriffsbefehle und automatische Zielwahl.
- Im Spielstand und im Replay kennzeichnet `contactVision: 1` diese Regel. Fehlt die Komponente, bleibt die bisherige Zellprüfung erhalten. Die Version muss im aktuellen Zustand und im Anfangszustand der Wiederholung übereinstimmen. Positionen und Radien der Sichtquellen werden für die Kontaktprüfung im Rust-Kern räumlich indiziert. Dieser Index wird bei einem Wechsel der Partei oder nach dem Laden rekonstruiert und nicht an Clients übertragen.
- Die Geländemaske bleibt bei 100 × 100 Zellen pro Platz. Schneidet ein Sichtkreis eine Zelle, gilt deren Gelände als erkundet. Liegt der Zellmittelpunkt im Kreis, ist das Gelände hell. Der Client hellt auch Zellen mit tatsächlich sichtbaren Kontakten auf. Das Raster bleibt an Nebelrändern erkennbar. Ein heller Boden allein erlaubt keinen Angriff.
- Der Boden hat im spielbaren Bereich höchstens 512 Abschnitte je Achse. Bei den beiden neuen Größen liegen die Stützpunkte 1,5 bzw. 2 m auseinander. Sichtbare Küsten können deshalb geringfügig von der berechneten Wasserlinie abweichen. Klicks und Bauaufträge behalten die freien Weltkoordinaten. Die Geländehöhe und die Baufläche prüft der Kern an der tatsächlichen Position.
- Der direkte Weg wird in Abständen bis 0,5 m geprüft. Bei Hindernissen sucht A* mit 2 m Abstand zwischen Hilfspunkten. Auf Titanisch sind das bis zu 262.144 Punkte. Kosten und Vorgänger benötigen im WASM zusammen 2 MiB pro Suche, dazu kommt die Warteschlange. Viele weite Umwege im selben Takt können die Simulation verzögern. Sehr schmale Wege können ausfallen.
- Die KI-Tests prüfen Erkundung, Bau und mögliche Fährziele. Eine komplette Inselpartie bis zum Sieg ist damit nicht belegt.

## Lokale Stichprobe

Ryzen 7 7800X3D, Node.js 26.8.1, Release-WASM, Ebene mit acht Plätzen, Startwert 42, keine Befehle. Nach einem Aufwärmlauf wurde der Median aus sieben Läufen ermittelt. Der Start misst `createGame`. Für die Taktzeit wurde die Dauer der ersten Sichtberechnung und 20 Aufrufe von `step` mit jeweils anschließender Sichtberechnung durch 20 geteilt. Netzwerk und Grafik sind ausgenommen.

| Breite | Objekte nach 20 Takten | Start | Zeit pro Takt |
| ---: | ---: | ---: | ---: |
| 448 m | 763 | 1,36 ms | 0,67 ms |
| 768 m | 1844 | 3,03 ms | 1,26 ms |
| 1024 m | 3121 | 4,79 ms | 1,92 ms |

Der [Vergleich von vier gleichzeitigen Marschgruppen](umwege.md) dokumentiert die Laufzeit der Wegsuche sowie den Abgleich von 288 Land- und Wasserrouten. Der Geländecache benötigt pro Karte bis zu 1 MiB zusätzlich und hält höchstens zwei Karten. Neue Großkarten verteilen lange Marschumwege auf mehrere Takte.

Bei 1920 × 1080 Pixeln erreichte die Startansicht von Mittelmeer mit zwei Plätzen, Titanisch und Startwert 42 auf einer RTX 5070 Ti in Chromium mit Vulkan 60 Bilder pro Sekunde über 120 Bildintervalle. Die Messung umfasst keine Massenschlacht.

## Prüfungen

- `cargo test -p earth-sim --lib terrain::` prüft unter anderem einen 1023 m langen Querweg mit Hindernis und die Anlegestellen der KI. `cargo test -p earth-sim --test supplies --test terrain_access` prüft Startvorräte, Landverbindungen und Hafenrouten.
- Nach `npm run build:kernel` prüfen `node --test tests/{generated-match,generated-vision,harbor,scenarios,map-view,controls}.test.js` in Bash unter anderem ungerundete Bauplätze nach dem Laden, Replay, Nebel, KI, Hafenbau, Editor und Minikarte.
- Bei laufendem Spielserver prüft `MAP_SIZE=7 node tests/generated-match.mjs` die größte Mittelmeerkarte im Browser mit zwei Teilnehmern und erneutem Beitritt.
