# Arbeitsverteilung im Rust-Kern

`earth-sim` berechnet die fehlenden Rekruten und ihre Kosten, die Rücklagen für Forschung und Aufstiege sowie die Priorität der fünf Rohstoffe. Der Server liefert Preise, eigene Bestände, ankommende Ladungen und bereits bezahlte Aufträge aus der Spielersicht. Er sortiert sichtbare Quellen nach Entfernung zum Stadtzentrum und bei Gleichstand nach Kennung. Der Rust-Kern wählt die Quelle und verbucht jeden Wechsel vor der nächsten Zuweisung. Die Entscheidung über einen Wechsel fällt nach der Ablieferung. Die neue Aufgabe muss pro Arbeiter mehr als das 1,6-Fache der bisherigen Priorität erreichen. Eine Teilladung bleibt geschützt.

## Quellenwahl und Minenplätze

Jede Stein-, Gold- und Eisenmine bietet der KI sechs Plätze. Ein Wechsel gibt den alten Platz sofort frei. Laufende Sammelaufträge zählen weiter, auch wenn ihre Quelle aktuell kein neues Ziel sein darf. Feldarbeiter zählen zur Nahrungsproduktion und bleiben auf ihrem Feld. Wer in dieser Runde schon einen Bauauftrag erhalten hat, wird bei der Verteilung ausgelassen.

Der Server übergibt dem [Rust-Kern](../crates/earth-sim/src/workforce.rs) die bereits gefilterte Sicht und setzt dessen Auswahl als reguläre Sammelbefehle um. Der neue Puffer ist pro Entscheidung temporär. Die bestehenden Befehle und Speicherformate bleiben gültig. Die Regeln beschreiben das Verhalten der Projekt-KI. Ein Vergleich mit der Gold Edition steht aus.

Nach `npm run build:kernel` prüft `node tools/verify-workforce.mjs` die Befehlsfolgen aus `d1b50c7` für je 2.048 künstliche Ausgangslagen in EE und AoC. Über drei Entscheidungen pro Lage stimmen alle 33.861 Arbeitsbefehle überein. Enthalten sind volle Minen, gleich weit entfernte Quellen, reservierte Bürger, erschöpfte Lagerstätten und Quellen außerhalb der aktuellen Sicht.

Für #305 lief `node tools/bench-workforce.mjs build/ai/current.json` mit der bisherigen und der portierten Zuteilung. Die zwölf Spielberichte waren bytegleich. Elf Partien endeten innerhalb von 9.000 Schritten. Bei AoC auf Leicht ohne Platztausch erreichte im Nachlauf mit 36.000 Schritten als Obergrenze jeweils Platzindex 3 in Schritt 17.227 den Sieg. Befehls- und Replay-Prüfsummen stimmten auch dort überein.

Der [Browsertest](../tests/workforce-live.mjs) benötigt einen eigenen, vorübergehenden Docker-Server. Er liest nur die beiden selbst erstellten Räume direkt im Testcontainer und prüft am Replay, welche Bürger Rohstoffe abgeliefert haben.

```sh
EARTH_URL=http://127.0.0.1:8080 EARTH_FORT_CONTAINER="$(docker compose ps -q earth)" node tests/workforce-live.mjs
```

## Vergleich der Startzustände

Die frühe Flusskarte aus `b580cd0` enthält weder Wild noch Fisch. Deshalb übernimmt der Versuch den vollständigen Spielzustand bei Schritt null aus dem historischen Bericht. Die Sicht und alle Befehle entstehen neu. Für beide Profile, drei Schwierigkeitsstufen und beide Startanordnungen stimmen die zwölf Startprüfsummen überein. Jeder Lauf prüft den geladenen Spielstand und die Endprüfsumme der Wiedergabe.

In den ersten 120 Sekunden sinkt der Zeitanteil mit weniger als 50 Nahrung von 41,53 auf 35,53 Prozent. Ganz leere Vorräte treten etwas häufiger auf. Die Auslastung der Kasernen steigt um 11,96 Prozentpunkte. Der Leerlauf bleibt bei 0,34 Prozent. Alle 24 Spieler erreichen Epoche 4 bei Schritt 370. Die zweite Tabelle zeigt, wie stark die Zeiten bis zur nächsten Epoche auseinanderliegen.

Der historische Vergleich umfasst auch frühere Änderungen an KI, Kampf und Simulation. Zur Kontrolle des Ports dient der direkte Vorgänger `634f7a5`. Auf den zwölf historischen und zwölf aktuellen Startzuständen stimmen die vollständigen Berichte mit der JavaScript-Planung überein, einschließlich Befehlsfolge und Endzustand. Kein beladener Arbeiter erhält einen neuen Sammelauftrag. Die Messung belegt das Verhalten im Projekt. Ein entsprechender Lauf der Gold Edition fehlt.

## Messwerte

Alt bezeichnet `b580cd0`, neu die Rust-Planung auf denselben Startzuständen. Die Endstände umfassen unterschiedlich lange Partien. Eine Ablieferung zählt eine abgeschlossene Fahrt unabhängig von der Menge. Arbeitsanteile umfassen Hin- und Rückwege. Vorräte sind Summen über 24 Spieler. Die letzte Tabelle nennt Endschritt und Siegerplatz in Klammern sowie Aufstiegsschritte für Platz 2 und 4.

| Messwert | 120 s alt | 120 s neu | Ende alt | Ende neu |
|---|---:|---:|---:|---:|
| Gefallene Soldaten | 255 | 324 | 659 | 1035 |
| Ausbau (Aufträge / Nahrung / Eisen / Gold) | 185 / 5550 / 5550 / 0 | 193 / 5790 / 5790 / 0 | 188 / 5640 / 5640 / 0 | 196 / 5880 / 5880 / 0 |
| Ersatz (Aufträge / Nahrung / Eisen / Gold) | 174 / 5220 / 5220 / 0 | 233 / 6990 / 6990 / 0 | 551 / 16530 / 16530 / 0 | 919 / 27570 / 27570 / 0 |
| Aufwertung (Aufträge / Nahrung / Eisen / Gold) | 16 / 880 / 880 / 0 | 16 / 880 / 880 / 0 | 16 / 880 / 880 / 0 | 16 / 880 / 880 / 0 |
| Aufstieg (Aufträge / Nahrung / Eisen / Gold) | 24 / 24000 / 12000 / 12000 | 24 / 24000 / 12000 / 12000 | 27 / 27600 / 13875 / 13875 | 28 / 28800 / 14500 / 14500 |
| Spielerschritte | 28800 | 28800 | 70696 | 83054 |
| Ablieferungen | 3952 | 3869 | 9856 | 11555 |
| Nahrung leer | 6.43 % | 6.91 % | 5.56 % | 3.98 % |
| Nahrung unter 50 | 41.53 % | 35.53 % | 35.67 % | 36.33 % |
| Baustellenschritte | 8244 | 7560 | 11539 | 10976 |
| Auslastung Zentrum | 39.67 % | 37.14 % | 21.10 % | 15.52 % |
| Auslastung Kasernen | 34.63 % | 46.59 % | 25.09 % | 30.78 % |
| Arbeit Nahrung | 45.61 % | 45.96 % | 45.23 % | 44.96 % |
| Arbeit Holz | 19.61 % | 13.20 % | 16.92 % | 16.34 % |
| Arbeit Eisen | 18.23 % | 26.18 % | 22.49 % | 25.99 % |
| Arbeit Gold | 10.59 % | 8.46 % | 11.65 % | 9.48 % |
| Arbeit Bau | 5.62 % | 5.85 % | 3.45 % | 2.99 % |
| Leerlauf | 0.34 % | 0.34 % | 0.26 % | 0.24 % |
| Sammelbefehle | 172 | 275 | 243 | 629 |
| Vorräte Nahrung / Holz / Eisen / Gold | 5730 / 5210 / 2350 / 3830 | 3700 / 2540 / 3570 / 3110 | 12305 / 7285 / 10655 / 8635 | 8920 / 8650 / 8330 / 7670 |

| Profil | Stufe | Tausch | Ende alt | Ende neu | Epochen alt | Epochen neu |
|---|---|---|---|---|---|---|
| EE | easy | nein | 7720 (2) | 4902 (2) | 370 / 370 | 370, 4640 / 370 |
| EE | easy | ja | 3813 (4) | 7137 (4) | 370 / 370, 3400 | 370 / 370, 6350 |
| EE | medium | nein | 1905 (2) | 1960 (2) | 370 / 370 | 370 / 370 |
| EE | medium | ja | 1899 (4) | 1994 (4) | 370 / 370 | 370 / 370 |
| EE | hard | nein | 1924 (4) | 1592 (2) | 370 / 370 | 370 / 370 |
| EE | hard | ja | 1682 (4) | 1685 (4) | 370 / 370 | 370 / 370 |
| AoC | easy | nein | 4698 (2) | 6124 (2) | 370, 3150 / 370 | 370, 4200 / 370 |
| AoC | easy | ja | 4649 (4) | 8679 (4) | 370 / 370, 3280 | 370 / 370, 7340 |
| AoC | medium | nein | 1905 (2) | 1960 (2) | 370 / 370 | 370 / 370 |
| AoC | medium | ja | 1899 (4) | 1994 (4) | 370 / 370 | 370 / 370 |
| AoC | hard | nein | 1812 (2) | 1869 (2) | 370 / 370 | 370 / 370 |
| AoC | hard | ja | 1442 (4) | 1631 (2) | 370 / 370 | 370 / 370 |

## Reproduktion

Vom Projektstamm aus ausführen. Der zweite Dateiname beim Aufruf von `bench-workforce.mjs` übernimmt nur die Startzustände des ersten Berichts. Ohne ihn verwendet das Werkzeug die aktuelle Flusskarte.

```sh
npm run build:kernel
base=$(mktemp -d)
git archive b580cd0 src web tools package.json | tar -x -C "$base"
cp tools/bench-workforce.mjs "$base/tools/"
node "$base/tools/bench-workforce.mjs" build/ai/historic.json
node tools/bench-workforce.mjs build/ai/rust.json build/ai/historic.json
node tools/compare-workforce.mjs build/ai/historic.json build/ai/rust.json

previous=$(mktemp -d)
git archive 634f7a5 src web tools package.json | tar -x -C "$previous"
cp tools/bench-workforce.mjs "$previous/tools/"
cp web/earth_sim.wasm "$previous/web/"
node "$previous/tools/bench-workforce.mjs" build/ai/js.json build/ai/historic.json
cmp build/ai/js.json build/ai/rust.json
node "$previous/tools/bench-workforce.mjs" build/ai/current-js.json
node tools/bench-workforce.mjs build/ai/current-rust.json
cmp build/ai/current-js.json build/ai/current-rust.json
```
