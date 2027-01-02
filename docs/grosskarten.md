# Großkarten für freie Partien

Im [Atlas](http://127.0.0.1:8080/atlas.html?atlas=1&kind=1&size=7&seats=2&seed=42) oder in der Lobby eine generierte Landschaft wählen. Alle sieben Landschaften bieten die vier zusätzlichen Größen. Die Lobby erlaubt zwei bis acht Plätze, der Atlas auch eine Einzelvorschau. Der Szenarioeditor verwendet dieselbe Liste für zwei Seiten.

| Größe | Index | Seitenlänge | Spielbare Koordinaten je Achse | Fläche gegenüber Gigantisch |
| --- | ---: | ---: | ---: | ---: |
| Gigantisch | 5 | 448 m | −224 bis +224 m | 1,00× |
| Kolossal | 6 | 768 m | −384 bis +384 m | 2,94× |
| Titanisch | 7 | 1024 m | −512 bis +512 m | 5,22× |
| Kontinental | 8 | 2048 m | −1024 bis +1024 m | 20,90× |
| Welt | 9 | 3072 m | −1536 bis +1536 m | 47,02× |

Die vier Großkarten sind eigene Erweiterungen. Die bisherigen Indizes 0 bis 5, Geländefassung 3 und Ressourcenfassung 2 bleiben erhalten. Die Größenangabe steht wie bisher in `mapSize` beziehungsweise im Szenario in `size`. Die gemeinsame Prüfung von Server und Client fragt über `terrain_size_count()` die Anzahl beim Rust-Kern ab. Ältere Builds können neuere Indizes nicht laden. [Kartengenerator und Spielstandprüfung](kartengenerator.md#spielbetrieb) beschreiben die übrigen Angaben.

## Vergleich mit Empire Earth

In den beiden Originaleditoren hat die größte Zufallskarte auf der Ebene **220 × 220 Felder**. Der [Messbericht](recherche/kartenskripte.md#seitenlängen-im-szenarioeditor) enthält alle sechs Größen und die Kontrollmessung. Im Original hat die größte Ebene 27,44-mal die Fläche der kleinsten. In Dawn to Orbit wächst die Fläche von 128 m auf 3.072 m Seitenlänge um den Faktor 576.

### Wie viel Platz bleibt zwischen zwei Spielern?

Als Vergleich dient der kleinste Abstand zwischen den Mittelpunkten zweier direkt benachbarter Hauptstädte. Auf Kontinental und Welt sind das 12,25 m einschließlich 25 cm Abstand zwischen den Bauflächen. Der [Vergleichstest](../tools/bench-town-spacing.mjs) prüft in beiden Profilen die Platzierung am Grenzwert und einen Zentimeter davor. Die kleineren Karten verwenden noch die kompakten Bauflächen mit 6,25 m Mindestabstand.

| Ebene mit zwei Spielern | Startabstand in Mindestabständen |
| --- | ---: |
| Empire Earth, Gigantic | 143,93 |
| The Art of Conquest, Gigantic | 174,84 |
| Dawn to Orbit, Gigantisch | 47,31 |
| Dawn to Orbit, Titanisch | 108,13 |
| Dawn to Orbit, Kontinental | 110,87 |
| Dawn to Orbit, Welt | 166,04 |

Auf unserer größten Karte liegen die beiden Städte bei Startwert 42 rund 2.034 m auseinander. Gemessen am Platzbedarf der Hauptstädte liegt das zwischen den beiden [gemessenen Originalstarts](recherche/kartenskripte.md#startabstände-der-hauptstädte). Die Startpositionen wechseln mit dem Startwert. Jede Tabellenzeile beschreibt eine Stichprobe.

Für die gesamte Seitenlänge ergibt sich eine andere Reihenfolge. Die [Eckmessung](recherche/kartenskripte.md#startabstände-der-hauptstädte) ergibt für die größte Originalebene rechnerisch rund 156 Mindestabstände. Kontinental bietet rund 167, Welt rund 251. Das ist eine Schätzung anhand eines Gebäudetyps. Hänge, Ressourcen, Straßen und Wasser reduzieren die tatsächlich nutzbare Fläche. Der Faktor 20,90 aus der ersten Tabelle gilt nur innerhalb von Dawn to Orbit.

### Wie lange läuft ein Bürger über die Karte?

Nach dem Kernel-Build misst `node tools/bench-map-crossing.mjs` die Spielzeit für einen Marsch von West nach Ost auf der Ebene im Grundprofil. Zwei Plätze, Startwert 42, ein Bürger ohne Boni. Start und Ziel liegen auf der Mittellinie jeweils zehn Meter vom Rand entfernt. Die Zeit umfasst Wegsuche und Umwege. Die Entfernung ist die Luftlinie.

| Größe | Strecke | Takte | Spielzeit |
| --- | ---: | ---: | ---: |
| Gigantisch | 428 m | 1.270 | 2 min 7 s |
| Kontinental | 2.028 m | 6.222 | 10 min 22,2 s |
| Welt | 3.052 m | 9.342 | 15 min 34,2 s |

Das sind Messwerte der eigenen Simulation. Für den [Vergleich mit der Gold Edition](https://github.com/flathack/Dawn-to-Orbit/issues/334) muss auch dort die relative Strecke von rund 99 % der Kartenbreite auf einer ebenen Karte ohne Geschwindigkeitsboni gemessen werden. Startabstände und tatsächlich nutzbare Baufläche sind getrennt zu vergleichen.

Der [Geländetest](bench/terrain66.json) prüfte für Kontinental je drei Karten pro Landschaft. In den sieben Gruppen mit `firstSize=8` waren 2.995 von 5.376 Hauspositionen frei. Auf Ebene waren es 739 von 768, auf kleinen Inseln 80 von 768. Die Stichprobe enthält auch Wasserflächen. Sie beschreibt die Chance auf einen freien Bauplatz an den Messpunkten. Wie viele zusammenhängende Städte Platz finden, hängt zusätzlich von Gebäudegrundrissen, Wegen und der Küstenlinie ab.

## Sicht, Bau und Bewegung

- Neue Partien auf Kolossal, Titanisch, Kontinental und Welt prüfen die tatsächliche Entfernung zum Mittelpunkt des Kontakts. Bei 12 m Sicht ist ein Ziel genau 12 m entfernt sichtbar. Ein weiter entferntes Ziel bleibt selbst in derselben Geländezelle verborgen. Die Entscheidung gilt auch für die KI, geteilte Sicht, Verfolgung, Angriffsbefehle und automatische Zielwahl.
- Im Spielstand und im Replay kennzeichnet `contactVision: 1` diese Regel. Fehlt die Komponente, bleibt die bisherige Zellprüfung erhalten. Die Version muss im aktuellen Zustand und im Anfangszustand der Wiederholung übereinstimmen. Positionen und Radien der Sichtquellen werden für die Kontaktprüfung im Rust-Kern räumlich indiziert. Dieser Index wird bei einem Wechsel der Partei oder nach dem Laden rekonstruiert und nicht an Clients übertragen.
- Die Geländemaske bleibt bei 100 × 100 Zellen pro Platz. Schneidet ein Sichtkreis eine Zelle, gilt deren Gelände als erkundet. Liegt der Zellmittelpunkt im Kreis, ist das Gelände hell. Der Client hellt auch Zellen mit tatsächlich sichtbaren Kontakten auf. Das Raster bleibt an Nebelrändern erkennbar. Ein heller Boden allein erlaubt keinen Angriff.
- Der Boden hat im spielbaren Bereich höchstens 512 Abschnitte je Achse. Die Stützpunkte liegen je nach Großkarte 1,5 bis 6 m auseinander. Sichtbare Küsten können deshalb geringfügig von der berechneten Wasserlinie abweichen. Klicks und Bauaufträge behalten die freien Weltkoordinaten. Die Geländehöhe und die Baufläche prüft der Kern an der tatsächlichen Position.
- Der direkte Weg wird in Abständen bis 0,5 m geprüft. Bei Hindernissen sucht A* mit 2 m Abstand zwischen Hilfspunkten. Auf Welt sind das bis zu 2.359.296 Punkte. Kosten und Vorgänger benötigen im WASM zusammen 9 MiB pro Suche, dazu kommt die Warteschlange. Viele weite Umwege im selben Takt können die Simulation verzögern. Sehr schmale Wege können ausfallen.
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

## Rohstoffe und Kamerafahrten

Für #338 bleiben die Weltmatrizen der Bäume und Mineralvorkommen nach ihrer Platzierung fest. Die Ansicht darf weiterhin Detailstufe, Markierung und Material wechseln. Vor der genauen Schnittprüfung eines Baumes prüft die automatische Sicht, ob überhaupt eine Sichtlinie durch die umschließende Kugel läuft. Alle 21 Baumformen sind in beiden Detailstufen auf diesen Radius geprüft. Die Sichtregeln des Servers und die freie Platzierung bleiben unverändert.

Ab 80 m zeichnet der Browser auch Gold, Eisen und Stein in Gruppen mit gleichem Material und gleicher Geometrie. Bleibt die Reihenfolge der festen Teile gleich, kann er Instanzmatrizen und räumliche Grenzen weiterverwenden. Bei einem Wechsel des Materials, der Geometrie oder der Gruppenmitglieder erfolgt die Zuordnung neu. Der Browsertest vergleicht alle tatsächlich gezeichneten Teile mit der erwarteten Menge im Kameravolumen und prüft die Auswahl eines Goldvorkommens vor und nach Entfernen und Wiederherstellen im Beobachterstand.

### Messungen

[24 Einzelmessungen](bench/resources338.jsonl) auf GPU 0 mit Chromium 151.0.7922.34, RTX 5070 Ti, Ryzen 7 7800X3D, 1920 × 1080, ANGLE/Vulkan. Die Vergleichsfassung 86390ad lief auf demselben Rechner. Pro Stand, Karte und Ansicht lief eine Messung über drei Sekunden. Die maximale beobachtete SM-Last eines anderen Prozesses auf dieser GPU betrug 11 bzw. 10 Prozent. CPU-Last und Taktraten wechselten. Während der Vergleichsreihe lief zeitweise auch der Docker-Build. Diese kurzen Läufe belegen keine dauerhafte Mindestbildrate.

| Größe und Startwert | Hain FPS | Übersicht FPS | Kamerafahrt FPS | p95 Bildabstand der Fahrt | Aufrufe für Mineralien in der Übersicht alt → neu |
|---|---:|---:|---:|---:|---:|
| 768 m, 42 | 60,0 | 60,0 | 59,9 | 18,2 ms | 371 → 12 |
| 768 m, 7 | 59,9 | 59,9 | 59,9 | 18,0 ms | 365 → 12 |
| 1024 m, 42 · [alt](bilder/modelle/gross338/42-base.jpg) · [neu](bilder/modelle/gross338/42-final.jpg) | 56,7 | 59,7 | 60,0 | 19,5 ms | 669 → 12 |
| 1024 m, 7 · [alt](bilder/modelle/gross338/7-base.jpg) · [neu](bilder/modelle/gross338/7-final.jpg) | 60,0 | 59,9 | 60,0 | 20,9 ms | 657 → 12 |

Bei 2.171 geladenen Bäumen und Startwert 7 sank der Median der Hauptthreadzeit in der Übersicht von 11,8 auf 6,9 ms. Davon entfielen 4,9 → 1,9 ms auf die Sichtprüfung, 2,2 → 1,1 ms auf die Vorbereitung des Szenengraphen, 0,5 → 0,5 ms auf die Entitätsanimation und unter 0,1 ms auf die Minikarte. Die GPU-Zeit stieg von 1,45 auf 1,65 ms. Die Zahl der gezeichneten Rohstoffe blieb gleich. Die vier Hainbilder waren pixelgleich, der größte normierte mittlere Farbunterschied der Übersichtsbilder betrug 0,000238.

Die Fahrt folgt einer Sinuskurve über 322,6 bzw. 430,1 m bei 70 % Kartenbreite als Kameradistanz. Die Zeitwerte in den Feldern mit Endung `Ms` sind Median und p95. `slow` zählt Bildabstände über 25 ms. `scene` erfasst die Sichtprüfung, `graph` die Vorbereitung bis zur Gruppierung, `batches` die Gruppenbildung, `submit` den restlichen Rendervorgang und `terrain` die Geländeaktualisierung inklusive Spiegelpass. Die Minikarte zeigt eine feste Momentaufnahme ohne neue Serverupdates.

Mit derselben NVIDIA-Umgebung wie oben auf einem laufenden Docker-Server ausführen. Für Kolossal `FOREST_SIZE=6` setzen. Für den Vergleich mit 86390ad das unbenannte erste Kind jedes Mineralvorkommens im Test als `outcrop` markieren und einen Aufruf pro sichtbarem Vorkommen erwarten.

```sh
FOREST_PROFILE=1 FOREST_PAN=1 FOREST_CHECK=1 FOREST_SIZE=7 FOREST_SEED=7 FOREST_RUN=titan node tests/forest-large-live.mjs
```

Der Hain auf Titanisch mit Startwert 42 blieb zunächst unter dem Ziel mit 56,7 FPS.

## Wasserspiegelung im Inland

Auf generierten Karten prüft der Client einmalig je 8 × 8 Zellen des gerenderten Geländes. Liegen alle Eckpunkte mehr als fünf Zentimeter über Wasser, bleibt auch das Innere der Dreiecke trocken. Gemeinsam genutzte Randpunkte zählen für beide Nachbarfelder. Den äußeren Saum prüft der Renderer immer. Nur wenn kein möglicher Wasserbereich im Sichtfeld liegt, entfällt die zweite Kamerafahrt für das Spiegelbild. Die Flusssiedlung behält ihre eigene Prüfung.

Die [32 Messungen](bench/water339.jsonl) vergleichen 84af7a3 mit #339 auf Kolossal und Titanisch bei Startwert 7 und 42. Die vier Haine benötigten keinen Spiegelpass mehr. Der Median der Geländezeit sank von 1,5–2,1 auf 0–0,1 ms. An Küste und Rand blieb die Spiegelung in jedem Bild aktiv, beim Überqueren der Küste in 90–123 von 180 Bildern. Alle zwölf statischen Full-HD-Bilder waren bytegleich. Die neuen Kurzläufe erreichten 59,6–60,0 FPS auf der RTX 5070 Ti. Die Kosten sanken nicht überall. An der Küste von Titanisch mit Startwert 42 stieg der Geländezeit-Median von 1,7 auf 2,2 ms.

Mit obiger Umgebung wiederholen, für den alten Server zusätzlich FOREST_BASELINE=1 setzen.

```sh
FOREST_WATER=1 FOREST_PROFILE=1 FOREST_SIZE=7 FOREST_SEED=7 FOREST_RUN=water node tests/forest-large-live.mjs
```

## Sichtbare Rohstoffgruppen

Ab 448 m Kartenbreite fasst der Browser unbewegliche Bäume, Gold, Eisen und Stein in 32 × 32 m große Bereiche zusammen. Die Bereiche betreffen ausschließlich die Darstellung. Weltpositionen und Bauaufträge bleiben frei. Die Grenzen umschließen die Kugeln aller Teilmodelle, beide Baumdetailstufen und den Auswahlring. Nach der Ernte kann die Grenze etwas zu groß bleiben. Leere Bereiche werden entfernt.

Die Hauptkamera behält auch Bereiche im Schattenvolumen der Sonne. Die Spiegelkamera prüft ihre eigene Perspektive. Die bereits berechneten Weltmatrizen bleiben unverändert. Ab 64 m Mindestabstand zum gesamten Bereich genügt die ferne Baumstufe. Nähert sich die Kamera, gilt wieder der individuelle Abstand je Baum. Die Auswahl arbeitet mit den einzelnen Objekten.

Der Browsertest prüft vor jeder Zeitmessung, ob ein übersprungener Bereich einzelne sichtbare Teilmodelle oder Schattenwerfer enthalten hätte. Er vergleicht außerdem die eingereichten Modelle mit der Einzelprüfung und testet Auswahl, Entfernung und Wiedererscheinen eines Goldvorkommens. Die Felder `totalCells`, `visibleCells` und `retained` zählen alle Bereiche, die für Kamera oder Schatten benötigten Bereiche und die darin enthaltenen Rohstoffe vor der Feinprüfung.

```sh
FOREST_PROFILE=1 FOREST_PAN=1 FOREST_CHECK=1 FOREST_SIZE=7 FOREST_SEED=7 FOREST_RUN=gruppen node tests/forest-large-live.mjs
FOREST_PROFILE=1 FOREST_WATER=1 FOREST_SURF=1 FOREST_SIZE=7 FOREST_SEED=2 FOREST_RUN=spiegel node tests/forest-large-live.mjs
```

Die [Messreihe](bench/ressourcen338.jsonl) vergleicht den Docker-Stand 1f22060 mit der Gruppierung auf der RTX 5070 Ti in Chromium 151 bei 1920 × 1080. Bei normaler Geschwindigkeit erreichten die zwölf neuen Kurzläufe 59,6–60,0 FPS. Die acht Bildpaare für Hain und Übersicht sind bytegleich. Die CPU-Zeiten umfassen die Arbeit im Spiel pro Frame. Nebenläufige Programme können die Werte beeinflussen.

| Karte und Startwert | Hain vorher, Median / p95 in ms | Hain danach | Bereiche für Kamera und Schatten | Rohstoffe in diesen Bereichen |
|---|---:|---:|---:|---:|
| 768 m, 42 | 5,2 / 6,8 | 4,5 / 6,5 | 11 von 390 | 102 |
| 768 m, 7 | 4,0 / 5,8 | 2,8 / 3,9 | 13 von 391 | 55 |
| 1024 m, 42 | 8,3 / 11,1 | 4,4 / 6,3 | 8 von 675 | 60 |
| 1024 m, 7 | 6,0 / 9,1 | 3,0 / 4,0 | 13 von 681 | 105 |

Für die zweite Messung mit Startwert 2 wurde der CPU-Drosselungsfaktor in Chromium mit `FOREST_CPU_RATE=2` auf zwei gesetzt. Im Hain stieg die Bildrate von 50,5 auf 59,8 FPS. Bei der 200-m-Fahrt über die Küste sank die CPU-Zeit im Median von 7,7 auf 2,1 ms bei jeweils 60 FPS. Auch die vier Bildpaare für Hain, Küste, Brandung und Kartenrand waren bytegleich. Die Drosselung simuliert einen langsameren Browser-Thread. Sie bildet weder konkurrierende Anwendungen noch eine komplette Multiplayer-Partie ab.

## Welt mit 3.072 Metern Seitenlänge

Im [Atlas](http://127.0.0.1:8080/atlas.html?atlas=1&kind=3&size=9&seats=2&seed=42) oder im Raum unter Zufallskarte **Welt** wählen. Kontinental bleibt voreingestellt. Der Atlas zeigt unter der Karte das nächste Paar mit dem Abstand der tatsächlich erzeugten Stadtzentren in Metern. Flüsse, Berge und Umwege können die Marschstrecke verlängern. Bei nur einem Platz entfällt die Anzeige.

Der [Startplatztest](../tests/world-map.test.js) vergleicht Welt mit Kontinental für alle sieben Landschaften, zwei bis acht Plätze und die Startwerte 0, 42 und 4294967295. Bei allen 147 Paaren steigt der kürzeste Abstand um mehr als 45 %. Die Startgebäude bleiben 13 m auseinander. Jeder Platz erhält vier Bürger, zwei Soldaten, zwölf Bäume, Beeren und je ein Vorkommen pro Mineral. In beiden Profilen passen auf der Ebene mit Startwert 42 an alle acht Plätze je ein Flugplatz mit 100 m Startbahn und mindestens 16 weitere Wohnhäuser mit freier Straßentrasse.

Die Wegsuche bearbeitet pro Abschnitt bis zu 8.192 Knoten. Der Kern leitet die Obergrenze für den gespeicherten Fortschritt aus der Anzahl der Knoten ab. Bei einem vollständig eingeschlossenen Ziel endet die Testsuche auf Kontinental nach 97 und auf Welt nach 218 Abschnitten. Das frühere Limit von 31 konnte bei großen Karten zu wiederholter Arbeit führen.

### Messung für #481

`node tools/bench-world-start.mjs 8` und `node tools/bench-world-start.mjs 9` in separaten Prozessen, Ryzen 7 7800X3D, Node 26.8.1, Release-WASM, Ebene, acht Plätze, Startwert 42. Je zehn Takte Aufwärmen und 100 Takte mit Sichtberechnung ohne Netzwerk, aktive KI oder Gefecht. Die separate Wegsuche zwischen Platz 1 und 5 enthält ein Hindernis mit 6 m Radius auf halber Strecke. Der Speicherwert ist der höchste gemessene Prozessspeicher, kein Budget für volle Partien.

| Breite | Objekte | Start inkl. Sicht | Wegsuche | Takt Median / p95 | WASM | Prozessspitze |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2.048 m | 11.882 | 35,9 ms | 2,9 ms | 5,7 / 7,4 ms | 9 MiB | 158 MiB |
| 3.072 m | 26.458 | 75,5 ms | 3,4 ms | 13,5 / 18,3 ms | 18,2 MiB | 267 MiB |

`MAP_SIZE=9 node tests/generated-match.mjs` prüft die Partie auf dem Docker-Server mit zwei Browsern einschließlich Sicht, Forschung und Wiederbeitritt. `FOREST_SIZE=9 GPU=1 node tests/forest-large-live.mjs` misst den Beobachter auf Mittelmeer, Startwert 42. Chromium 161, Vulkan, RTX 5070 Ti, 1920 × 1080. Bei 19.204 geladenen Bäumen waren es 60,3 FPS im Hain und 48 FPS in der Gesamtansicht. Die [aktuelle Messung](#ruhende-gesamtansicht-auf-welt) dokumentiert die Änderungen aus #482.

### Gesamtansicht auf Welt (#482)

Der Client trennt beim Empfang des Spielstands Bäume und Erzvorkommen von beweglichen Objekten und Gebäuden. Bei unveränderter Kameramatrix verwendet er die Zeichengruppen fester Rohstoffe erneut. Ein neuer Spielstand, eine Änderung der Baumtransparenz oder eine Kamerabewegung löst eine neue Prüfung aus. Nach dem Zeichnen sind die Einzelobjekte für die Auswahl wieder verfügbar. Geometrie, Schatten und Detailstufen bleiben erhalten.

Zum Nachmessen mit laufendem Docker-Server und gesetzter Umgebungsvariable `EARTH_URL` im Projektordner ausführen.

```sh
for seed in 42 7 2; do
  GPU=1 FOREST_SIZE=9 FOREST_MEMORY=1 FOREST_CHECK=1 FOREST_PAN=1 \
    FOREST_SEED=$seed FOREST_RUN=world-$seed node tests/forest-large-live.mjs
done
```

Der Test vergleicht die eingereichten Baumteile und Vorkommen mit der Einzelprüfung im Sichtfeld. Nach jeder Messung erfasst er über Chromium den JavaScript-Heap und die separat verwalteten Puffer nach der Speicherbereinigung. Beide Werte schließen den Grafikspeicher aus.

Mittelmeer, 1920 × 1080, Chromium 161 Vulkan, RTX 5070 Ti, Ryzen 7 7800X3D. Vergleich mit `fbb3c0d` für die ruhende Gesamtansicht. Jeweils vorher → nachher. Während der zweiten Serie liefen weitere CPU-intensive Prozesse. Die Werte zeigen die Streuung unter Last und erlauben keine isolierte Aussage zum Geschwindigkeitsgewinn.

| Startwert | FPS | Bildzeit p95 in ms | Heap in MiB | Puffer in MiB |
| --- | ---: | ---: | ---: | ---: |
| 42 | 55,8 → 51,9 | 23,1 → 31,5 | 167,67 → 166,55 | 73,62 → 73,62 |
| 7 | 51,6 → 58,8 | 24,2 → 25,9 | 165,92 → 164,43 | 73,12 → 73,13 |
| 2 | 56,4 → 57,6 | 24,3 → 27,5 | 167,77 → 166,61 | 73,66 → 73,67 |

Alle sechs JPEG-Bildpaare von Hain und Übersicht waren bytegleich. Auswahl, Abbau und Wiedererscheinen eines Goldvorkommens bestanden bei allen drei Startwerten. Im Hain erreichten beide Versionen jeweils 60,3 FPS. Beim Schwenk über 1.290 m lagen die Messwerte bei 59,1–60,2 und unter höherer Last bei 27,3–49,0 FPS. Die bewegte Kamera benötigt weiterhin eine neue Sichtprüfung pro Bild.

Im anschließenden direkten Vergleich beider Docker-Images für Startwert 42 ohne parallele Projekttests stieg die Bildrate in der Gesamtansicht von 41,0 auf 58,3 FPS. Die Bildzeit p95 sank von 31,6 auf 22,4 ms. Beide Versionen zeichneten 15.751 Bäume, 5.860 Vorkommen und 7.053.056 Baumdreiecke. Die Hintergrundlast schwankte weiterhin. Stabile 60 FPS sind noch offen.

### Kameraschwenk auf Welt (#482)

Beim Schwenken prüft der Client für jede 32-Meter-Zelle, ob ihre gesamte Begrenzung im Sichtfeld liegt. Dazu genügt je Ebene des Sichtvolumens die am weitesten außen liegende Ecke. Im Inneren entfällt die Einzelprüfung der Stämme, Kronen und Erzvorkommen. An den Rändern und für Zellen im Schattenbereich der Sonne bleibt sie erhalten. Beim Wechsel der sichtbaren Objekte tauscht der Client die Listen für das aktuelle und das vorherige Bild aus. Die Reihenfolge für die Übertragung an die GPU bleibt erhalten.

Messung wie oben mit demselben Rechner und Browser. Die Kamera schwenkt in drei Sekunden über 1.290 m und wieder zurück. Vergleich mit `073407c` bei wechselnder Hintergrundlast. Startwert 2 wurde in dieser Reihe nur im neuen Build gemessen.

| Startwert | FPS beim Schwenk | Bildzeit p95 in ms | Heap in MiB | Puffer in MiB |
| --- | ---: | ---: | ---: | ---: |
| 42 | 47,2 → 55,9 | 36,6 → 26,8 | 166,23 → 166,67 | 73,62 → 73,62 |
| 7 | 42,2 → 58,0 | 34,3 → 23,6 | 164,64 → 164,74 | 73,13 → 73,13 |
| 2 | 57,2 | 22,6 | 166,03 | 73,67 |

Die Nahansicht erreichte jeweils 60,3 FPS. In der Gesamtansicht waren es 55,8, 60,3 und 60,2 FPS. Für Startwert 42 lag der vorherige Lauf dort bei 60,3 FPS. Alle sechs Standbilder stimmen bytegenau mit den Vergleichsbildern überein. Der Test prüft die tatsächlich gezeichneten Teile vor dem Schwenk. Ein eigener [Randtest](../tests/resource-cells.test.js) verschiebt die Kamera von einer vollständig sichtbaren Zelle über beide Ränder und wieder zurück. Stabile 60 FPS bei wechselnder Last bleiben offen.

### Ruhende Gesamtansicht auf Welt

Beim ersten Bild mit identischer Kamera prüft der Client die Zellen der gruppierten Rohstoffe. Enthält eine Zelle nach dem Gruppieren keine sichtbaren Einzelteile mehr, überspringt der Renderer ab dem nächsten Bild den gesamten Zweig im Szenengraphen. Die gruppierten Modelle bleiben im Bild. Sichtbare Auswahlringe und einzelne Schattenwerfer verhindern das Überspringen. Nach dem Rendern sind die Einzelobjekte für die Mausauswahl wieder verfügbar. Änderungen am Spielstand, am Bildausschnitt oder an der Transparenz der Bäume verwerfen die Liste.

Im Vergleich zu `2325c6b` mit zusätzlichem `FOREST_PROFILE=1` sank bei Startwert 42 die CPU-Zeit pro Bild von 10,8 auf 6,6 ms im Median und von 16,5 auf 8,8 ms am 95. Perzentil. Für die GPU waren es 6,69 und 6,82 ms im Median. Beide Durchläufe zeichneten 15.751 Bäume, 5.860 Vorkommen und 7.053.056 Baumdreiecke. Von 5.046 sichtbaren Zellen mussten nach der Gruppierung nur noch 52 einzeln durchlaufen werden. Der Test zählt die tatsächlich eingereichten Instanzen und prüft bei `FOREST_CHECK=1` zusätzlich, ob der Auswahlring in der Übersicht gerendert wird.

Die folgende Messung nutzt den obigen Aufruf ohne Profiler. Sie zeigt die ruhende Beobachteransicht bei angehaltener Simulation. Jedes Messfenster dauert drei Sekunden. Laufende Partien mit regelmäßigen Zustandsänderungen müssen die Liste häufiger erneuern.

| Startwert | FPS vorher → nachher | Bildzeit p95 in ms | Einzeln durchlaufene Objekte | Heap in MiB | Puffer in MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| 42 | 55,8 → 60,3 | 29,2 → 17,9 | 21.808 → 362 | 166,65 → 166,17 | 73,62 → 73,62 |
| 7 | 60,3 → 60,3 | 20,5 → 18,9 | 22.174 → 182 | 164,56 → 164,19 | 73,13 → 73,13 |
| 2 | 60,2 → 60,3 | 22,2 → 17,6 | 22.223 → 338 | 166,72 → 166,23 | 73,67 → 73,67 |

Alle sechs JPEG-Paare aus Nahansicht und Gesamtansicht stimmen bytegenau überein. Im Hain erreichten alle drei Messungen 60,3 FPS. Beim Schwenk waren es 58,0, 56,6 und 59,7 FPS. [#483](https://github.com/flathack/Dawn-to-Orbit/issues/483) verfolgt die verbleibenden Kosten bei bewegter Kamera und in laufenden Partien.
