# Laufende Weltpartien in Full HD

[Issue #483](https://github.com/flathack/Dawn-to-Orbit/issues/483) ergänzt den [Test mit angehaltener Simulation](grosskarten.md#ruhende-gesamtansicht-auf-welt). Zwei getrennte Browserkontexte verbinden sich mit demselben Rust-Server in Docker. Der Gastgeber beobachtet die gesamte Mittelmeerkarte mit 3.072 m Seitenlänge. Der zweite Browser erforscht die Handaxt mit normalem Kriegsnebel und verbindet sich nach der Messung erneut. Ein Computer spielt mit. Die Messwerte stammen vom Beobachter.

## Nachmessen

Nach dem Start des Docker-Servers die Adresse in `EARTH_URL` setzen. Der Test verwendet Playwright aus den Projektabhängigkeiten. Die Instrumentierung läuft nur im Testbrowser. Für die Standbilder zusätzlich den WASM-Kern über `npm run build:kernel` erstellen.

```sh
for seed in 42 7 2; do
  MAP_SEED=$seed GPU=1 WORLD_RUN=vergleich node tests/world-live.mjs
  FOREST_SIZE=9 FOREST_SEED=$seed FOREST_RUN=vergleich-$seed \
    FOREST_MEMORY=1 FOREST_CHECK=1 FOREST_PAN=1 GPU=1 node tests/forest-large-live.mjs
done
```

Die Live-Messung umfasst nach je 20 Aufwärmbildern fünf Sekunden mit ruhender Kamera und fünf Sekunden mit Schwenks über 1.290 m. Die Zeit zwischen zwei gerenderten Bildern schließt die Zustandsübernahme ein. Die Phasenzeiten messen CPU-Zeit an der Browseroberfläche einschließlich Wartezeiten. Die Zeichenphase beginnt nach der Gruppierung und endet mit der Rückkehr aus dem Renderaufruf. Die GPU kann danach noch beschäftigt sein. Die Takte der Browser werden nacheinander abgefragt. Ein einzelner Takt Unterschied kann durch den Abfragezeitpunkt entstehen.

## Änderungen

- Bei gleicher Reihenfolge und Identität der Rohstoffmodelle kann der Client die Zeichengruppen zwischen Servermeldungen behalten. Abbau, Sichtwechsel mit neuen oder entfernten Objekten, Auswahl und Änderungen der Baumtransparenz verwerfen die Gruppen.
- Ab 1.024 Rohstoffen in Kartenzellen und über 128 m Kamerahöhe hält der Client die Weltmatrizen je Modell und Material in zusammenhängenden Puffern. Die Kamera liegt dann außerhalb des Nahbereichs der Bäume. Beim Schwenken kopiert der Client nur sichtbare Positionen. Eine teilweise sichtbare Zelle behält die Prüfung jedes Einzelteils. Ein sichtbarer Auswahlring verhindert das Ausblenden der gesamten Zelle.
- Für den Wechsel zurück zu den Nahmodellen gibt der Client die Instanzen der Übersicht frei. Der [Regressionstest](../tests/resource-cells.test.js) prüft Positionslisten über mehrere Schwenks, Abbau, Auswahl und Zoom.

## Messung

Ryzen 7 7800X3D, RTX 5070 Ti, Chromium 161 Vulkan, 1.920 × 1.080. Vorher ist der Stand `73c24d4`. Die Hintergrundlast schwankte. Jeder Wert beschreibt einen einzelnen Durchlauf. Die Speicherwerte nach der Speicherbereinigung umfassen JavaScript-Heap und externe Puffer in MiB. GPU-Speicher ist darin nicht enthalten.

Jeweils vorher → nachher. Die Bildzeit ist in Millisekunden angegeben.

| Startwert und Kamera | FPS | Bildzeit p50 | Bildzeit p95 | Heap | Puffer | Spieltakte im Fenster |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 42 Übersicht | 41,3 → 60,1 | 15,7 → 17,3 | 59,7 → 27,5 | 167,36 → 167,28 | 77,4 → 79,09 | 46 → 52 |
| 42 Schwenk | 21,7 → 58 | 41,8 → 16,9 | 73,9 → 30,6 | 167,3 → 167,85 | 81,45 → 79,72 | 19 → 51 |
| 7 Übersicht | 42,8 → 60,1 | 15,1 → 17,4 | 57 → 27,5 | 166,64 → 165,8 | 76,88 → 78,51 | 51 → 52 |
| 7 Schwenk | 23,6 → 59,8 | 40,1 → 17 | 65,6 → 29,4 | 166,38 → 166,45 | 77 → 78,52 | 21 → 50 |
| 2 Übersicht | 42,8 → 59,9 | 15 → 17,4 | 57,9 → 29,4 | 167,56 → 168,07 | 80,87 → 79,11 | 49 → 53 |
| 2 Schwenk | 23,2 → 58,4 | 41,7 → 17,1 | 70,4 → 29,3 | 167,94 → 167,66 | 77,48 → 79,11 | 20 → 50 |

Phasen im selben Lauf in Millisekunden, jeweils Median / 95. Perzentil. Die Zustandsübernahme misst den Szenenabgleich pro eingegangener Meldung. Die übrigen Spalten gelten pro Bild.

| Kamera | Stand | Zustandsübernahme | Verdeckung | Zellensicht | Gruppierung | Zeichnen |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 42 Übersicht | vorher | 13,9 / 15,4 | 3,4 / 4,4 | 0,5 / 0,8 | 0,1 / 10,2 | 1,7 / 13,9 |
| 42 Übersicht | nachher | 7 / 7,6 | 2,4 / 3,2 | 0,3 / 0,4 | 0 / 0,1 | 1 / 1,4 |
| 42 Schwenk | vorher | 13,3 / 22 | 3,5 / 4,5 | 0,6 / 0,8 | 19 / 24,6 | 12,8 / 15,7 |
| 42 Schwenk | nachher | 6,9 / 7,9 | 2,7 / 3,5 | 0,3 / 0,5 | 1,4 / 1,8 | 1,2 / 1,7 |
| 7 Übersicht | vorher | 12,5 / 14,8 | 2,9 / 3,6 | 0,5 / 0,8 | 0,1 / 9,6 | 1,6 / 13,3 |
| 7 Übersicht | nachher | 7,3 / 8 | 2,2 / 3,1 | 0,3 / 0,5 | 0 / 0,1 | 1 / 1,3 |
| 7 Schwenk | vorher | 11,5 / 13,4 | 3,1 / 4 | 0,6 / 0,8 | 18,5 / 23,5 | 11,4 / 15,3 |
| 7 Schwenk | nachher | 7,2 / 7,9 | 2,6 / 3,7 | 0,3 / 0,5 | 1,3 / 1,7 | 1,2 / 1,6 |
| 2 Übersicht | vorher | 13,1 / 15,4 | 3,1 / 4,6 | 0,5 / 0,7 | 0,1 / 10 | 1,5 / 12,5 |
| 2 Übersicht | nachher | 7,3 / 8 | 2,4 / 3,3 | 0,3 / 0,6 | 0 / 0,1 | 1 / 1,3 |
| 2 Schwenk | vorher | 13 / 15,2 | 3,1 / 4,4 | 0,5 / 0,7 | 18,7 / 24,9 | 11,1 / 14,7 |
| 2 Schwenk | nachher | 7,5 / 9,1 | 2,4 / 3,4 | 0,3 / 0,5 | 1,3 / 1,6 | 1,1 / 1,5 |

## Bildvergleich und Grenzen

Die Bilder stammen aus demselben angehaltenen Spielzustand pro Startwert, damit die KI den Vergleich nicht verfälscht. Die drei Nahansichten waren bytegleich. Die Übersichten unterscheiden sich geringfügig. Die letzte Spalte zeigt die mittlere absolute Farbabweichung der JPEGs relativ zum vollen Wertebereich. Der Browser prüft zusätzlich jede sichtbare Ressource gegen die einzeln ermittelte Sichtmenge, den Auswahlring, Abbau und Wiedererscheinen.

| Startwert | Vergleich in Full HD | Bäume im Bild | Vorkommen | Abweichung |
| --- | --- | ---: | ---: | ---: |
| 42 | [Vorher](bilder/welt-42-vorher.jpg) · [Nachher](bilder/welt-42-nachher.jpg) | 15.751 | 5.860 | 0,0804 % |
| 7 | [Vorher](bilder/welt-7-vorher.jpg) · [Nachher](bilder/welt-7-nachher.jpg) | 16.131 | 5.914 | 0,0078 % |
| 2 | [Vorher](bilder/welt-2-vorher.jpg) · [Nachher](bilder/welt-2-nachher.jpg) | 16.146 | 5.867 | 0,1049 % |

Bei angehaltener Simulation erreichten alle drei Schwenks 60,3 FPS. Im laufenden Spiel blieben die Browser am Ende der Schwenks höchstens einen Takt auseinander. 58,0 bis 59,8 FPS und Bildzeiten am 95. Perzentil bis 30,6 ms lassen noch Spielraum bei der Übernahme neuer Zustände. Die Messung belegt keine dauerhaften 60 FPS bei laufender Simulation.

## Folgeoptimierung: Zustandsübernahme, Minikarte und Verdeckungsraster

- `web/occlusion.js` indiziert stationäre Bäume in einem 64-m-XZ-Raster und verwaltet aktuell ausgeblendete Blocker in einer kleinen aktiven Menge. Im Automatikmodus prüft `occlusion.update()` nur Zellen entlang der sichtbaren Kamerastrahlen unterhalb der maximalen Baumhöhe; bei `solid` oder fehlenden sichtbaren Einheiten werden nur noch aktive Ausblendungen zurückgesetzt. `tests/occlusion-grid.test.js` prüft Ausblendung, Wiederherstellung, Moduswechsel und Entfernen auf 2.000 Bäumen.
- `web/view.js` führt Sicht-, Kreis- und Ressourcenabgleich in einem Durchlauf zusammen, prüft unveränderte Ressourcen per Index-Fastpath auf `resources[]` statt wiederholter `Map.get()`- und `kernel.vision_index`-Aufrufe bei vollständiger Sicht, übergibt `morale.sync`, `ranges` und `schedulePreload` nur noch die nicht-statischen `animated`-Objekte und puffert die statischen Rohstoffe der Minikarte auf einer eigenen 172 × 172-Zwischenebene (`resourceLayer`), die nur bei tatsächlichen Rohstoff- oder Auswahländerungen neu gezeichnet wird.

**Nachmessung (Ryzen 9 9900X3D, RTX 4090, Chromium 161.0.8219.4 Vulkan, 1.920 × 1.080, nativer `earth-web`-Server, Docker lokal nicht verfügbar; jeweils vorher → nachher):**

| Startwert und Kamera | FPS | Bildzeit p50 / p95 ms | Verdeckung p50 / p95 ms | Zustandsübernahme p50 / p95 ms | Heap / Puffer MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| 42 Übersicht (laufend) | 53,8 → 58,9 | 16,7 / 34,9 → 16,7 / 22,2 | 3,1 / 7,7 → 0,1 / 0,5 | 6,8 / 15,3 → 3,7 / 9,8 | 165,95 / 84,20 |
| 42 Schwenk (laufend) | 38,3 → 48,8 | 23,4 / 54,9 → 19,1 / 33,9 | 4,5 / 8,3 → 0,4 / 0,6 | 10,6 / 14,8 → 5,2 / 6,3 | 166,52 / 87,31 |
| 7 Übersicht (laufend) | 59,6 → 60,0 | 16,7 / 26,9 → 16,6 / 23,1 | 1,8 / 3,9 → 0,1 / 0,2 | 5,6 / 9,9 → 2,6 / 3,5 | 164,28 / 83,50 |
| 7 Schwenk (laufend) | 58,9 → 60,1 | 16,5 / 29,9 → 16,6 / 24,5 | 2,0 / 3,3 → 0,1 / 0,3 | 5,8 / 8,7 → 2,7 / 3,2 | 164,28 / 83,50 |
| 2 Übersicht (laufend) | 60,0 → 59,8 | 16,7 / 26,1 → 16,6 / 23,6 | 2,8 / 4,1 → 0,1 / 0,2 | 6,3 / 6,9 → 2,6 / 2,9 | 166,19 / 84,23 |
| 2 Schwenk (laufend) | 57,5 → 58,5 | 16,2 / 30,4 → 16,6 / 26,2 | 2,8 / 3,5 → 0,1 / 0,2 | 6,7 / 8,2 → 2,7 / 3,1 | 166,31 / 84,23 |

Bei angehaltener Simulation (`tests/forest-large-live.mjs`) erreichten alle drei Startwerte 60,1–60,3 FPS in Nahansicht, Übersicht und Schwenk (Seed 42: 0 langsame Bilder statt 3/1/3). Alle sechs Full-HD-Vergleichsbilder (`large-grove.jpg` und `large-overview.jpg` für 42, 7 und 2) blieben bytegleich. Der verbleibende p95-Anteil im laufenden Spiel stammt im Wesentlichen aus dem JSON-Empfang der vollständigen Entitätsliste (~24.800 Einträge) pro Takt.

### Gemeinsamer Stand mit den Stadtzentren aus #534

Docker mit Rust-Server, zwei Chromium-Clients, Vulkan, RTX 5070 Ti, Full HD, Startwert 42 und 24.796 Rohstoffobjekten. Ein Durchlauf mit `GPU=1 MAP_SEED=42 node tests/world-live.mjs` bei gesetzter `EARTH_URL`. Der Gast lief in beiden Abschnitten weiter und konnte danach die Verbindung wieder aufnehmen.

| Ansicht | FPS | Bildzeit p50 / p95 | Zustand p50 / p95 | Sicht p50 / p95 | Zellen p50 / p95 | Gruppierung p50 / p95 | Zeichnen p50 / p95 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Übersicht | 60,0 | 16,8 / 24,3 | 2,7 / 3,3 | 0,1 / 0,1 | 0,2 / 0,3 | 0,0 / 0,1 | 0,9 / 1,3 |
| Schwenk über 1.290 m | 58,0 | 17,1 / 27,8 | 2,8 / 4,1 | 0,1 / 0,3 | 0,2 / 0,5 | 1,2 / 2,1 | 1,4 / 2,8 |

Alle Zeiten in ms. Die Schwenkmessung verfehlt das Ziel von 60 FPS. Diese Messung prüft die gemeinsame Version und erlaubt ohne identischen Vergleichslauf keine Aussage über den isolierten Gewinn auf dieser GPU.

## Folgeoptimierung: Deltaübertragung statischer Rohstoffe (`stateDelta: 1`)

- `src/state-delta.js` und `src/server.js` ergänzen ein abwärtskompatibles Opt-in (`stateDelta: 1` im `join`-Paket). Nach dem vollständigen Ausgangsstand je Verbindung überträgt der Server auf folgenden Takten nur noch dynamische Objekte sowie `{ added, updated, removed }` für unveränderte statische Rohstoffe (`tree`, `stone`, `gold`, `iron`). Spielstände, Replays, `playback`-Ströme, Nebelfilterung und Alt-Clients bleiben unverändert; beim Spielstart aus der Lobby, nach Wiederbeitritt und nach `playback`-Ende wird automatisch wieder ein vollständiger Ausgangsstand gesendet.
- `web/state-stream.js` (`createStateReconstructor`) pflegt den Rohstoffbestand in O(Änderungen) über eine Index-Tabelle, bewahrt unveränderte Objektreferenzen und reicht `staticPatch` sowie `staticCount` an die Szene weiter. `web/view.js::sync()` wendet reine Lebenspunkt-Änderungen (`updated`) bei vollständiger Sicht ohne Auswahlwechsel direkt in O(Änderungen) an, statt 24.800 Rohstoffe je Takt neu abzugleichen. `web/main.js` bricht die Auswahlsuche nach dem letzten ausgewählten Objekt ab und grenzt `moraleZones` auf den dynamischen Anteil ein.
- `tests/state-delta.test.js` prüft Ausgangsstand, unveränderte Takte, Abbauschaden, Erschöpfung, Nebel-Gedächtniswechsel, Reset und fehlenden Ausgangsstand.

**Gepaarte Messung mit `EARTH_TICK_METRICS=1` (Ryzen 9 9900X3D, RTX 4090, Chromium 161.0.8219.4 Vulkan, 1.920 × 1.080, Startwert 42, 24.796 Rohstoffe, nativer `earth-web`-Server, Docker lokal nicht verfügbar; `da90890` → `stateDelta: 1`):**

| Messgröße | Vorher (`da90890`) | Nachher (`stateDelta: 1`) |
| --- | ---: | ---: |
| Gateway JSON-Prüfung `checkUs` p50 / p95 | 183 / 71.406 µs | 146 / 278 µs |
| Gateway Gzip `encodeUs` p50 / p95 | 3 / 92.389 µs | 5 / 9 µs |
| Server `jsonMs` p50 / p95 | 8,65 / 20,98 ms | 2,94 / 5,74 ms |
| Server `handoffMs` p50 / p95 | 0,68 / 3,70 ms | 0,14 / 0,60 ms |
| Browser `sync` Übersicht p50 / p95 | 2,9 / 3,3 ms | 0,1 / 0,3 ms |
| Browser `sync` Schwenk p50 / p95 | 3,0 / 4,7 ms | 0,2 / 0,3 ms |
| Übersicht `interval` p50 / p95 | 16,7 / 22,6 ms | 16,6 / 20,1 ms |
| Gelieferte Updates je Fenster (Übersicht / Schwenk) | 31 von 48 / 27 von 45 | 50 von 50 / 48 von 48 |
| Taktabstand Host/Gast (`tickGap`) | 3 / 2 | 0 / 1 |

Während des gepaarten Laufs lief erhebliche fremde Hintergrundlast auf demselben Rechner (Systemlast ~34–37), wodurch die Zeichen- und Gruppierungsphasen beim Schwenk schwankten (`FPS` Übersicht `60,0 → 59,4`, Schwenk `57,3 → 48,4` bei `draw` `1,8 → 5,8 ms`). Ein ruhiger Docker-Nachlauf auf unbelasteter Maschine steht für die abschließende 60-FPS-Schwenkabnahme aus. Bei angehaltener Simulation (`tests/forest-large-live.mjs`) erreichten alle drei Startwerte (`42`, `7`, `2`) `60,3–60,5 FPS`, und alle sechs Full-HD-Vergleichsbilder (`large-grove.jpg` und `large-overview.jpg` je Startwert) blieben bytegleich.
