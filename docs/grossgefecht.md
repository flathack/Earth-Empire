# Lasttest mit 2.048 Soldaten

Am 29.12.2026 auf einem Ryzen 7 7800X3D unter Linux mit Docker und cgroup v2 gemessen. Der [Test](../tests/army-load.mjs) stellt eine Partie auf der Ebene mit Seed 42, Epoche 10, zwei Teams und 1.024 gegnerischen Paaren her. Die Testaufstellung überschreitet bewusst die normale Bevölkerungsgrenze. In der ersten Variante sind alle acht Plätze über WebSockets verbunden. In der zweiten steuert die KI den achten Platz. In der früheren Messung gab sie in beiden Profilen sieben akzeptierte Befehle ab. Jeder Durchlauf prüft den letzten Spielstand gegen das Replay.

## Acht Städte auf der Kontinentalkarte

Am 1. Januar 2027 liefen auf dem Ryzen 7 7800X3D mit RTX 5070 Ti je ein Vergleich pro Profil vor und nach der [gebündelten Sichtprüfung](rust.md#sicht-für-mehrere-plätze). Der [Aufbau](../tests/helpers/continental-army.js) verwendet die 2.048 × 2.048 m große Ebene mit Seed 42. Jede der acht Städte erhält über die reguläre Platzierungsprüfung 16 Wohnhäuser, einen Flugplatz mit Startbahn, einen Stall, eine Belagerungswerkstatt und einen Schießplatz. Die Häuser halten zwischen den beiden inneren Reihen 4 m Abstand. Der Test setzt Baufortschritt und Lebenspunkte direkt auf fertig und platziert die älteren Ausbildungsgebäude mit Epoche VI. Das Gefecht beginnt in Epoche X mit 14.074 Objekten.

[Full-HD-Aufnahme am Stadtrand](bilder/stadtrand-gefecht.jpg) während der ersten 25 Takte. Ein Chromium-161-Client mit Vulkan und sieben WebSocket-Clients verbinden sich mit einem isolierten Docker-Server. Die 1.024 gegnerischen Paare stehen von Anfang an in Schussweite. Der letzte Soldat fällt vor dem Ende der 100 Takte. Die Kamera zeigt einen Ausschnitt der Schlacht. Die 2.048 Soldaten überschreiten das normale Bevölkerungslimit. Die Messung belegt weder die Bildrate auf Mittelklassehardware noch die Stabilität einer langen Partie.

| Profil | Sicht p95 vorher → nachher | Gesamttakt p95 vorher → nachher | Längster Takt danach | FPS bis Takt 25 / gesamtes Messfenster | Bildzeit p95 | Höchste Speicherstichprobe vorher → nachher |
|---|---|---|---|---|---|---|
| EE | 13,12 → 9,18 ms | 55,66 → 47,34 ms | 66,20 ms | 60,3 / 60,1 | 19,4 ms | 264 → 272 MiB |
| AoC | 10,79 → 9,48 ms | 48,85 → 46,52 ms | 69,51 ms | 60,2 / 59,9 | 20,0 ms | 265 → 277 MiB |

Die Bildmessung beginnt nach dem Kamerasprung. Bis Takt 25 erfasste der Browser 111 beziehungsweise 109 Bilder. Die Speicherwerte stammen aus fünf Abfragen des Containerverbrauchs. Alle 100 Takte kamen an jedem Platz in Reihenfolge an. Pro Profil stimmten die Prüfsummen der entpackten Nachrichten aller acht Plätze mit dem Vergleichsimage aus `acf5262` überein. Das Replay ergab jeweils den gespeicherten Endzustand. Die Werte hängen von der lokalen Last ab.

```sh
docker build -t earth:continental .
EARTH_IMAGE=earth:continental ARMY_CONTINENTAL=1 ARMY_BROWSER=1 \
  ARMY_RESOLUTION=1920x1080 node tests/army-load.mjs
```

Der Bericht steht in `build/load-chromium-continental-1080p.json`. Zum Vergleich zweier Images den Bericht vor dem nächsten Lauf kopieren und je Profil `wireHash` vergleichen. Der Hash enthält die acht in Platzreihenfolge zusammengefassten SHA-256-Prüfsummen der jeweils ersten 100 entpackten Zustände. Die Felder `bytes` und `frames` zählen wie beim bisherigen Browsertest die sieben zusätzlichen WebSocket-Clients. Der Browser steht separat unter `graphics`.

Ein zweiter Lauf mit acht WebSocket-Clients (`ARMY_CONTINENTAL=1 COMPARE=1 EARTH_IMAGE=earth:continental node tests/army-load.mjs`) verglich komprimierten Versand mit reinem JSON. Die 800 Zustände pro Profil hatten nach dem Entpacken jeweils dieselbe Prüfsumme. Die übertragene Nutzlast sank von 117,59 auf 29,59 MB je Profil.

## Dauerbeschuss am Stadtrand

Der bisherige Test mit Infanterie misst auch die Zeit nach dem Gefecht. Für #147 gibt es zusätzlich eine zweite Aufstellung mit acht Städten und 1.024 gegnerischen Granatwerferpaaren in Epoche X. Größere Abstände zwischen den Paaren begrenzen den Flächenschaden. Lebenspunkte, Schaden und Nachladezeit stammen unverändert aus dem Spiel. Die Aufstellung überschreitet die Bevölkerungsgrenze. In der Sicht von Platz 0 müssen alle 2.048 Soldaten in jedem der vier Abschnitte von je 25 Takten Lebenspunkte verlieren und am Ende noch leben.

### Messung wiederholen

Mit gebautem Kernel und Docker-Image aus dem Projektverzeichnis ausführen. Für einen Vergleich die Ergebnisdatei nach jedem Lauf unter anderem Namen sichern und alle Dateien gemeinsam an das Auswertungsprogramm übergeben.

```sh
EARTH_IMAGE=$(docker compose images -q earth) ARMY_CONTINENTAL=1 \
  ARMY_SUSTAINED=1 ARMY_BROWSER=1 ARMY_RESOLUTION=1920x1080 node tests/army-load.mjs
node tools/bench/sustained.mjs build/load-chromium-sustained-continental-1080p.json
```

Der [Auswerter](../tools/bench/sustained.mjs) prüft die Messfenster, die Anzahl der Nachrichten, die Browserkonfiguration und die Prüfsumme über alle entpackten Nachrichten aller acht Plätze je Profil. Der Test selbst vergleicht jeden zuletzt gespeicherten Zustand mit seiner Wiederholung. Der Server darf zwischen Takt 100 und dem Anhalten weitere Schritte ausführen.

### Aufwand der Wildbewegung

Die Bewegung der Hirsche prüfte für jeden Schritt selbst am anderen Kartenende die Entfernung und den Radius aller stehenden Objekte. Jetzt verwirft der Server Objekte außerhalb des größten möglichen Baukreises plus Tierradius zunächst über die Koordinaten. Im Nahbereich bleibt die bisherige Kreisprüfung einschließlich ihrer Reihenfolge bestehen. Der [Grenztest](../tests/hunting.test.js) prüft beide Seiten der Kolosseumgrenze im Abstand von einem Millimeter.

Im isolierten Vergleich mit `906fc6c` liefen zwei Kopien derselben Startpartie abwechselnd zuerst. Nach jeweils 25 Takten waren die Spielzustände identisch. Für 100 Aufrufe von `step` sank die Gesamtdauer in EE von 1.506 auf 987 ms und in AoC von 1.542 auf 914 ms. Diese Einzelmessung umfasst keine Sichtaktualisierung, Speicherung oder Netzwerkübertragung.

### Docker mit acht verbundenen Plätzen

[Full-HD-Aufnahme nach Takt 100](bilder/stadtrand-dauerbeschuss.jpg) und [Messwerte je Durchlauf](bench/army-147-sustained.jsonl). Ein Chromium-161-Client mit Vulkan und sieben WebSocket-Clients spielten auf einem Ryzen 7 7800X3D mit RTX 5070 Ti bei 1.920 × 1.080. Die Kamera zeigte einen Ausschnitt der Formation. Der Browser erfasste Bildintervalle nach dem Kamerasprung, der Server alle 100 Takte. Das entspricht zehn Sekunden Spielzeit.

Je Profil und Stand gab es drei Durchläufe. Die Läufe 1, 4 und 5 nutzten das bisherige Image, die Läufe 2, 3 und 6 das Image mit der Änderung aus `35e98d3`. Zwei vorangegangene Starts scheiterten beim Laden von Browsermodulen mit `ERR_NETWORK_CHANGED`. Der Test wartet jetzt vor dem ersten Seitenaufruf zwei Sekunden, damit Chromium die neue Docker-Netzwerkschnittstelle übernehmen kann. Die Fehlerprüfung bleibt aktiv.

Die Tabelle zeigt die Spanne der mittleren Bildraten, je den Median der drei gemessenen Perzentile in Millisekunden und die Überschreitungen über alle Takte. „Simulation“ enthält auch Sichtaktualisierung und Sicherung. Der Gesamttakt umfasst zusätzlich die Aufbereitung und Übergabe der Ansichten.

| Profil | FPS | Bild p50 / p95 / p99 | Simulation p95 | Gesamttakt p95 | Takte über 100 ms | Maximum |
|---|---:|---:|---:|---:|---:|---:|
| EE vorher | 60,00–60,02 | 16,70 / 20,60 / 24,00 | 40,98 | 58,88 | 2 / 300 | 102,76 |
| EE danach | 58,40–60,05 | 16,80 / 21,50 / 26,20 | 36,72 | 70,69 | 2 / 300 | 102,71 |
| AoC vorher | 59,99–60,03 | 16,70 / 20,90 / 23,40 | 32,22 | 52,30 | 2 / 300 | 106,76 |
| AoC danach | 56,44–60,01 | 16,80 / 21,40 / 30,80 | 39,65 | 73,76 | 6 / 300 | 151,83 |

Die Daten aller acht Plätze stimmen vor und nach der Änderung für jedes Profil überein. Alle zwölf Replays bestätigten den jeweiligen Spielstand. Die Ersparnis des isolierten Schritts schlug sich in dieser Serie nicht zuverlässig im Gesamttakt nieder. Die gemessenen p95-Gesamtzeiten waren nach der Änderung höher. Auch die Last anderer Prozesse auf dem Rechner schwankte. Die Ursache bleibt offen. In acht von zwölf Überschreitungen fiel die Verzögerung auf den Speichertakt 100. [#478](https://github.com/flathack/Dawn-to-Orbit/issues/478) verfolgt die getrennte Zeitmessung. Für einen stabilen Betrieb mit 60 FPS, längere Partien und Mittelklassehardware fehlen weitere Nachweise.

## Speicherzeiten unter Dauerbeschuss

Der [Lasttest](../tests/army-load.mjs) verlängert mit `ARMY_AUTOSAVES=1` den Beschuss auf 200 Takte. Er prüft für jedes Viertel eines Speicherintervalls, dass alle 2.048 Soldaten sichtbar bleiben und Treffer erhalten. Bei Takt 100 und 200 kontrolliert er das Speicherformat, den richtigen Sicherungsplatz und den Zustand gegen den Replay-Prüfpunkt. Das Replay der Hauptdatei läuft bis zum gespeicherten Ende. Alle acht Plätze müssen jede der 200 Nachrichten in Reihenfolge erhalten.

```sh
EARTH_IMAGE=$(docker compose images -q earth) ARMY_CONTINENTAL=1 \
  ARMY_AUTOSAVES=1 ARMY_SUSTAINED=1 ARMY_BROWSER=1 \
  ARMY_RESOLUTION=1920x1080 node tests/army-load.mjs
node tools/bench/sustained.mjs build/load-chromium-saves-sustained-continental-1080p.json
```

Der [Auswerter](../tools/bench/sustained.mjs) akzeptiert mehrere gespeicherte Berichte und prüft die entpackten Nachrichten aller Plätze gegen den ersten Lauf. Der Server erfasst bei `EARTH_TICK_METRICS=1` pro Takt nur Zeiten, Taktnummer und Schrittzahl. `checkpointMs` misst den Replay-Prüfpunkt, `encodeMs` die Kodierung einschließlich Prüfsumme und `commitMs` die synchrone Übergabe bis zur Bestätigung. Der darin enthaltene Rust-Anteil `storeMs` misst Prüfung, Schreiben und Synchronisation im Store. Diese Zeiten sind bereits in `simulationMs` enthalten. Die Aufbereitung der Ansichten und ihre Übergabe folgen danach. Die Netzwerkzustellung zum Browser liegt außerhalb des gemessenen Takts.

### Vergleich vom 1. Januar 2027

[Messdaten](bench/autosave-478.jsonl) für Ryzen 7 7800X3D, RTX 5070 Ti, Chromium 161, 1.920 × 1.080 und sieben weitere WebSocket-Plätze. Lauf 1 nutzt `28e0b6e` mit Zeitmessung, Lauf 2 den [geänderten privaten Speicherkanal](spielserver.md). Alle Werte in Millisekunden. Der Rust-Anteil wurde nur in Lauf 2 separat erfasst.

| Profil und Takt | Prüfpunkt vorher → nachher | Kodierung vorher → nachher | Übergabe vorher → nachher | Davon Rust nachher | Gesamttakt vorher → nachher |
|---|---:|---:|---:|---:|---:|
| EE 100 | 14,86 → 7,32 | 36,36 → 14,63 | 24,76 → 8,57 | 7,46 | 169,40 → 69,03 |
| EE 200 | 7,30 → 7,83 | 25,93 → 14,13 | 24,42 → 8,84 | 7,82 | 96,58 → 72,45 |
| AoC 100 | 7,06 → 6,83 | 25,34 → 13,36 | 22,21 → 8,53 | 7,07 | 93,49 → 67,14 |
| AoC 200 | 7,22 → 7,22 | 24,78 → 14,24 | 23,14 → 9,34 | 7,77 | 94,85 → 72,89 |

Die Kodierung samt Übergabe dauerte vorher 47,55 bis 61,12 ms und danach 21,89 bis 23,58 ms. Die Prüfpunktberechnung blieb unverändert. Sonstige Rechnerlast war nicht kontrolliert. Vier Sicherungen pro Stand reichen für einen Funktionsvergleich, aber nicht für eine Zusage zu maximalen Taktzeiten.

In Lauf 2 überschritten drei Takte ohne Sicherung das Zeitbudget. EE 47 dauerte 126,68 ms, AoC 184 und 186 dauerten 128,08 und 111,55 ms. Hier entfielen 62 bis 65 ms auf Simulation einschließlich Sichtaktualisierung und 47 bis 64 ms auf Aufbereitung und Übergabe der Ansichten. Die drei Takte bleiben bei [#147](https://github.com/flathack/Dawn-to-Orbit/issues/147) relevant.

Alle Nachrichten der acht Plätze stimmten je Profil über beide Läufe überein. Die [Neustartprüfung](../tests/room-restart.mjs) bestätigte für beide Profile abgelehnte Freigabe bei Schreibfehler, Wiederanmeldung aller acht Plätze nach Abbruch, identische v2-Dateien und reguläres Herunterfahren. [Weitere Tests](../tests/save-restart.mjs) luden ältere Formate und wiesen beschädigte Dateien ohne Überschreiben ab.

## Messmatrix für die Freigabe

Die [Browserprüfung der freien Partien](freigabe.md) ergänzt diese Lastmessung um Funktionstests beider Profile.

Der [Rust-Bericht](../crates/earth-server/src/load_report.rs) prüft für #88 pro Profil zwei Serverläufe und zählt fehlende Browserläufe gesondert. Er verwirft doppelte Fälle, gemischte Docker-Images, falsche Szenarien, fehlende KI-Befehle, unvollständige Messreihen und Läufe mit gesetztem Bildlimit. Die CI schreibt die vier Serverergebnisse in die Zusammenfassung und legt `load-server.json` und `load-report.md` im Artefakt `river` ab. Chromium läuft separat auf der dedizierten GPU. Für jedes Profil erwartet der Bericht je einen Lauf bei 1280 × 800 und 1920 × 1080. Der Test prüft die tatsächliche Canvas-Größe. Die Perzentile verwenden den aufgerundeten Rang in der sortierten Messreihe. Die letzte Spalte zählt Intervalle über 50 ms und nennt die Gesamtzahl als Bezugsgröße.

### Gemischte Zustandsnachrichten

Am 30.12.2026 scheiterte der bisherige Lasttest in der CI an der Annahme, alle 800 Nachrichten müssten komprimiert sein (#346). Im lokalen Docker-Vergleich kamen pro Platz 100 Zustände in Reihenfolge an. Pro Profil erhielten die acht Clients zusammen 408 gzip-Nachrichten und 392 JSON-Textnachrichten. Das Rust-Gateway komprimiert nach Aushandlung erst ab 64 KiB und nur bei Größenersparnis. Mit dem Ende der Kämpfe schrumpfen die Sichtdaten unter diese Grenze.

Der Test kontrolliert je Verbindung die Takte 1 bis 100 und bei diesen gut komprimierbaren Daten das Format anhand der unkomprimierten Bytezahl. Er prüft die Größenersparnis jedes Binärpakets. Der zusätzliche Lauf mit `COMPARE=1` vergleicht Länge und Prüfsumme der dekodierten Daten mit dem reinen Textbetrieb. Für Chromium prüft der Rust-Bericht die Summe aus `binaryFrames` und `textFrames`. Ältere Berichte ohne Textzähler behalten die bisherige Prüfung.

Chromium 151 unter Linux mit Vulkan auf der RTX 5070 Ti, ohne Bildlimit. Die Browserläufe überlappten sich mit dem Serververgleich. Diese Werte zeigen die Leistung unter paralleler Testlast. Eine isolierte Freigabemessung steht aus.

| Profil | Auflösung | FPS | Bildintervall p95 | gzip / Text |
|---|---|---:|---:|---:|
| EE | 1280 × 800 | 38,7 | 51,2 ms | 51 / 49 |
| AoC | 1280 × 800 | 40,0 | 50,3 ms | 51 / 49 |
| EE | 1920 × 1080 | 26,9 | 65,7 ms | 51 / 49 |
| AoC | 1920 × 1080 | 25,3 | 67,1 ms | 51 / 49 |

### Zustandsversand unter Last

Für #233 am 30.12.2026 auf derselben Hardware wie im [Full-HD-Test](#full-hd-am-30122026). Je acht isolierte Docker-Partien mit und ohne Wiederverwendung öffentlicher Kontakte, jeweils mit derselben Messung im Spielprozess und in Axum. In jedem Fall lief die Partie über 100 gemessene Schritte. Die erste Messung mit unvollständigem Protokoll wurde verworfen. Die beiden Prozesse schreiben ihre Metriken jetzt auf getrennte Ausgabekanäle.

Der [Sichtfilter](../src/visibility.js) berechnet für einen synchronen Versand die von Rust projizierte Position einer Einheit einmal. Nur öffentliche Felder normal sichtbarer Kontakte ohne aktuellen Schuss werden wiederverwendet. Rust entscheidet weiterhin für jeden Platz separat über den Zugriff. Aufträge, Schussziele, Wunderkontakte und Erinnerungen bleiben getrennt. Beim nächsten Versand entsteht die Liste neu.

Zeit in ms, jeweils vor → nach der Optimierung. Die Spalte Gesamt enthält Simulation und synchronen Versand im Spielprozess.

| Profil | Besetzung | Sicht p50 | Sicht p95 | Gesamt p95 | Schritte über 100 ms |
|---|---|---:|---:|---:|---:|
| EE | 8 Clients | 2,88 → 2,53 | 5,51 → 7,66 | 23,93 → 31,01 | 0 → 0 |
| EE | 7 + KI | 2,69 → 2,12 | 10,93 → 5,39 | 42,15 → 23,86 | 0 → 0 |
| EE | 7 + Chromium 1280 × 800 | 3,25 → 2,49 | 8,05 → 7,22 | 31,34 → 33,30 | 0 → 0 |
| EE | 7 + Chromium 1920 × 1080 | 3,31 → 2,14 | 7,01 → 5,81 | 26,01 → 26,53 | 0 → 0 |
| AoC | 8 Clients | 2,93 → 2,76 | 8,41 → 5,95 | 27,51 → 30,71 | 0 → 0 |
| AoC | 7 + KI | 3,35 → 1,92 | 11,22 → 7,17 | 47,16 → 29,59 | 2 → 0 |
| AoC | 7 + Chromium 1280 × 800 | 4,72 → 2,90 | 16,29 → 5,82 | 57,64 → 28,88 | 2 → 0 |
| AoC | 7 + Chromium 1920 × 1080 | 3,68 → 2,51 | 8,64 → 6,93 | 36,44 → 34,91 | 0 → 0 |

Vorher lagen 4 von 800 Schritten über 100 ms. Der langsamste KI-Schritt dauerte 128,05 ms, davon 65,16 ms Simulation, 30,70 ms Sicht, 23,50 ms JSON und 6,65 ms Übergabe. Im langsamsten Browserfall brauchten Sicht und JSON zusammen 82,76 ms. Nachher lag das Maximum bei 92,19 ms. Der Median der Sichtzeit sank in allen acht Fällen. Die Gesamtzeit p95 stieg in vier Fällen. Die Messung belegt weder eine eindeutige Ursache des ursprünglichen Ausreißers noch eine Obergrenze für Dauerlast.

Alle 16 Spielstände stimmten mit ihrem jeweiligen Replay überein. Die Prüfsummen `wireHash` der entpackten Nachrichten je Platz über 100 Schritte waren vor und nach der Änderung für alle acht Fälle gleich. Das umfasst 5.800 Nachrichten je Variante. Chromium zählt für die Versandmessung mit, der Vergleich der Nachrichten verwendet nur die WebSocket-Testclients.

Mit `EARTH_TICK_METRICS=1` schreibt der Spielprozess `EARTH_TICK` auf stderr. Die Übergabe endet beim Schreiben in den lokalen Stream. Rust schreibt `EARTH_WS` auf stdout und misst Paketprüfung, Kodierung und asynchrones Senden pro Nachricht in µs. Die Zeiten überlappen sich und enthalten keine Empfangsbestätigung. Der Test erwartet je Schritt genau eine Probe pro verbundener Sitzung. Der Rust-Bericht prüft Anzahl und Zeitbudget der Messwerte und liest auch ältere Dateien ohne Phasenmessung. Zur [Reproduktion](#reproduktion) die drei JSON-Dateien sowie die Konsolenausgabe pro Variante getrennt aufbewahren und den Bericht je Image einzeln erzeugen.

### Full HD am 30.12.2026

Auf dem Ryzen 7 7800X3D unter Linux mit Docker und cgroup v2 liefen acht Fälle aus demselben Image. Chromium 151.0.7922.34 verwendete Vulkan auf der RTX 5070 Ti. Jedes Replay ergab den gespeicherten Zustand.

Ebene, Seed 42, Epoche X, Deathmatch, 100 Schritte. Zeitangaben in ms. Netzvolumen nur für die gemessenen WebSocket-Clients ohne Chromium.

| Profil | Plätze | Sim p95 | Gesamt p95 | >100 ms | Empfang p95 | MB | MiB bei 0/25/50/75/100 | FPS | Bild p50 / p95 / p99 | >50 ms / Intervalle |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|
| EE | 8 Clients | 10.78 | 26.19 | 0 | 112.12 | 18.63 | 79.0 / 109.7 / 144.8 / 138.3 / 139.6 | — | — | — |
| EE | 7 Clients + KI | 10.12 | 24.19 | 0 | 111.48 | 16.57 | 87.3 / 134.6 / 140.0 / 143.1 / 146.9 | — | — | — |
| EE | 7 Clients + Chromium 1280 × 800 | 13.80 | 32.04 | 1 | 117.32 | 16.38 | 89.4 / 135.5 / 150.4 / 158.1 / 165.0 | 46.33 | 17.80 / 39.00 / 64.30 | 11 / 439 |
| EE | 7 Clients + Chromium 1920 × 1080 | 9.10 | 25.36 | 0 | 111.03 | 16.38 | 97.9 / 139.2 / 136.2 / 141.0 / 151.0 | 45.76 | 18.50 / 35.70 / 43.30 | 0 / 416 |
| AoC | 8 Clients | 7.64 | 20.80 | 0 | 109.79 | 18.63 | 79.6 / 136.4 / 145.6 / 138.1 / 138.7 | — | — | — |
| AoC | 7 Clients + KI | 9.80 | 23.14 | 0 | 109.81 | 16.58 | 74.0 / 134.9 / 144.8 / 140.6 / 140.4 | — | — | — |
| AoC | 7 Clients + Chromium 1280 × 800 | 7.73 | 26.95 | 0 | 113.11 | 16.38 | 95.5 / 140.6 / 154.5 / 159.4 / 167.3 | 50.57 | 17.50 / 30.40 / 49.90 | 4 / 488 |
| AoC | 7 Clients + Chromium 1920 × 1080 | 7.68 | 27.40 | 0 | 112.37 | 16.38 | 91.9 / 139.2 / 146.9 / 151.9 / 155.6 | 43.80 | 21.10 / 36.00 / 53.50 | 7 / 415 |

Fehlende Browserläufe 0 · Schritte über 100 ms 1 · gemessene Läufe unter 60 FPS 4 · davon unter 30 FPS 0.

EE 7 Clients + Chromium 1280 × 800, längster Schritt 47 mit 101.64 ms gesamt, 38.89 ms Simulation und 62.75 ms Broadcast.

Die Simulation umfasst auch Sicht und gegebenenfalls Speichern. Broadcast misst den synchronen Aufruf im Spielprozess. Die Laufzeit bis zur Ankunft beim Client ist darin nicht enthalten. Bei einer Überschreitung nennt der Bericht den längsten Schritt pro Fall. Aus einem Durchlauf pro Fall lässt sich keine Ursache für den Ausreißer ableiten. Alle vier Browserläufe blieben unter dem Ziel von 60 Renderaufrufen pro Sekunde.

### Vergleich vom 29.12.2026

Am 29.12.2026 liefen alle sechs Fälle nacheinander auf Linux mit Ryzen 7 7800X3D, Docker und cgroup v2. Chromium 151.0.7922.34 verwendete Vulkan auf einer RTX 5070 Ti bei 1280 × 800. Die KI gab neun Befehle in EE und sieben in AoC ab.

Ebene, Seed 42, Epoche X, Deathmatch, 100 Schritte. Zeitangaben in ms. Netzvolumen nur für die gemessenen WebSocket-Clients ohne Chromium.

| Profil | Plätze | Sim p95 | Gesamt p95 | >100 ms | Empfang p95 | MB | MiB bei 0/25/50/75/100 | FPS | Bild p95 |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|
| EE | 8 Clients | 6.95 | 21.89 | 0 | 109.73 | 18.63 | 79.1 / 135.1 / 134.5 / 134.9 / 140.8 | — | — |
| EE | 7 Clients + KI | 12.23 | 27.97 | 0 | 113.84 | 16.57 | 90.4 / 142.9 / 147.3 / 140.6 / 142.3 | — | — |
| EE | 7 Clients + Chromium | 9.30 | 25.15 | 0 | 114.24 | 16.38 | 101.3 / 137.9 / 136.6 / 138.0 / 144.1 | 51.84 | 29.90 |
| AoC | 8 Clients | 10.80 | 26.36 | 0 | 111.76 | 18.63 | 89.2 / 147.2 / 140.9 / 138.9 / 145.1 | — | — |
| AoC | 7 Clients + KI | 7.82 | 20.72 | 0 | 109.57 | 16.57 | 91.3 / 147.4 / 154.3 / 149.1 / 164.5 | — | — |
| AoC | 7 Clients + Chromium | 10.55 | 26.98 | 0 | 112.59 | 16.38 | 100.7 / 146.3 / 138.9 / 139.4 / 144.8 | 49.11 | 34.60 |

Fehlende Browserläufe 0 · Schritte über 100 ms 0 · gemessene Läufe unter 60 FPS 2 · davon unter 30 FPS 0.

Die Browsermessung beginnt nach dem Kamerasprung und endet nach dem Empfang von Schritt 100. Mit `frameProbe=1` zählt sie die Rückkehr aus `renderer.render` im sichtbaren Tab bei intaktem Kontext. Das misst die Abgabe an WebGL. Der tatsächliche Präsentationszeitpunkt am Monitor bleibt unbekannt. Das Bildschirmfoto folgt erst nach dem Messfenster. Der Kontrolllauf mit 10 FPS Obergrenze ergab 9,7 bzw. 9,6 Renderaufrufe je Sekunde. Die Messung gilt nur für diese kurze Landschlacht. Die längeren Partien, Mittelklasse-Hardware, andere Browser und Karten sowie Luft- und Seekampf bleiben offen.

## Frühere Messung von Server und Netz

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

## Frühere Messung der Browser-Aufrufe

Für die Grafikmessung spielt Chromium 151 auf einer RTX 5070 Ti bei 1280 × 800 mit sieben weiteren WebSocket-Clients. Die Kamera blickt nach dem Minikartensprung auf die Formationen. Gemessen wurden die Zeitstempel von `requestAnimationFrame` bis Schritt 100. Die damalige Testversion erzeugte bei Schritt 25 einen Screenshot. Die Figurenzahl sinkt während des Kampfes.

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
ARMY_BROWSER=1 ARMY_RESOLUTION=1920x1080 node tests/army-load.mjs
cargo run --quiet --locked -p earth-server --bin earth-load -- build/load-server.json build/load-chromium.json build/load-chromium-1080p.json
ARMY_BROWSER=1 ARMY_FPS=10 node tests/army-load.mjs
```

Der Grafiklauf setzt Vulkan voraus. Bei einer externen Chromium-Installation `CHROMIUM_PATH` setzen. Die Bilder liegen unter `build/army-EE.jpg` und `build/army-AoC.jpg`. Full-HD-Aufnahmen tragen den Zusatz `-1080p`, begrenzte Läufe zusätzlich die Bildrate. Die Tests verwenden eigene temporäre Verzeichnisse und isolierte Container.

## Kamerafahrt über die Aufstellung

Der [Kameratest](../tests/army-camera.mjs) verwendet dieselbe [Aufstellung](../tests/helpers/army.js) wie der Netztest. Er öffnet den ausgelieferten Three.js-Renderer in Chromium mit Welt, Minikarte und Auswahl. Playwright stellt eine minimale HTML-Seite bereit. Der Server braucht dafür keinen Testzugang. Die Messung lässt Lobby, DOM-Menüs, WebSocket-Verkehr und laufende Simulation aus.

```sh
docker compose up -d --build --wait
mkdir -p build
EARTH_URL=http://127.0.0.1:8080 ARMY_RUNS=3 node tests/army-camera.mjs > build/army-camera.jsonl
```

Der Test prüft 2.048 sichtbare Soldaten in der gefilterten Sicht von Platz acht nach dem ersten Schritt. Die Welt bleibt auf diesem Stand. Die Animation läuft in jeder Phase je Bild um 1/60 s weiter. Nach 60 Aufwärmbildern folgen drei Abschnitte mit je 120 Bildintervallen.

1. Bei 52 m Kameraabstand um 20 m nach rechts und links über die Schützen schwenken.
2. In 60 Bildern bis auf 10 m heranfahren und die Nahansicht halten.
3. Um 41 m in X- und 62 m in Z-Richtung aus der Formation fahren und zurückkehren. Die ausgewählte Figur muss auf halber Strecke aus der Szene ausgehängt sein.

Nach jeder Phase prüft der Test Auswahlrechteck, Markierung und Schatteneinstellung der Figur. In der Nahansicht und nach der Rückkehr muss der Strahl durch den Oberkörper wieder dieselbe Einheit treffen. Die zwölf JPEGs unter `build/army-camera/` entstehen im ersten Durchlauf bei angehaltener Animation außerhalb des Messintervalls. Für die Rückkehr klingt zunächst die von Gebäuden verursachte Kameraneigung ab.

Die JSON-Zeilen enthalten je Durchlauf und Abschnitt p50, p95 und p99 in ms, jeweils nach aufsteigendem Rang mit Aufrundung. `frame` misst den Abstand zweier Aufrufe der Animationsschleife über `performance.now()`. Die CPU-Werte umfassen die verstrichene Zeit im Hauptthread einschließlich möglicher Wartezeiten. `animation` enthält Sichtkegel, Detailstufen und Posen, `overlay` unter anderem Moral, Kampfspuren, Lebensbalken und Minikarte. `scene` umfasst die separat gemessene Sichtprüfung (`occlusion`) sowie Matrix- und Gruppenaufbau bis zur Schattenberechnung. `terrain` misst die Vorbereitung der Landschaft, `ground` den Zeichenaufruf der Bodenfläche im Farbpass.

Die GPU-Abfragen verwenden `EXT_disjoint_timer_query_webgl2` und lesen die Ergebnisse erst nach der Messung aus. Fehlende, unvollständige oder ungültige Messreihen erscheinen als `null`. Der Farbpass enthält den Boden, die Figuren mit Haut- und Kleidungsverformung, Vegetation und weitere Objekte. Seine Zeiten enthalten bereits `groundGPU`. Die Verformung im Vertexshader und die 2D-Oberfläche lassen sich damit nicht separat auf der GPU beziffern.

### Messung am 29.12.2026

Linux, Ryzen 9 9900X3D, GeForce RTX 4090, NVIDIA 620.85.02, Chromium 161.0.8219.4, ANGLE über Vulkan, 60-Hz-Takt und volle Auflösung. Pro Zeile stehen die Mediane der sechs Einzelwerte aus drei Fahrten je Profil. Das Minimum der Bildrate und das Maximum der p99 zeigen auch einzelne langsamere Fahrten.

| Breite | Abschnitt | FPS min | p50 | p95 | p99 | p99 max | Animation CPU | Schatten GPU | Farbe GPU | davon Boden GPU |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1280 | Schwenk | 59,87 | 16,7 | 16,8 | 17,2 | 18,4 | 2,7 | 0,93 | 6,32 | 0,38 |
| 1280 | Zoom | 58,54 | 16,7 | 16,8 | 16,8 | 26,8 | 0,9 | 1,49 | 6,39 | 0,74 |
| 1280 | Rückkehr | 60 | 16,7 | 16,8 | 16,8 | 16,9 | 0,7 | 0,92 | 8,67 | 0,65 |
| 1920 | Schwenk | 60 | 16,7 | 16,8 | 16,95 | 20,2 | 3,2 | 0,88 | 5,26 | 0,62 |
| 1920 | Zoom | 58,07 | 16,7 | 16,95 | 19,0 | 28,3 | 1,15 | 1,05 | 8,46 | 0,86 |
| 1920 | Rückkehr | 60 | 16,7 | 16,8 | 16,8 | 16,8 | 0,9 | 0,74 | 9,55 | 0,59 |

Beim Schwenk sank der Median der CPU-Zeit für die Animation gegenüber dem [Kontrolllauf](bench/army-before.jsonl) mit den Figuren aus `7ba1e4b` (eine Fahrt je Profil und Auflösung).
Bei 1280 × 800 waren es 4,1 vor und 2,7 ms nach der Änderung.
Bei 1920 × 1080 waren es 4,75 vor und 3,2 ms nach der Änderung.
Die Waffenhaltung wird in lokalen Koordinaten nur bei verändertem Winkel oder Rückstoß neu berechnet. Die Bewegungen der Beine und des Oberkörpers laufen weiter. Eine zusätzliche Shader-Variante mit bedingten Gelenkzugriffen brachte keinen eindeutigen Vorteil und wurde verworfen.

Die [Einzelmessungen](bench/army-after.jsonl) enthalten auch die CPU-Zeit der Einblendungen und des Geländes. Die folgende Tabelle zeigt die Summe der RSS-Werte aller Chromium-Prozesse in MiB, je Fahrt in der Reihenfolge Schwenk, Zoom und Rückkehr. Gemeinsam genutzte Seiten können mehrfach enthalten sein. Der kurze Test erlaubt keine Aussage über einen Dauerbetrieb.

| Breite | Profil | Fahrt 1 | Fahrt 2 | Fahrt 3 |
| --- | --- | ---: | ---: | ---: |
| 1280 | EE | 1026 / 1147 / 1188 | 1174 / 1176 / 1188 | 1190 / 1192 / 1200 |
| 1280 | AoC | 1046 / 1164 / 1203 | 1190 / 1192 / 1202 | 1203 / 1205 / 1214 |
| 1920 | EE | 1042 / 1171 / 1214 | 1195 / 1196 / 1211 | 1212 / 1214 / 1227 |
| 1920 | AoC | 1051 / 1173 / 1215 | 1196 / 1198 / 1212 | 1213 / 1214 / 1228 |

Alle zwölf Bilder stimmten mit dem Kontrolllauf nach dem Dekodieren pixelgenau überein (ImageMagick, RMSE 0). Ein Vergleich direkt nach der Rückkehr zeigte noch die ausklingende Neigung der Kamera. Deshalb warten beide Läufe für dieses Bild drei Sekunden außerhalb der Messung. Die übrigen Bilder entstehen nach 30 zusätzlichen Frames.

Im separaten Netztest mit sieben weiteren Clients bei 1280 × 800 erreichten EE und AoC vor und nach der Anpassung jeweils 60 FPS bei p95 von 16,8 bzw. 16,7 ms. Die Kamerafahrt fällt beim ersten Zoom zeitweise darunter. Für #147 fehlen weiterhin ein Test auf einer Mittelklasse-GPU und derselbe Kartenlauf mit dem Rust-Renderer. Der Rust-Vergleich aus #58 zeigt erst eine separate Szene mit 200 Figuren.

## Sichtlinien der Formationen

Für #347 prüft [Rust](../crates/earth-sim/src/cutaway.rs) pro Bild, welche Sichtlinien von der Kamera zu sichtbaren Figuren ein Gebäude oder einen Baum überhaupt erreichen können. Die [Geometrieprüfung](../web/obstruction.js) speichert für statische Modelle eine Hierarchie lokaler Hüllquader mit höchstens 16 Dreiecken je Blatt. Sie bricht beim ersten Treffer zwischen Kamera und Figur ab. Die normale Objektauswahl nutzt weiter die vollständige Trefferliste. Animierte Modelle und Teilbereiche bleiben beim bisherigen Three.js-Verfahren.

Der [Paarvergleich](../tests/helpers/occlusion-comparison.mjs) lädt die bisherige Prüfung aus dem lokalen Git-Commit `7a59ef1`. Er führt beide Varianten bei jedem Bild mit denselben Kameradaten, Figuren und Gebäuden aus. Die Reihenfolge wechselt nach jedem Bild. Für beide Messungen entfällt der Materialwechsel. Der Test bricht ab, sobald sich die Listen der betroffenen Objekte unterscheiden. Die zusätzlichen Prüfungen beeinflussen die Bildrate. Dafür gibt es einen getrennten Durchlauf ohne Paarvergleich.

```sh
export EARTH_URL=http://127.0.0.1:8081 ARMY_PROFILE=EE ARMY_RESOLUTION=1920x1080 ARMY_RUNS=2
ARMY_COMPARE_SIGHT=1 node tests/army-camera.mjs
node tests/army-camera.mjs
```

Messung vom 30.12.2026 unter Linux mit Ryzen 7 7800X3D, RTX 5070 Ti, Vulkan und Chromium 151.0.7922.34 bei 1920 × 1080. [Vorher](bench/sicht-vorher.jsonl), [nachher](bench/sicht-nachher.jsonl) und [Paarvergleich](bench/sicht-paar.jsonl) enthalten die Perzentile p50, p95 und p99 je Phase und Lauf.

| Abschnitt | Sicht p50 vorher → nachher, ms | Sicht p95 vorher → nachher, ms |
|---|---|---|
| Schwenk 1 | 7,6 → 4,4 | 11,1 → 6,7 |
| Schwenk 2 | 7,4 → 4,4 | 11,7 → 7,4 |
| Zoom 1 | 0,2 → 0,2 | 13,0 → 10,8 |
| Zoom 2 | 0,2 → 0,2 | 13,8 → 10,3 |
| Rückkehr 1 | 0,2 → 0,1 | 12,3 → 4,8 |
| Rückkehr 2 | 0,2 → 0,1 | 11,8 → 5,3 |

Alle 720 gemessenen Paare lieferten dieselben verdeckenden Objekte. Alle drei angehaltenen Vergleichsbilder waren bytegleich. Markierung, Schatten, Rahmenauswahl und Wiedererkennung nach dem Schwenk bestanden die Kameraprüfungen.

Die kürzere Sichtprüfung allein brachte keinen gesicherten FPS-Gewinn. In den getrennten Kamerafahrten sank die Bildrate beim Schwenk von 29,5 auf 28,7 bzw. 28,1 FPS, beim Zoom stieg sie von 38,6 und 36,6 auf 41,5 und 41,9 FPS. Im separaten Docker-Gefecht mit sieben weiteren Clients erreichte EE vorher 36,2 und nachher 29,0 FPS, AoC 26,8 und 26,0 FPS. Die CPU-Zeiten der übrigen Phasen schwankten ebenfalls. Die Zielwerte in #147 bleiben offen.

## GPU-Zeiten der animierten Figuren

Am 30.12.2026 auf Basis von `de42faa` mit dem lokalen Rust-Gateway, Ryzen 9 9900X3D, RTX 4090, NVIDIA 620.85.02 und Chromium 161.0.8219.4 über ANGLE Vulkan 1.4.357. Die Kamerafahrt mit 2.048 Soldaten lief je dreimal in EE und AoC bei 1920 × 1080 und 60 Hz. Die sechs Standbilder der ersten Fahrt waren mit und ohne zusätzliche Zeitabfragen jeweils bytegleich. Auswahl, Markierung, Schatten, Nahansicht und erneuter Eintritt ins Bild bestanden die Prüfungen im [Kameratest](../tests/army-camera.mjs).

```sh
export EARTH_URL=http://127.0.0.1:8080 ARMY_RESOLUTION=1920x1080 ARMY_RUNS=3
mkdir -p build
ARMY_FIGURE_TIMERS=1 ARMY_OUT=build/army-figures node tests/army-camera.mjs > build/figures.jsonl
ARMY_OUT=build/army-control node tests/army-camera.mjs > build/control.jsonl
```

Der [Kontrolllauf](bench/army-147-control.jsonl) erreichte 60,00 bis 60,01 FPS. Mit [zusätzlichen Zeitabfragen](bench/army-147-figures.jsonl) waren es 58,54 bis 60,01 FPS. Die Tabelle zeigt je Abschnitt den Median der sechs Einzelperzentile in ms, jeweils p50 / p95 / p99. Eine Fahrt liefert 120 Intervalle pro Abschnitt.

| Abschnitt | Bildabstand im Kontrolllauf | Figuren im Schattenpass | Figuren im Farbpass |
|---|---|---|---|
| Schwenk | 16,70 / 16,80 / 17,35 | 0,45 / 2,26 / 2,57 | 0,45 / 2,52 / 4,05 |
| Nahansicht | 16,70 / 16,80 / 16,80 | 0,64 / 12,08 / 13,74 | 0,51 / 12,81 / 13,17 |
| Rückkehr | 16,70 / 16,80 / 16,80 | 0,52 / 14,41 / 14,94 | 0,60 / 12,71 / 14,27 |

WebGL erlaubt nur eine laufende Zeitabfrage je Ziel. Der Test trennt daher zusammenhängende Zeichenaufrufe für Skelettmodelle und instanzierte Geometrien mit Gelenkindizes von den übrigen Aufrufen. `figureDraws` zählt diese Aufrufe, `figureShadowGPU` und `figureColorGPU` summieren ihre Zeit pro Bild. Beide Werte sind bereits in den jeweiligen Gesamtzeiten enthalten. Sie umfassen Material, Rasterung und Wartezeiten. Der Anteil der Gelenkverformung allein und die GPU-Zeit der separaten 2D-Oberfläche bleiben unbekannt.

**Die Zeitabfragen beeinflussen die Messung.** Bei der Rückkehr stieg der p95 des gesamten Schattenpasses von 0,68 auf 14,72 ms. Die zusätzlichen Messgrenzen können Wartezeiten einem anderen Abschnitt zuordnen. Aus den hohen Perzentilen lässt sich deshalb keine entsprechende Rechenlast der Figuren ableiten. Für Bildrate und Gesamtzeiten bleibt der Kontrolllauf maßgeblich. Die Messung erfasst weder eine laufende Netzwerkpartie noch eine Mittelklasse-GPU.

## Lebensbalken, Auswahlring und Minikarte

`ARMY_HUD_TIMERS=1` ergänzt die [Kamerafahrt](../tests/army-camera.mjs) um zwei CPU- und zwei GPU-Messungen. Alle drei Abschnitte verwenden dieselbe ausgewählte Einheit. Der Test prüft Auswahl, Schatten und erneutes Erscheinen der Figur. Er erfasst je Bild die Zahl der Zeichenaufrufe und die Instanzen der Lebensbalken. Jeder Balken besteht aus Hintergrund und Füllung. Wenn der ausgewählte Soldat das Blickfeld verlässt, kann auch der Zeichenaufruf des Rings entfallen.

- `barsCPU` umfasst die Vorbereitung der Instanzmatrizen und Farben. `minimapCPU` zählt die Arbeit bis zur Rückkehr aus dem Aufruf der Canvas-2D-Minikarte. Beide sind Teil von `overlay`. Die Zeitauflösung von 0,1 ms lässt kurze Abschnitte als null erscheinen.
- `barsGPU` und `selectionGPU` erfassen die WebGL-Zeichenaufrufe der Lebensbalken und des Auswahlrings. Sie sind im Farbpass enthalten. Bei nicht verfügbarer Zeitabfrage bleibt der Wert `null`. Ein Bild ohne Ring trägt 0 ms zur Verteilung bei.
- Der Test enthält die 3D-Karte und die Minikarte. Das Zeichnen von HTML-Bedienelementen, die GPU-Arbeit für Canvas 2D und die Bildausgabe am Monitor erfasst er nicht.

```sh
export EARTH_URL=http://127.0.0.1:8080 ARMY_RESOLUTION=1920x1080 ARMY_RUNS=3
mkdir -p build
ARMY_HUD_TIMERS=1 ARMY_OUT=build/army-hud node tests/army-camera.mjs > build/hud.jsonl
ARMY_OUT=build/army-nohud node tests/army-camera.mjs > build/control.jsonl
```

Am 30.12.2026 auf Basis von `6ac9cae` liefen [Messung](bench/army-147-hud.jsonl) und [Kontrolle](bench/army-147-hud-control.jsonl) am lokalen Rust-Server mit 2.048 Soldaten bei 1920 × 1080. Ryzen 9 9900X3D, RTX 4090, Treiber 620.85.02, Chromium 161.0.8219.4, ANGLE Vulkan 1.4.357. Pro Abschnitt und Profil wurden drei Fahrten zu je 120 Bildintervallen erfasst. Jede Zelle zeigt die Mediane der drei p50-, p95- und p99-Werte in Millisekunden. Die Minikarte verwendet bei dieser festen Aufstellung die bereits gezeichnete Kartenebene. Die sechs JPEG-Paare der jeweils ersten Fahrt waren bytegleich.

| Profil und Abschnitt | Bild ohne Zusatzmessung | Bild mit Zusatzmessung | Balken CPU | Karte CPU | Balken GPU | Ring GPU |
|---|---:|---:|---:|---:|---:|---:|
| EE Schwenk | 16,7/16,8/17,5 | 16,7/16,8/17,1 | 0/0,1/0,2 | 0/0,1/0,1 | 0,011/0,299/0,699 | 0,008/0,016/0,375 |
| EE Nahansicht | 16,7/16,8/16,8 | 16,7/16,8/16,8 | 0/0,1/0,1 | 0/0,1/0,1 | 0,011/0,403/0,97 | 0,009/0,012/0,36 |
| EE Rückkehr | 16,7/16,8/16,8 | 16,7/16,8/16,8 | 0/0,1/0,1 | 0/0,1/0,1 | 0,009/0,012/0,612 | 0/0,01/0,011 |
| AoC Schwenk | 16,7/16,8/16,8 | 16,7/16,8/22 | 0/0,1/0,2 | 0/0,1/0,1 | 0,014/0,634/0,688 | 0,009/0,013/0,569 |
| AoC Nahansicht | 16,7/16,8/16,8 | 16,7/16,8/16,9 | 0/0,1/0,1 | 0/0,1/0,1 | 0,012/0,416/0,975 | 0,01/0,011/0,016 |
| AoC Rückkehr | 16,7/16,8/16,8 | 16,7/16,8/17,2 | 0/0,1/0,1 | 0/0,1/0,2 | 0,009/0,013/0,606 | 0/0,01/0,014 |

Die Kontrolle erreichte 59,02 bis 60,01 FPS. Mit Zusatzmessung waren es 50,04 bis 60,07 FPS. Beim zweiten AoC-Schwenk stieg der Median der CPU-Animationszeit von 3,9 ms in der Kontrolle auf 8,6 ms. Die beiden anderen AoC-Schwenks mit Zusatzmessung erreichten 60 FPS. Beim ersten Zoom in EE betrug der p99 des Bildabstands 34,0 ms ohne und 34,8 ms mit Zusatzmessung. Die drei Durchläufe belegen keine durchgehend stabilen 60 FPS. Die Zeitabfragen selbst können den Ablauf beeinflussen.

Eine [zusätzliche EE-Fahrt](bench/army-147-hud-figures.jsonl) mit beiden Schaltern `ARMY_HUD_TIMERS=1` und `ARMY_FIGURE_TIMERS=1` ergab dieselben drei Bilder. Bei der Rückkehr lag der p99 für die Balken dabei bei 11,101 ms. Die zusätzlichen Abfragegrenzen verändern die gemessenen Teilzeiten erheblich. Die gemeinsame Fahrt prüft deshalb nur die gleichzeitige Erfassung der Gruppen und bleibt außerhalb der Tabelle.
