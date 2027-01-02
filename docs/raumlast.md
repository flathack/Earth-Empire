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

## Dauerlauf mit Release-Gateway, Speicherpunkten und CPU-Konkurrenz (#329)

Für eine belastbare Architekturentscheidung vergleicht [bench-room-endurance.mjs](../tools/bench-room-endurance.mjs) gemeinsame (1 Host für alle Räume) und getrennte Ausführung (1 Host pro Raum) über zehn Befehlswellen mit jeweils mindestens 22 Takten (> 220 Takte je Raum, rund 22–27 Sekunden Laufzeit):

```sh
npm run build:kernel
cargo build --release -p earth-server --bin earth-web
node tools/bench-room-endurance.mjs --waves 10 --wave-ticks 22 --out docs/bench/room-endurance-329.jsonl
```

### Versuchsaufbau
- **Hardware & Stand:** AMD Ryzen 9 9900X3D (12 physische Kerne `0–11`, 24 Threads), Linux, Node.js `v24.22.3`, Release-Gateway `target/release/earth-web` und Release-WASM (`earth_sim.wasm`).
- **Szenarien:** 2 Räume (16 Clients, Startwerte 42–43) und 4 Räume (32 Clients, Startwerte 42–45) auf dem 1024 m breiten Binnenmeer mit 16 zusätzlichen Soldaten pro Platz (128 je Raum), jeweils ohne Hintergrundlast (`distributed`, getrennte physische Kerne per `taskset`) und mit zwei deterministischen CPU-Brennern (`contended`, 100 % Auslastung auf den Kernen `0,1`).
- **Divergierende Ziele:** Jeder Platz erhält in jeder der zehn Wellen ein eigenes, auf begehbarem Land geprüftes Ziel mindestens 140 m vom vorherigen Ziel entfernt (keine gespiegelten Doppelziele innerhalb eines Raums).
- **Aktive Speicherpunkte:** Jeder Raum erreicht mindestens Takt 224 und löst zwei reguläre 100-Takt-Checkpoints (`[100, 200]`) samt atomarem `earth-store`-Speichern und rotierenden Sicherungen (`.auto-1`, `.auto-2`, je ~1,25–1,31 MiB) aus; die ursprüngliche Messreihe prüfte den Hauptspielstand mit `checkSave` und zählte die vorhandenen Sicherungen.
- **Wiederverbindungen:** In Welle 3 und Welle 7 trennen je zwei Plätze pro Raum ihre Verbindung und treten mit ihrem Sitzungstoken über den Verzögerungs-Proxy erneut bei (8 Wiederverbindungen bei 2 Räumen, 16 bei 4 Räumen).
- **Realistische Netzverzögerung:** Ein deterministischer lokaler TCP-Proxy je Host verzögert beide Richtungen mit 18 ms Basis + 0–14 ms Jitter (reale gemessene Ping-RTT Median 49–50 ms, p95 57–61 ms).
- **Ressourcenmessung:** `/proc/<pid>/task/*/schedstat` über alle Threads (sowie Hauptthread beim Node-Worker) und `/proc/<pid>/status` (`VmRSS`/`VmHWM`) für Gateways und Simulationsprozesse. Die vollständigen Rohdaten liegen in [room-endurance-329.jsonl](bench/room-endurance-329.jsonl).

### Messergebnisse

| Szenario | Modus | Kerne / Last | Letzter Befehl (Ack) in ms | Befehl sichtbar p95 in ms | Intervall Median / p95 in ms | Rejoin p95 in ms | Takte > 100 ms (Reg / CP) | CP-Takt Median / Max in ms | Worker-CPU (Hauptthread) in ms | Worker-Wartezeit (Hauptthread) in ms | Gateway-CPU gesamt in ms | Spitzen-RAM gesamt (je Raum) in MiB |
| --- | --- | --- | ---: | ---: | --- | ---: | --- | --- | ---: | ---: | ---: | --- |
| `2r-distributed` | shared (1) | `0,1` / 0 | 20296 | 187,7 | 100,1 / 115,2 | 193,0 | 0 (0 / 0) | 29,9 / 38,3 | 8711 | 533 | 95 | 236,3 (118,2) |
| `2r-distributed` | separated (2) | `0,1` + `2,3` / 0 | 20230 | 137,6 | 100,3 / 111,9 | 170,9 | 0 (0 / 0) | 30,9 / 39,5 | 4293 + 4234 | 58 + 34 | 83 | 368,2 (184,1) |
| `2r-contended` | shared (1) | `0,1` / 2 auf `0,1` | 20989 | 204,9 | 101,2 / 124,7 | 186,3 | 1 (1 / 0) | 61,6 / 78,7 | 8226 | 8578 | 80 | 205,8 (102,9) |
| `2r-contended` | separated (2) | `0,1` + `0,1` / 2 auf `0,1` | 20568 | 199,5 | 100,5 / 126,4 | 223,7 | 2 (1 / 1) | 60,9 / 105,8 | 4307 + 4249 | 4732 + 4804 | 85 | 372,8 (186,4) |
| `4r-distributed` | shared (1) | `0,1` / 0 | 21030 | 217,7 | 100,1 / 113,9 | 523,2 | 0 (0 / 0) | 35,7 / 49,3 | 17088 | 88 | 156 | 307,3 (76,8) |
| `4r-distributed` | separated (4) | `0,1`..`6,7` / 0 | 20502 | 173,6 | 100,2 / 113,4 | 176,7 | 0 (0 / 0) | 42,4 / 58,4 | 4816–5298 je Host | 329–473 je Host | 272 | 761,8 (190,5) |
| `4r-contended` | shared (1) | `0–3` / 2 auf `0,1` | 25138 | 262,4 | **114,0 / 152,4** | **1323,2** | 0 (0 / 0) | 39,7 / 47,4 | 21753 | 2421 | 319 | 312,9 (78,2) |
| `4r-contended` | separated (4) | `0`, `1`, `2`, `3` / 2 auf `0,1` | **20847** | 226,8 | **99,9 / 126,9** | **238,9** | 7 (6 / 1) | 58,6 / 197,6 | 5178–5497 je Host | 6159 / 5827 vs. 895 / 948 | 290 | 743,0 (185,8) |

### Auswertung und Architekturempfehlung

1. **Das Release-Gateway (`earth-web`) ist kein Engpass.** Selbst bei vier Großkartenräumen und 32 Clients (über 7.300 Zustandsframes) benötigt ein einzelner Rust-Prozess nur 156–319 ms CPU-Zeit in 23–27 Sekunden (< 1,2 % eines Kerns), 5–9 µs Prüfzeit, 3–8 µs Sendezeit und 16–21 MiB Spitzen-RAM. Eine Vervielfachung des Gateways je Raum ist nicht nötig.
2. **Aktive 100-Takt-Speicherpunkte sind im ungestörten Betrieb moderat.** Ohne CPU-Konkurrenz lagen alle Checkpoint-Takte (inklusive SHA-256, `earth-store`-Commit und `.auto-1`/`.auto-2`-Rotation) bei 29,9–58,4 ms (0 Takte über 100 ms). Nur unter starker CPU-Konkurrenz überschritten einzelne Checkpoints 100 ms (max. 105,8 ms bei `2r-contended` getrennt und 197,6 ms bei einem direkt auf einen Brenner-Kern gepinnten Einzelkern-Host in `4r-contended`).
3. **Bei zwei Räumen lohnt sich ein Umbau auf getrennte Prozesse nicht.** Auf verteilten Kernen sinkt zwar `orderSeenMs` p95 von 187,7 auf 137,6 ms, beide Modi halten aber den 10-Hz-Takt mit 0 Überschreitungen. Auf demselben umkämpften 2-Kern-Budget (`2r-contended`) bringt die Trennung keinen klaren Vorteil (`orderSeenMs` p95 204,9 → 199,5 ms, `ticksOver100ms` 1 → 2, gesamte Hauptthread-Wartezeit 8,6 s → 9,5 s), erhöht den Spitzen-RAM aber um **+81 %** (205,8 → 372,8 MiB).
4. **Ab vier aktiven Großkartenräumen sättigt der einzelne Node.js-Simulationsprozess.** In `4r-distributed` belegt der gemeinsame Hauptthread bereits 74 % eines Kerns (17,1 s CPU in 23,0 s), sodass `rejoinMs` p95 auf 523,2 ms ansteigt. Kommt partielle Hintergrundlast hinzu (`4r-contended`), fällt die gemeinsame Simulation aus dem 10-Hz-Takt heraus: Das Zustandsintervall steigt im Median auf **114,0 ms** (p95 152,4 ms), der letzte Befehl kommt **4,29 Sekunden später** an (25,14 s vs. 20,85 s), und `rejoinMs` p95 schnellt auf **1.323 ms**. Die getrennten Hosts halten dagegen den 10-Hz-Takt (Median 99,95 ms, Rejoin p95 238,9 ms) und begrenzen die CPU-Konkurrenz auf die betroffenen Kerne (Wartezeit 6,2 / 5,8 s auf Kern `0`/`1` gegenüber 0,9 / 0,9 s auf Kern `2`/`3`), kosten jedoch **2,4× so viel RAM** (743–762 MiB gegenüber 307–313 MiB, ~170–185 MiB je Node-Worker).
5. **Empfehlung:** Kein eigener Gateway-Prozess je Raum und vorerst kein 1:1-Node-Prozess-pro-Raum-Umbau wegen des hohen V8-Speicherbedarfs (~170 MiB/Raum). Bis zur vollständigen Ablösung des Node-Kindprozesses in [#141](https://github.com/flathack/Dawn-to-Orbit/issues/141) deckt ein gemeinsamer Simulationsprozess zwei bis drei Großkartenräume zuverlässig ab; erst ab vier parallelen Großräumen sollte ein begrenzter Worker-Pool (z. B. ein Worker je 2–3 Räume hinter einem gemeinsamen Release-`earth-web`) oder direkt die mehrkernfähige native Rust-Simulation in `earth-server` eingesetzt werden, die Mehrkern-Isolation ohne den V8-Speicheraufschlag erreicht.

*Einschränkung:* Der TCP-Proxy bildet feste Verzögerung und Jitter lokal nach, nicht aber Paketverlust oder WAN-Stau; gemessen wurde auf einer 12-Kern-Desktop-CPU ohne parallele Browser-Clients auf demselben Rechner.

### Prüfung der Sicherungen (#361)

Der Dauerlauf prüft jetzt zusätzlich jede erwartete rotierende Sicherung mit `checkSave`. Er leitet den Speicherplatz über `save_slot` aus dem Rust-Kern ab und vergleicht den Takt sowie die Prüfsumme des Spielzustands mit dem zugehörigen Eintrag der Hauptdatei. Fehlende, unerwartete und beschädigte Dateien brechen den Lauf ab. Das Ergebnis enthält pro Raum in `verifiedSlots` die geprüften Plätze, Takte und Dateigrößen.

`node tools/bench-room-endurance.mjs --scenario 2r-distributed --waves 10 --wave-ticks 22` prüfte auf einem Ryzen 7 7800X3D mit Node 26.8.1 und dem Release-Gateway in beiden Betriebsarten jeweils zwei Räume mit acht Spielern. Alle acht Sicherungen zu Takt 100 und 200 stimmten überein. Die Räume endeten bei Takt 225 bis 227. Dieser Kontrolllauf prüft die Sicherungen unabhängig von den oben aufgeführten Zeitmessungen. Die zusätzlichen Tests in `tests/room-endurance.test.js` prüfen das Überschreiben des ersten Platzes in Takt 400 und Fehlerfälle.
