# Rücklagen für den Epochenwechsel

Die Flusswacht-KI schützt nach dem Aufbau der benötigten Kasernen die Kosten der nächsten Epoche vor weiteren Militärausgaben, sobald das Gold und mindestens ein Viertel des Eisens vorhanden sind. Die Mindeststärke beträgt 60 Prozent der Zieltruppe, aufgerundet auf 5, 6 oder 9 Soldaten. Rekruten in Ausbildung zählen mit, Aufwertungen nicht. Die bisherige frühe Begrenzung auf fünf Soldaten bis zur Bronzezeit gilt weiterhin bei fehlendem Feindkontakt.

Bei sichtbaren feindlichen Soldaten im Umkreis von 17 Karteneinheiten um die Stadt entfällt die Rücklage. Freie Kasernen bestellen vor dem Stadtzentrum. Fehlt die Mindestbesatzung, haben neue Verteidiger Vorrang vor Aufwertungen. Bereits bezahlte Aufstiege werden fortgesetzt. Bei gedecktem Gold- und Eisenbedarf für das Wachstum und mindestens 350 Holz zusätzlich zum Bedarf erhält Nahrung doppeltes Gewicht in der [Arbeitsverteilung](arbeitsverteilung.md).

## Was die Referenz belegt

Die lokalen Tabellen `local/recherche/EE-Epochen.csv` und `AoC-Epochen.csv` bestätigen in den Zeilen 5 und 6 die Aufstiegspreise. Epoche 4 kostet 1.000 Nahrung und je 500 Gold und Eisen. Epoche 5 kostet 1.200 Nahrung und je 625 Gold und Eisen. Die Schwellen für Rücklagen und Verteidigung sind eigene vorläufige Entscheidungen.

Eine getrennte Kopie des Grundspiels 2.00.2974 unter Wine 11.23 mit der mitgelieferten DirectDraw-Bibliothek erreichte den Dialog für Zufallskarten. Die Bedienung über den virtuellen Bildschirm war unzuverlässig. Es gibt bisher keine kontrollierte Originalpartie mit gemessenen Ausgaben. Die vorhandenen [Laufzeittests](recherche/laufzeit.md) prüfen Treffer und Zielwahl. Der Vergleich mit dem ursprünglichen Computergegner bleibt in [#127](https://github.com/flathack/Dawn-to-Orbit/issues/127) offen.

## Kontrollversuch im Rust-Kern

`earth-sim` entscheidet über Mindestbesatzung, Rücklagen und Vorrang der Verteidigung. Der Server stellt den Zustand aus der aktuellen Spielersicht zusammen. Er übernimmt die Warteschlangen, die Prüfung der Zahlbarkeit und die Ausführung der einzelnen Käufe.

`node --test tests/bot-budget.test.js` stellt für beide Profile und jede Schwierigkeit zwei identische Städte in Epoche 4 bereit. Beide haben zwei freie Kasernen, sechs Bürger, die jeweilige Mindestbesatzung, 1.200 Nahrung und je 625 Gold und Eisen. Nur die Position eines gegnerischen Soldaten ändert sich. Die sichere Stadt bezahlt den Aufstieg vollständig. In drei Einheiten Entfernung löst der Gegner in allen sechs Paaren zwei Rekrutierungen aus. Übrig bleiben 1.140 Nahrung, 565 Eisen und 625 Gold. Ein separater Test prüft die Grenze von 17 Einheiten sowie eine bloß erinnerte Position.

## Sichere und bedrohte Städte über 200 s

[`node tools/bench-budget.mjs`](../tools/bench-budget.mjs) erweitert den Einzelakt-Kontrollversuch auf eine längere, reproduzierbare Messung für EE und AoC. Beide Profile starten auf der Flusskarte in Epoche 4 mit sechs Bürgern, der jeweiligen Mindestbesatzung (5, 6 oder 9 Soldaten), zwei freien Kasernen und identischen Vorräten: 1.200 Nahrung, 0 Holz, 0 Stein, 625 Gold und 625 Eisen. Ein unzerstörbares gegnerisches Stadtzentrum hält die Partie offen. In der sicheren Szene greift niemand an. In der bedrohten Szene umringen sechs Skriptsoldaten ohne Computerbonus die eigene Stadt in 4,5 m Abstand und greifen jede Entscheidungsrunde den nächsten eigenen Soldaten an. Die Messung läuft 2.000 Takte (200 s bei 10 Takten/s), jeweils dreimal frisch aufgebaut. Jede Wiederholung prüft die aufgezeichneten Befehle per Replay gegen die Endprüfsumme.

Der Startwert der eigenen Stadt ist innerhalb jedes Paares bytegleich (`ownInitialHash`), nur die Angreifer kommen in der bedrohten Szene hinzu. Die drei Wiederholungen sind in allen zwölf Szenen der sechs Paare identisch (Spannweite 0 Takte, 0 Verluste, 0 Ersatzaufträge). Der vollständige Bericht mit Prüfsummen und Befehlsfolgen liegt in [docs/bench/budget-safety.json](bench/budget-safety.json).

| Profil | Stufe | Szene | Erster Aufstieg (Takte / s) | Eigene Soldatenverluste | Ersatz (Aufträge / Nahrung + Eisen) | Ausbau (Aufträge / Nahrung + Eisen) |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| EE | Leicht | sicher | 0 / 0,0 | 0 | 0 / 0 + 0 | 3 / 90 + 90 |
| EE | Leicht | Angriff | 530 / 53,0 | 5 | 5 / 150 + 150 | 3 / 90 + 90 |
| EE | Mittel | sicher | 0 / 0,0 | 0 | 0 / 0 + 0 | 4 / 120 + 120 |
| EE | Mittel | Angriff | 440 / 44,0 | 4 | 4 / 120 + 120 | 4 / 120 + 120 |
| EE | Schwer | sicher | 0 / 0,0 | 0 | 0 / 0 + 0 | 5 / 150 + 150 |
| EE | Schwer | Angriff | 500 / 50,0 | 2 | 2 / 60 + 60 | 5 / 150 + 150 |
| AoC | Leicht | sicher | 0 / 0,0 | 0 | 0 / 0 + 0 | 3 / 90 + 90 |
| AoC | Leicht | Angriff | 530 / 53,0 | 5 | 5 / 150 + 150 | 3 / 90 + 90 |
| AoC | Mittel | sicher | 0 / 0,0 | 0 | 0 / 0 + 0 | 4 / 120 + 120 |
| AoC | Mittel | Angriff | 440 / 44,0 | 4 | 4 / 120 + 120 | 4 / 120 + 120 |
| AoC | Schwer | sicher | 0 / 0,0 | 0 | 0 / 0 + 0 | 5 / 150 + 150 |
| AoC | Schwer | Angriff | 500 / 50,0 | 2 | 2 / 60 + 60 | 5 / 150 + 150 |

Die Aufstiegskosten betragen in allen zwölf Läufen genau 1.200 Nahrung, 625 Gold und 625 Eisen. Aufwertungen kommen in diesem Aufbau nicht vor. Die eigene Stadt behält in allen Läufen 4.000 TP; alle sechs Angreifer fallen, Bürger sterben nicht.

### Abgleich mit dem Rust-Kontrollversuch

Am ersten Takt stimmen die Messwerte mit `tests/bot-budget.test.js` überein: Die sichere Stadt kauft sofort den Aufstieg und hat danach 0 Nahrung, 0 Gold und 0 Eisen. Die bedrohte Stadt kauft zuerst zwei Phalanx-Rekruten (je 30 Nahrung und 30 Eisen) und behält 1.140 Nahrung, 625 Gold und 565 Eisen. Im längeren Verlauf kommen 60 bis 150 Nahrung und Eisen für Ersatzsoldaten hinzu; dadurch verschiebt sich der Aufstieg gegenüber dem Einzelakt-Kontrollversuch um 44 bis 53 Spielsekunden. Die Ausbauaufträge nach dem Aufstieg sind mit 3, 4 und 5 in beiden Szenen gleich.

Die Entscheidung über Rücklage, Mindestbesatzung und Verteidigungsvorrang stammt aus den Rust-Funktionen in [defence.rs](../crates/earth-sim/src/defence.rs) (`defend_first`, `reserve_epoch`, `guard_ready`, `reserve_covers`); die übrige Aktionsauswahl liegt weiterhin in [src/bot.js](../src/bot.js). Ein getrennter vollständiger Rust-Gegner existiert nicht, daher sind hier keine Abweichungen zu einer solchen Implementierung messbar. Die Angreifer sind ein Skript ohne AoC-Computerbonus; deshalb sind die Werte in EE und AoC identisch. Der Vergleich mit dem ursprünglichen Computergegner der Gold Edition steht weiterhin aus; die veröffentlichten Zahlen sind ausschließlich eigene Projektmessungen.

```sh
npm run build:kernel
node tools/bench-budget.mjs docs/bench/budget-safety.json
node --test tests/bot-budget.test.js tests/bot-budget-measurement.test.js
```

## Vergleich gegen 0905b56

Der Rust-Lauf übernimmt den vollständigen Spielzustand bei Schritt null aus `0905b56`. Die zwölf Startprüfsummen sind paarweise gleich. Die erste Forschungsbestellung wird jetzt getrennt von Ersatztruppen, Aufwertungen und Aufstiegen gemessen. Mit den bisherigen JavaScript-Entscheidungen aus `c969c48` sind alle zwölf Berichte einschließlich Befehlsfolgen und Endprüfsummen identisch.

Die zwölf Vergleichspaare nutzen die [Flusskarte und denselben Versuchsaufbau](arbeitsverteilung.md). Der Test erfasst den tatsächlichen Abzug je angenommenem Auftrag vor der nächsten Lieferung. Jede gefallene Militäreinheit zählt für genau einen späteren Ersatzkauf, auch über Minutengrenzen hinweg. Sonstige Rekrutierungen zählen zum Ausbau. Die Einteilung beschreibt die Ausgaben unabhängig von der taktischen Absicht. Die Beträge enthalten auch noch laufende Aufträge und sind Bruttowerte.

In allen vier leichten Partien erreichte eine Seite Epoche 5. Der Mittelwert des ersten Aufstiegs in diese Epoche sank von 603,25 auf 563,25 Spielsekunden. In normaler Aufstellung ging es 151 und 247 Sekunden schneller, nach dem Tausch 56 und 182 Sekunden langsamer. Im ersten Grundspielduell wechselte der Sieger. Die Endzeiten auf Mittel und Schwer blieben gleich. Diese Partien endeten vor dem zweiten Aufstieg.

Die KI kaufte 42 Ersatzsoldaten weniger und sparte damit insgesamt je 1.260 Nahrung und Eisen. Das Holz am Spielende sank in Summe um 500. Im getauschten leichten AoC-Duell blieben dem Sieger allerdings 2.135 statt 1.385 Holz. Der Anteil der Zeit ohne Nahrung stieg leicht von 3,91 auf 3,98 Prozent. Eine frühere Sparvariante mit nur 40 Prozent Mindeststärke erreichte in drei Partien das Zeitlimit. Sie wurde verworfen.

Die Endspalten beziehen sich auf die gesamte Partie. In der zweiten Tabelle stehen Endschritt und Siegerplatz in Klammern sowie die Schritte der Aufstiege für Platz 2 / Platz 4. Zehn Schritte entsprechen einer Spielsekunde.

| Messwert | 120 s alt | 120 s neu | Ende alt | Ende neu |
|---|---:|---:|---:|---:|
| Gefallene Soldaten | 323 | 324 | 1077 | 1035 |
| Forschung (Aufträge / Nahrung / Holz / Stein / Gold / Eisen) | 24 / 2400 / 2400 / 0 / 0 / 0 | 24 / 2400 / 2400 / 0 / 0 / 0 | 24 / 2400 / 2400 / 0 / 0 / 0 | 24 / 2400 / 2400 / 0 / 0 / 0 |
| Ausbau (Aufträge / Nahrung / Eisen / Gold) | 193 / 5790 / 5790 / 0 | 193 / 5790 / 5790 / 0 | 196 / 5880 / 5880 / 0 | 196 / 5880 / 5880 / 0 |
| Ersatz (Aufträge / Nahrung / Eisen / Gold) | 233 / 6990 / 6990 / 0 | 233 / 6990 / 6990 / 0 | 961 / 28830 / 28830 / 0 | 919 / 27570 / 27570 / 0 |
| Aufwertung (Aufträge / Nahrung / Eisen / Gold) | 16 / 880 / 880 / 0 | 16 / 880 / 880 / 0 | 16 / 880 / 880 / 0 | 16 / 880 / 880 / 0 |
| Aufstieg (Aufträge / Nahrung / Eisen / Gold) | 24 / 24000 / 12000 / 12000 | 24 / 24000 / 12000 / 12000 | 28 / 28800 / 14500 / 14500 | 28 / 28800 / 14500 / 14500 |
| Spielerschritte | 28800 | 28800 | 83096 | 83054 |
| Ablieferungen | 3869 | 3869 | 11683 | 11555 |
| Nahrung leer | 6.91 % | 6.91 % | 3.91 % | 3.98 % |
| Nahrung unter 50 | 35.53 % | 35.53 % | 35.95 % | 36.33 % |
| Baustellenschritte | 7560 | 7560 | 11013 | 10976 |
| Auslastung Zentrum | 37.14 % | 37.14 % | 15.46 % | 15.52 % |
| Auslastung Kasernen | 46.59 % | 46.59 % | 32.24 % | 30.78 % |
| Arbeit Nahrung | 45.96 % | 45.96 % | 45.01 % | 44.96 % |
| Arbeit Holz | 13.20 % | 13.20 % | 16.57 % | 16.34 % |
| Arbeit Eisen | 26.18 % | 26.18 % | 26.16 % | 25.99 % |
| Arbeit Gold | 8.46 % | 8.46 % | 9.06 % | 9.48 % |
| Arbeit Bau | 5.85 % | 5.85 % | 2.97 % | 2.99 % |
| Leerlauf | 0.34 % | 0.34 % | 0.23 % | 0.24 % |
| Sammelbefehle | 275 | 275 | 602 | 629 |
| Vorräte Nahrung / Holz / Eisen / Gold | 3700 / 2540 / 3570 / 3110 | 3700 / 2540 / 3570 / 3110 | 8070 / 9150 / 7830 / 7310 | 8920 / 8650 / 8330 / 7670 |

| Profil | Stufe | Tausch | Ende alt | Ende neu | Epochen alt | Epochen neu |
|---|---|---|---|---|---|---|
| EE | easy | nein | 6237 (4) | 4902 (2) | 370 / 370, 6150 | 370, 4640 / 370 |
| EE | easy | ja | 6305 (4) | 7137 (4) | 370 / 370, 5790 | 370 / 370, 6350 |
| EE | medium | nein | 1960 (2) | 1960 (2) | 370 / 370 | 370 / 370 |
| EE | medium | ja | 1994 (4) | 1994 (4) | 370 / 370 | 370 / 370 |
| EE | hard | nein | 1592 (2) | 1592 (2) | 370 / 370 | 370 / 370 |
| EE | hard | ja | 1685 (4) | 1685 (4) | 370 / 370 | 370 / 370 |
| AoC | easy | nein | 7460 (2) | 6124 (2) | 370, 6670 / 370 | 370, 4200 / 370 |
| AoC | easy | ja | 6861 (4) | 8679 (4) | 370 / 370, 5520 | 370 / 370, 7340 |
| AoC | medium | nein | 1960 (2) | 1960 (2) | 370 / 370 | 370 / 370 |
| AoC | medium | ja | 1994 (4) | 1994 (4) | 370 / 370 | 370 / 370 |
| AoC | hard | nein | 1869 (2) | 1869 (2) | 370 / 370 | 370 / 370 |
| AoC | hard | ja | 1631 (2) | 1631 (2) | 370 / 370 | 370 / 370 |

## Reproduktion

```bash
base=$(mktemp -d)
npm run build:kernel
git archive 0905b56 src web tools package.json | tar -x -C "$base"
cp tools/bench-workforce.mjs "$base/tools/"
node "$base/tools/bench-workforce.mjs" build/ai/budget-before.json
node tools/bench-workforce.mjs build/ai/budget-after.json build/ai/budget-before.json
node tools/compare-workforce.mjs build/ai/budget-{before,after}.json
```
