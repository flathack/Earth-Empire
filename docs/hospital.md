# Hospital in Flusswacht

Ab Epoche III können Bürger in beiden Profilen ein Hospital frei platzieren. Die Vorschau und der Server prüfen den gleichen Baukreis von 2 m. Das eigene Modell besteht aus drei Teilen mit zwei Liegen, Ziegeldach und Kräutertöpfen. Die äußerste Dachecke liegt 1,967 m vom Mittelpunkt entfernt.

![Hospital in Epoche V mit aktiver Heilung und drei verfügbaren Forschungsaufträgen](bilder/hospital.jpg)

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

## Prüfung

- `npm run build:kernel` und `node --test tests/medicine.test.js` prüfen alle 18 Käufe in beiden Profilen, Laden einen Takt vor Abschluss, Replay, Grenzen, Zerstörung, fremde Sicht und Altstände. Im Bürgerduell sinken die gegnerischen TP in Epoche III um 15, in IV um 24 und beim AoC-Start XV um 63. Der Weg pro freiem Schritt steigt von 0,36 auf 0,432 m. Ein verletzter Bürger mit 13 von 65 TP hat nach der ersten Stufe 15 von 75 TP.
- `cargo build --locked -p earth-server --bin earth-web` und `EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/ward-restart.mjs` prüfen einen vollständigen Prozessneustart während Heilkunde I und die Replay-Prüfsumme. Die freie Position (−10,125 m / 8,25 m) bleibt erhalten.
- `docker compose up --wait --build -d` und `GPU=1 node tests/hospital.mjs` prüfen EE auf Deutsch und AoC auf Englisch in Chromium mit Vulkan. In Epoche V zeigte das fertige Gebäude 1.500 TP, 13 m Sicht und 3 TP/s bei 3 m. Hygiene I kostete einmalig 300 Nahrung und 150 Gold. Das Limit stieg von 200 auf 205 und blieb nach dem Neuladen erhalten. Beide Ansichten erreichten rund 60 Bilder/s über je 90 Bildintervalle bei 1280 × 800 auf Linux mit GeForce RTX 5070 Ti. Das ist eine kurze Messung im Startdorf.
- `node tools/check-progression.mjs --local` und `node tools/check-research.mjs` prüfen mit privaten Exporten Epochen, Preise, Dauer, Voraussetzungen, Angriffszuwächse, Heilwerte, Radien und Bevölkerungsboni. Der [Archivvergleich](regelkatalog.md) bestätigt die Zielfamilie des Hospitals in beiden Profilen.

## Offene Vergleiche

Die zwei Zielgruppen der TP-Forschung sind in den Tabellen getrennt. Für die Berechnung der TP-Zuwächse, die Kombination der Bewegungsboni, die Dauer zwischen Heilimpulsen und die Wirkung auf Verbündete fehlen kontrollierte Referenzpartien. Die pauschalen 10 TP sind vorläufig. Die älteren Messreihen zur Gebäudeforschung enthalten keine Hospitalproben.

Die Erweiterung ordnet dem Hospital in Epoche XV zusätzlich eine Forschung zur Weltraumreparatur zu. Der lokale Prüfer erwartet diesen Eintrag ausschließlich in AoC. Die Wirkung bleibt bei [#83](https://github.com/flathack/Earth-Empire/issues/83) offen.
