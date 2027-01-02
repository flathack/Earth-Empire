# Hospital in Flusswacht

Ab Epoche III können Bürger in beiden Profilen ein Hospital frei platzieren. Die Vorschau und der Server prüfen den gleichen Baukreis von 2 m. Das eigene Modell besteht aus drei Teilen mit zwei Liegen, Ziegeldach und Kräutertöpfen. Die äußerste Dachecke liegt 1,967 m vom Mittelpunkt entfernt.

![Hospital in Epoche V mit aktiver Heilung und drei verfügbaren Forschungsaufträgen](bilder/hospital.jpg)

Auf der Kugel gelten dieselben Preise und Forschungsreihen, siehe [Planeten](planeten.md).

## Regeln für neue Partien

Der Abgleich mit den lokalen Tabellen beider Profile bestätigt Objekt 62, Bau ab Epoche III, 250 Holz, 100 Stein und 1.000 Grund-TP. Der Bau benötigt 220 Arbeitstakte. Universitätsboni für Gebäude gelten auch hier. Die [Rust-Regeln](../crates/earth-sim/src/medicine.rs) enthalten die Preise aller 18 gemeinsamen Stufen. Die Zeitumrechnung im Szenario verwendet 500 Rohzeiteinheiten pro Takt.

| Reihe | Epochen | Takte je Stufe | Wirkung im Spiel |
|---|---|---:|---|
| Widerstandskraft / Resilience | III, V, VII, IX, XI, XIII | 60 | Bürger erhalten je 10 TP und nacheinander 3, 2, 2, 3, 3 und 3 Angriffspunkte. Die verbleibende Lebensfraktion wird aufgerundet. |
| Heilkunde / Patient care | IV, VII, IX, XII | 100 | Anfangs 2 TP/s bei 2 m. Danach 3, 4, 5 und 7 TP/s in Radien von 3, 5, 7 und 9 m. |
| Ausdauer / Endurance | V, VIII, X, XIV | 50 | Je 5 % des Grundtempos zusätzlich. |
| Hygiene / Sanitation | V, VIII, XI, XIV | 60 | Je 5 Plätze zusätzlich zum eigenen Anteil am Weltlimit. |

Vollendete Hospitäler heilen eigene verletzte Landtruppen alle zehn Takte einmal, auch am Rand des Kreises. Überlappungen bringen keinen zweiten Impuls. Passagiere erhalten Verbesserungen der maximalen TP an Bord, dort aber keine Heilung. Zerstörung beendet die laufende Forschung und die lokale Heilung. Bereits erworbene Verbesserungen bleiben erhalten. Hunde sind nur als Testfall für Lebenspunkte und Heilung vorhanden. Eine reguläre Hundeausbildung fehlt.

Bei spätem Start sind Stufen aus früheren Epochen abgeschlossen. Ein Spielstand ohne `medicine` behält seine Regeln. Neue Spiele setzen `medicine: 1`. Das Laden prüft Version, Forschungsort, Voraussetzungen, Restzeit und maximale Bürger-TP auch im Ausgangszustand des Replays.

### Weltraumhafen-Reparatur in AoC

Die Erweiterung ergänzt das Hospital in Epoche XV um die Forschung `spaceDockRepair` („Weltraumhafen-Reparatur“ / „Space Dock Repair“). Sie kostet 250 Gold und 250 Eisen und belegt 50 Takte. Der Rust-Kern liefert Epoche, Preis, Dauer und Wirksamkeit für den Live-Katalog und das [Weltraummodell](weltraum.md); `space_dock_repair_enabled` begrenzt sie auf AoC ab Epoche XV. EE lehnt die Forschung ab; Spielstände mit unzulässigem Forschungsstand, falscher Restzeit oder einer Stufe vor Epoche XV werden zurückgewiesen. Nach Abschluss zeigt die Hospitalauswahl zusätzlich „Weltraumreparatur · +8 TP/s · 11 m“ statt der Basiswerte 4 TP/s und 8 m. Sichtbare Raumhäfen und Raumfahrzeuge sind noch nicht an die Live-Simulation angebunden; die Stufe bereitet diesen Schritt vor und wird bereits in Spielständen, Wiederholungen und nach einem Serverneustart erhalten.

![AoC-Hospital in Epoche XV nach der Forschung Weltraumhafen-Reparatur](bilder/hospital-weltraum.jpg)

## Prüfung

- `npm run build:kernel` und `node --test tests/medicine.test.js` prüfen alle 18 Käufe in beiden Profilen, Laden einen Takt vor Abschluss, Replay, Grenzen, Zerstörung, fremde Sicht und Altstände. Im Bürgerduell sinken die gegnerischen TP in Epoche III um 15, in IV um 24 und beim AoC-Start XV um 63. Der Weg pro freiem Schritt steigt von 0,36 auf 0,432 m. Ein verletzter Bürger mit 13 von 65 TP hat nach der ersten Stufe 15 von 75 TP.
- `cargo build --locked -p earth-server --bin earth-web` und `EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/ward-restart.mjs` prüfen einen vollständigen Prozessneustart während Heilkunde I und die Replay-Prüfsumme. Die freie Position (−10,125 m / 8,25 m) bleibt erhalten.
- `docker compose up --wait --build -d` und `GPU=1 node tests/hospital.mjs` prüfen EE auf Deutsch und AoC auf Englisch in Chromium mit Vulkan. In Epoche V zeigte das fertige Gebäude 1.500 TP, 13 m Sicht und 3 TP/s bei 3 m. Hygiene I kostete einmalig 300 Nahrung und 150 Gold. Das Limit stieg von 200 auf 205 und blieb nach dem Neuladen erhalten. Beide Ansichten erreichten rund 60 Bilder/s über je 90 Bildintervalle bei 1280 × 800 auf Linux mit GeForce RTX 5070 Ti. Das ist eine kurze Messung im Startdorf.
- `node tools/check-progression.mjs --local` und `node tools/check-research.mjs` prüfen mit privaten Exporten Epochen, Preise, Dauer, Voraussetzungen, Angriffszuwächse, Heilwerte, Radien und Bevölkerungsboni. Der [Archivvergleich](regelkatalog.md) bestätigt die Zielfamilie des Hospitals in beiden Profilen. Für AoC prüft `check-research.mjs` den zusätzlichen Eintrag `Space Dock Repair` gegen die Live-Werte.
- `node --test tests/medicine.test.js` prüft zusätzlich den Kauf von `spaceDockRepair`, Preisabzug, Laden und Replay sowie die Ablehnung in EE, vor Epoche XV und in gefälschten Spielständen. `EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/ward-restart.mjs` bestätigt die Unterbrechung durch einen Serverneustart. `LITE=1 node tests/space-hospital.mjs` prüft die Bedienung in Deutsch und Englisch im Browser (je 22 s Bauzeit; Preis und Wiederbeitritt mit Chromium 151 auf RTX 5070 Ti bei 1280 × 800 geprüft).

## Heilung im Rust-Kern

Pro Sekunde übergibt der Server dem [Rust-Kern](../crates/earth-sim/src/care.rs) die aktiven Hospitäler und verletzten Landeinheiten. Rust sortiert die Gebäude nach Besitzer und X-Koordinate, grenzt die Suche binär ein und prüft dann den exakten Kreis. Die Reihenfolge der Weltobjekte und ihre freien Positionen bleiben erhalten. Nach dem ersten Treffer endet die Suche für diese Einheit.

- `node --test tests/medicine.test.js` prüft einen Spielstand einen Takt vor der Heilung genau auf der gemeinsamen Kreisgrenze zweier Hospitäler. In beiden Profilen ergeben sich 10, 13 und 16 TP sowie gleiche Prüfsummen nach Laden und Replay. Ein weiterer Test wechselt bei acht Spielern von 8 auf 8.192 Patienten und zurück.
- `GPU=1 node tests/care.mjs` öffnet zwei Browserprofile auf demselben Docker-Server. Drei Bürger bauen ein Hospital, ein gegnerischer Bürger verletzt den vierten und zieht sich zurück. Der Test vergleicht den vom Server gemeldeten TP-Zuwachs mit der Zahl der vergangenen Heilimpulse. In beiden Profilen stiegen die TP nach dem Rückzug in zwei Impulsen von 54 auf 60. Der Test lief auf der RTX 5070 Ti. Unter Software-Rendering kam ein Befehl zu spät an.
- `node tools/bench-care.mjs` vergleicht die bisherige Einzelsuche und Rust/WASM für identische Momentaufnahmen. Die CI prüft die TP jeder Einheit. In den Zeiten sind die Übertragung zum WASM-Kern und das Zurückschreiben enthalten. Grafik, Netzwerk und übrige Simulation laufen dabei nicht.

| Spieler | Verwundete | Hospitäler | Geheilt | Bisher in ms | Rust/WASM in ms |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 32 | 2 | 3 | 0,003 | 0,007 |
| 8 | 2.048 | 8 | 50 | 0,106 | 0,074 |
| 8 | 2.048 | 128 | 876 | 0,597 | 0,100 |

Median aus 101 Impulsen nach 30 Aufwärmläufen, Ryzen 7 7800X3D, Node 26.8.1. Bei wenigen Hospitälern kann die Datenübergabe mehr Zeit kosten als die Suche einspart. In einer zweiten Messreihe mit acht Gebäuden lagen die Zeiten bei 0,057 und 0,066 ms. Bei 128 Gebäuden blieb der Vorteil in beiden Messreihen erhalten.

## Alle 18 Stufen in einer Partie

Der [Durchlauf von III bis XIV](../tests/hospital-progression.test.js) startet in EE und AoC mit der jeweiligen Zivilisationsvorlage 3. Für die elf Epochenwechsel erhält der erste Spieler vorab 22 Kasernen insgesamt, 30.000 Nahrung sowie je 20.000 Gold und Eisen. Ein verletzter Hund mit 12 von 40 TP gehört zum Testaufbau. Er ist weiterhin keine ausbildbare Einheit. Die Partie beginnt vor dem Hospitalbau. Alle Forschungen werden in ihrer ersten verfügbaren Epoche beauftragt. Die Prüfung umfasst die letzte Wartephase vor jedem Abschluss, das Laden und die Prüfsumme nach dem Replay.

| Messung | Ergebnis in beiden Profilen |
| --- | --- |
| Bürger nach Widerstandskraft VI mit TP-Bonus | 163 maximale TP, auch bei Neuausbildung |
| Ein Treffer nach Widerstandskraft I bis VI mit Angriffsbonus | 30, 39, 48, 60, 69 und 81 TP Schaden |
| Hund nach sechs Stufen | 100 maximale TP, verbleibende TP bei jedem Schritt anteilig aufgerundet |
| Heilung des Hundes nach Heilkunde I bis IV | 3, 4, 5 und 7 TP am jeweiligen Rand, 0 TP einen Millimeter weiter |
| Bürger nach Ausdauer IV | 0,432 m pro Takt |
| Hygiene I bis IV mit Bevölkerungsbonus | 235, 240, 245 und 250 Plätze |

Schadens-, Bewegungs- und Heilproben laufen auf Kopien der Partie. Der gegnerische Bürger erhält dort für die Schadensmessung 200 TP, damit auch der stärkste Treffer vollständig messbar ist. Für das Replay zählen nur die Befehle der Hauptpartie. Die Ergebnisse beschreiben die Projektregeln. Insbesondere der TP-Zuwachs beim Hund ist vorläufig.

Nach `npm run build:kernel` mit `node --test tests/hospital-progression.test.js tests/medicine.test.js` wiederholen. Der separate [Zwei-Client-Test](../tests/care.mjs) am lokalen Rust-Gateway ergab am 30.12.2026 in Chromium auf der RTX 4090 bei beiden Profilen 51 → 60 Bürger-TP über drei Impulse.

## Offene Vergleiche

Der lokale Prüfer vergleicht die Zielgruppen und Koeffizienten jeder Stufe in beiden Profilen. Für Widerstandskraft V steht im zweiten Wertefeld bei Bürgern 1,00 und bei Hunden 1,29. Bei den übrigen fünf Stufen stimmen die beiden Felder je Stufe überein. Für die Berechnung der TP-Zuwächse, die Kombination der Bewegungsboni, die Dauer zwischen Heilimpulsen und die Wirkung auf Verbündete fehlen kontrollierte Referenzpartien. Die pauschalen 10 TP sind vorläufig. Die älteren Messreihen zur Gebäudeforschung enthalten keine Hospitalproben.

Die Erweiterung ordnet dem Hospital in Epoche XV zusätzlich die Forschung Weltraumhafen-Reparatur zu. Der lokale Prüfer bestätigt für AoC die Hospitalzuordnung, 250 Gold, 250 Eisen und den Zeitrohwert 25.000 (ID 1383). Der Live-Katalog verwendet dafür 50 Takte. Im [Orbit-Modell](weltraum.md) steigt die Reparaturleistung von 4 TP/s in 8 m auf 8 TP/s in 11 m. Die tatsächliche Dauer und die Wirkung auf Raumfahrzeuge sind noch gegen die Gold Edition zu messen; die sichtbare Live-Integration von Weltraumkarten und Raumhäfen bleibt bei [#83](https://github.com/flathack/Dawn-to-Orbit/issues/83) offen.
