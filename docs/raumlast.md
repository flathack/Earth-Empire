# WebSocket-Last in zwei Großkartenräumen (#327)

Im Projektordner mit installiertem Node.js, den Abhängigkeiten und dem aktuellen Rust-Kern ausführen. Für die Messung muss der native Server vorhanden sein.

```sh
npm ci
npm run build:kernel
cargo build -p earth-server --bin earth-web
node tools/bench-room-sockets.mjs 16
```

Der Parameter gibt die Zahl zusätzlicher Soldaten pro Platz von 1 bis 32 an. Für einen Release-Vergleich kann `EARTH_TEST_WEB` auf eine entsprechend gebaute Binärdatei zeigen. Der Test startet zuerst einen Host mit einem Simulationsprozess für beide Räume. Anschließend erhält jeder Raum einen eigenen Host mit eigenem Simulationsprozess. Jeder Rust-Host wählt mit Port 0 einen freien TCP-Port und bindet wie im regulären Betrieb an alle IPv4-Schnittstellen. Deshalb nur in einer geeigneten Testumgebung ausführen. Alle Clients verbinden sich über 127.0.0.1. Die Hosts verwenden temporäre Speicherordner und werden nach jedem Durchlauf beendet.

## Was gemessen wird

Auf dem 1024 m breiten Binnenmeer mit den Startwerten 42 und 43 treten je acht echte WebSocket-Clients an. Jeder Client schickt seine Gruppe dreimal zur gegenüberliegenden Küste und verschiebt dabei das Formationsziel. Bis zur nächsten Befehlswelle vergehen mindestens zehn Simulationstakte pro Platz. Der erste Soldat jedes Platzes muss vor der ersten Umleitung tatsächlich angelaufen sein. Das Skript meldet pro Hostkonfiguration eine JSON-Zeile mit Stichprobenzahl, Median, 95. Perzentil und Maximum.

- `pingMs` misst den Weg eines WebSocket-Pings bis zum Pong. `orderSeenMs` reicht vom Absenden des Befehls bis zum Empfang des ersten Zustands mit dem neuen Ziel des ersten Soldaten. Es enthält auch die Wartezeit bis zur Zustandsübertragung. `firstMoveMs` misst dessen erste sichtbare Positionsänderung je Platz. `intervalMs` erfasst die Abstände aufeinanderfolgender Zustände pro Verbindung.
- `stateBytes` zählt empfangene Nutzdaten pro Zustand einschließlich ausgehandelter gzip-Komprimierung. `jsonBytes` zählt das entpackte JSON. `totalStateBytes` summiert die Nutzdaten aller Clients ohne Handshake, WebSocket-Header, TCP/IP und Befehle. Bei ungleichen Stichprobenzahlen die Verteilung einzelner Pakete vergleichen.
- `simulationMs` und `broadcastMs` stammen aus der Simulation pro Raum und Takt. `checkUs`, `encodeUs` und `sendUs` stammen aus dem Rust-Gateway pro Zustand. Sie erfassen die Prüfung, Kodierung und Übergabe an den Socket. Die Servermessungen kommen über getrennte Ausgabeströme an. An den Zeitfenstergrenzen kann sich die Stichprobenzahl daher von der Zahl empfangener Pakete unterscheiden.
- Unter Linux liefert `/proc/<pid>/schedstat` für den Hauptthread jedes Simulationsprozesses die CPU-Zeit und die Wartezeit in der Ausführungswarteschlange während des Messfensters. Schlafzeiten, weitere Threads, Clients und Rust-Hosts sind nicht enthalten. Die Wartezeit ist nur auf Systemen mit aktivierter Scheduler-Statistik aussagekräftig.

## Kontrollvergleich der Netzwerkansicht

Ryzen 7 7800X3D, Linux, Node 26.8.1, Rust-Host im Debugprofil und Release-WASM. Je 16 zusätzliche Soldaten pro Platz, 128 je Raum. Für diesen Vergleich blieb der Spielstand auf Marschrevision 2 von `00dc1be`. Nur die Sichtfilterung wurde ausgetauscht. Der Ausgangsstand übertrug interne Landwegpunkte an den Besitzer. Die angepasste Ansicht lässt diese Felder aus und überträgt das Ziel weiterhin. Mit dem aktuellen Stand misst das Skript die jeweils aktuelle Marschrevision.

| Hosts | Sichtfilter | Zustände | JSON Median in B | Nutzdaten p95 in B | Ping p95 in ms | Befehl sichtbar p95 in ms | Versand pro Raum Median in ms |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | vorher | 480 | 118401 | 29342 | 1,24 | 157,12 | 4,34 |
| 1 | angepasst | 480 | 16352 | 17239 | 1,08 | 140,65 | 2,75 |
| 2 | vorher | 490 | 118438 | 29316 | 3,54 | 161,51 | 4,95 |
| 2 | angepasst | 480 | 16321 | 17167 | 0,57 | 142,53 | 1,98 |

Bei einem Host sank die Summe der Nutzdaten von 9.752.198 auf 7.909.178 Byte, rund 18,9 Prozent. Im Ausgangslauf komprimierte der Host bereits 312 von 480 Zuständen. Nach dem Filtern blieb jeder Zustand unter der gzip-Schwelle von 64 KiB. Der Median der Prüfzeit des Rust-Gateways sank von 3367 auf 218 Mikrosekunden.

Mit angepasstem Filter verbrauchte der einzelne Simulationshauptthread 1091 ms CPU-Zeit und wartete 82 ms auf die CPU. Die zwei getrennten Hauptthreads verbrauchten jeweils 454 und 448 ms und warteten 17 und 14 ms. Die Durchläufe waren rund drei Sekunden lang. Startphase der Takte, Hintergrundlast und gemeinsame Verarbeitung aller Clients in einem Testprozess beeinflussen die Werte. Die kurzen Läufe belegen keinen generellen Vorteil getrennter Hosts. Für eine Betriebsentscheidung fehlen längere Reihen mit realem Netz, Release-Hosts, Speicherpunkten und Auswertung der Kosten pro Raum.

## Messung mit Marschrevision 3

Der Stand aus #327 enthält die neue Wegsuche und den Sichtfilter. Im gleichen Aufbau mit 16 Clients, 48 Befehlen und 480 empfangenen Zuständen pro Konfiguration ergaben sich folgende 95. Perzentile. Die erste Bewegung bezieht sich auf den ersten Soldaten jedes Platzes.

| Hosts | Simulation pro Raum in ms | Ping in ms | Befehl sichtbar in ms | Erste Bewegung in ms | Nutzdaten in Byte |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 23,61 | 0,86 | 113,98 | 463,38 | 17249 |
| 2 | 21,39 | 0,83 | 92,65 | 416,96 | 17197 |

Die kurzen lokalen Läufe rechtfertigen bisher keinen Umbau der Raumverwaltung. Den längeren Vergleich deckt #329 ab.
