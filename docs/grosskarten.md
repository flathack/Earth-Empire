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

## Wald in der Kartenübersicht

Ab 80 m Kameradistanz fasst der Renderer sichtbare Kronen und Stämme nach Geometrie und Material zusammen (#337). Jede Instanz erhält die Weltmatrix des ursprünglichen Bauteils. Ab vier gleichen Teilen genügt ein Zeichenaufruf. Die Auswahlringe bleiben separat. Die Gruppierung erfolgt nach der Sichtprüfung und gilt nur für die Hauptkamera. Für die nächste Auswahl und die Spiegelung stehen die einzelnen Bäume wieder zur Verfügung. Beim Zurückzoomen werden die Gruppen freigegeben.

Der [Browsertest](../tests/forest-large-live.mjs) vergleicht die gezeichneten Teile mit der erwarteten Menge im Kameravolumen. Bei doppelten, unbekannten oder fehlenden Teilen schlägt er fehl. Er misst die CPU-seitige Dauer des Animationscallbacks einschließlich Wartezeiten und über asynchrone WebGL-Timer die GPU-Zeit. Beide Messungen überlappen sich. Die Werte in [forest337.jsonl](bench/forest337.jsonl) sind jeweils Median und 95. Perzentil in Millisekunden. Die Bildrate zählt fertige Renderaufrufe in drei Sekunden.

### Messung auf 448 m

Chromium 151.0.7922.34, Linux, ANGLE/Vulkan, 1920 × 1080, Ryzen 7 7800X3D, zwei RTX 5070 Ti. Ausgangsstand 2920f0b. Die Tabelle zeigt GPU 1. Die Aufrufe zählen nur die Bäume im Farbpass. Die Zeiten umfassen die ganze Szene.

| Klima | Bilder | Bäume sichtbar | Aufrufe alt → neu | CPU-Median alt → neu | GPU-Median alt → neu | FPS alt → neu |
|---|---|---:|---:|---:|---:|---:|
| Gemäßigt | [alt](bilder/modelle/wald337/42-alt.jpg) · [neu](bilder/modelle/wald337/42-neu.jpg) | 420 | 840 → 14 | 3,9 → 3,0 | 0,81 → 0,87 | 59,9 → 60,0 |
| Winter | [alt](bilder/modelle/wald337/2-alt.jpg) · [neu](bilder/modelle/wald337/2-neu.jpg) | 371 | 742 → 14 | 10,1 → 4,6 | 0,86 → 0,87 | 49,5 → 60,0 |
| Wüste | [alt](bilder/modelle/wald337/7-alt.jpg) · [neu](bilder/modelle/wald337/7-neu.jpg) | 378 | 755 → 14 | 5,2 → 3,9 | 0,78 → 0,79 | 59,9 → 59,9 |

Gezeichnete Baumzahl und Dreieckszahl blieben gleich. Die drei Hainaufnahmen bei 24 m waren pixelgleich. Der mittlere absolute Farbunterschied der Übersichtsaufnahmen betrug normiert höchstens 0,000135 über das gesamte JPEG. Bei gemäßigtem Klima und Wüste stieg das 95. Perzentil der GPU-Zeit auf GPU 1 von unter einer auf knapp drei Millisekunden.

Auf GPU 0 lagen die drei neuen Übersichten bei 58,6 bis 59,9 FPS. Während der früheren Messungen erreichte eine andere Anwendung laut `nvidia-smi pmon -d 1 -s u` auf dieser Karte zeitweise 98 % SM-Auslastung. Der Browserprozess mit aktiver Rechenlast war dort ebenfalls sichtbar. Für den zweiten Durchlauf wurde nur für den Testprozess `DRI_PRIME=pci-0000_03_00_0!` mit `MESA_VK_DEVICE_SELECT_FORCE_DEFAULT_DEVICE=1` gesetzt und GPU 1 über die Prozessmessung bestätigt. Die Hintergrundlast wechselte zwischen den Läufen. Die geringere Zahl der Aufrufe ist reproduzierbar. Der Anteil der Optimierung an der FPS-Änderung lässt sich aus diesen Messungen allein nicht bestimmen.

Mit [NVIDIA-Umgebung und Docker](modelle.md#wald-nach-klima) pro Startwert 42, 2 und 7 ausführen. Für die Vergleichsmessung der alten Version entfällt die Prüfung auf gruppierte Aufrufe.

```sh
FOREST_PROFILE=1 FOREST_SEED=7 FOREST_RUN=wueste node tests/forest-large-live.mjs
FOREST_PROFILE=1 FOREST_SEED=7 FOREST_RUN=titan FOREST_SIZE=7 node tests/forest-large-live.mjs
```

Auf [Titanisch](bilder/modelle/wald337/titan.jpg) mit 2.171 geladenen Bäumen und 1.781 gezeichneten Bäumen waren ebenfalls 14 Aufrufe nötig. Bei 52,5 FPS lag die CPU-Zeit bei 12,3 / 20,7 ms und die GPU-Zeit bei 1,29 / 1,31 ms. Im Hain wurden 56,3 FPS erreicht. Weitere Optimierung und Messungen bei Kamerafahrten sind unter #338 offen.
