# Lasttest mit 2.048 Soldaten

Am 29.12.2026 auf einem Ryzen 7 7800X3D unter Linux mit Docker und cgroup v2 gemessen. Der [Test](../tests/army-load.mjs) stellt eine Partie auf der Ebene mit Seed 42, Epoche 10, zwei Teams und 1.024 gegnerischen Paaren her. Die Testaufstellung überschreitet bewusst die normale Bevölkerungsgrenze. In der ersten Variante sind alle acht Plätze über WebSockets verbunden. In der zweiten steuert die KI den achten Platz. Sie gab in beiden Profilen sieben akzeptierte Befehle ab. Jeder Durchlauf prüft den letzten Spielstand gegen das Replay.

## Server und Netz

Je 100 Schritte zu 100 ms. Die Größen in dezimalen MB enthalten nur ausgehende Zustandsdaten ohne Transportheader. Der Vergleich prüft alle 3.000 Nachrichten nach dem Entpacken über einen Hash je Platz in Empfangsreihenfolge. Alle vier Vergleiche stimmten überein.

| Profil | WebSockets | JSON | gzip | Simulation p95 | Gesamt p95 | Gesamt max | Empfangsabstand p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| EE | 8 | 143,40 MB | 18,26 MB | 5,78 ms | 19,76 ms | 23,21 ms | 110,97 ms |
| EE | 7 + KI | 126,32 MB | 16,25 MB | 8,14 ms | 20,53 ms | 32,61 ms | 109,86 ms |
| AoC | 8 | 143,40 MB | 18,27 MB | 6,45 ms | 20,23 ms | 24,12 ms | 112,00 ms |
| AoC | 7 + KI | 126,33 MB | 16,25 MB | 9,26 ms | 23,74 ms | 33,60 ms | 110,97 ms |

`EARTH_TICK_METRICS=1` protokolliert im Kindprozess Zeit für KI, Simulation, Sicht, Replay und fällige Sicherungen. Gesamt enthält zusätzlich die Erzeugung und Übergabe der gefilterten Zustände an Axum. Kompression und Netzwerkübertragung folgen in Rust. Der Empfangsabstand misst das Intervall am lokalen Client einschließlich Entpacken und Parsen. Zeitwerte sind einzelne Durchläufe und schwanken mit der Systemlast.

| Speicher im Container, MiB | Start | 25 | 50 | 75 | 100 |
| --- | ---: | ---: | ---: | ---: | ---: |
| EE, acht Clients | 90,8 | 151,3 | 150,2 | 145,0 | 145,3 |
| EE, sieben Clients und KI | 87,7 | 146,6 | 148,9 | 149,4 | 155,0 |
| AoC, acht Clients | 93,9 | 131,3 | 140,3 | 136,8 | 141,6 |
| AoC, sieben Clients und KI | 87,6 | 139,3 | 138,0 | 139,6 | 144,5 |

## Browser und Grafik

Für die Grafikmessung spielt Chromium 151 auf einer RTX 5070 Ti bei 1280 × 800 mit sieben weiteren WebSocket-Clients. Die Kamera blickt nach dem Minikartensprung auf die Formationen. Gemessen wurden die Zeitstempel von `requestAnimationFrame` bis Schritt 100. Der Test erzeugt bei Schritt 25 einen Screenshot. Die Figurenzahl sinkt während des Kampfes.

| Profil | Vorher | Nur Sichtbegrenzung, LOD und Minikarten-Cache | Mit Instancing, zwei Durchläufe | Bildzeit p95 mit Instancing |
| --- | ---: | ---: | ---: | ---: |
| EE | 19 FPS | 21,6 FPS | 53,5 / 56,9 FPS | 33,3 / 33,3 ms |
| AoC | 16 FPS | 23,3 FPS | 57,3 / 48,5 FPS | 16,8 / 33,4 ms |

Ab 501 sichtbaren Personen gruppiert der Client gleiche Geometrien und Detailstufen ab vier Exemplaren. Eine Texturzeile pro Figur enthält die individuellen Gelenkmatrizen für Farbe und Schatten. Die Einzelmodelle bleiben für die Auswahl verfügbar. Bei höchstens 400 Personen endet der Gruppenmodus. Die Ergebnisse reichen für eine Freigabe mit 60 FPS noch nicht aus. #147 verfolgt Kamerawechsel und Mittelklasse-Hardware. See- und Luftkampf, andere Epochen, weitere Browser und Dauerlast bleiben in #88 offen.

## Reproduktion

Nach der [Rust-Einrichtung](rust.md) und Installation von Chromium im Projektordner ausführen. Die CI prüft die vier komprimierten Varianten. Der zusätzliche Vergleich wiederholt jeden Lauf mit reinen Textnachrichten.

```sh
npm run build:kernel
docker compose up -d --build --wait
export EARTH_IMAGE=$(docker compose images -q earth)
COMPARE=1 node tests/army-load.mjs
ARMY_BROWSER=1 node tests/army-load.mjs
```

Der Grafiklauf setzt Vulkan voraus. Bei einer externen Chromium-Installation `CHROMIUM_PATH` setzen. Die Bilder liegen unter `build/army-EE.jpg` und `build/army-AoC.jpg`. Die Tests verwenden eigene temporäre Verzeichnisse und isolierte Container.
