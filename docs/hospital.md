# Hospital in Flusswacht

Ab Epoche III können Bürger in beiden Profilen ein Hospital frei platzieren. Die Vorschau und der Server prüfen den gleichen Baukreis von 2 m. Das eigene Modell besteht aus drei Teilen mit zwei Liegen, Ziegeldach und Kräutertöpfen. Die äußerste Dachecke liegt 1,967 m vom Mittelpunkt entfernt.

![Hospital in Epoche V mit aktiver Heilung und drei verfügbaren Forschungsaufträgen](bilder/hospital.jpg)

## Regeln für neue Partien

Die [Forschungsmatrix](recherche/forschung.md) belegt die vier Reihen, ihre Epochen im Grundspiel und fünf Plätze pro Bevölkerungsstufe. Die Übertragung auf AoC, Bau ab Epoche III, Preise, Zeiten und übrigen Zahlen sind vorläufige Spielwerte. Das Hospital kostet 150 Holz und 50 Stein, hat 900 Grund-TP und braucht 100 Arbeitstakte. Universitätsboni für Gebäude gelten auch hier. Jede Stufe dauert 60 Takte und kostet 50 Nahrung plus je Stufennummer weitere 25 Nahrung und 25 Gold.

| Reihe | Epochen | Wirkung im Spiel |
|---|---|---|
| Widerstandskraft / Resilience | III, V, VII, IX, XI, XIII | Pro Stufe 10 TP und 1 Angriff zusätzlich für Bürger. Die verbleibende Lebensfraktion wird aufgerundet. |
| Heilkunde / Patient care | IV, VII, IX, XII | Von 2 TP/s bei 5 m auf 6 TP/s bei 9 m in vier gleichen Schritten. |
| Ausdauer / Endurance | V, VIII, X, XIV | Pro Stufe 5 % des Grundtempos zusätzlich. |
| Hygiene / Sanitation | V, VIII, XI, XIV | Je 5 Plätze zusätzlich zum eigenen Anteil am Weltlimit. |

Vollendete Hospitäler heilen eigene verletzte Landtruppen alle zehn Takte einmal, auch am Rand des Kreises. Überlappungen bringen keinen zweiten Impuls. Passagiere erhalten Verbesserungen der maximalen TP an Bord, dort aber keine Heilung. Zerstörung beendet die laufende Forschung und die lokale Heilung. Bereits erworbene Verbesserungen bleiben erhalten. Hunde sind nur als Testfall für Lebenspunkte und Heilung vorhanden. Eine reguläre Hundeausbildung fehlt.

Bei spätem Start sind Stufen aus früheren Epochen abgeschlossen. Ein Spielstand ohne `medicine` behält seine Regeln. Neue Spiele setzen `medicine: 1`. Das Laden prüft Version, Forschungsort, Voraussetzungen, Restzeit und maximale Bürger-TP auch im Ausgangszustand des Replays.

## Prüfung

- `npm run build:kernel` und `node --test tests/medicine.test.js` prüfen alle 18 Käufe in beiden Profilen, Laden einen Takt vor Abschluss, Replay, Grenzen, Zerstörung, fremde Sicht und Altstände. Im Bürgerduell sinken die gegnerischen TP in Epoche III um 15, in IV um 18 und beim AoC-Start XV um 33. Der Weg pro freiem Schritt steigt von 0,36 auf 0,432 m. Ein verletzter Bürger mit 13 von 65 TP hat nach der ersten Stufe 15 von 75 TP.
- `cargo build --locked -p earth-server --bin earth-web` und `EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/ward-restart.mjs` prüfen einen vollständigen Prozessneustart während Heilkunde I und die Replay-Prüfsumme. Die freie Position (−10,125 m / 8,25 m) bleibt erhalten.
- `docker compose up --wait --build -d` und `GPU=1 node tests/hospital.mjs` prüfen EE auf Deutsch und AoC auf Englisch in Chromium mit Vulkan. In Epoche V zeigte das fertige Gebäude 1.350 TP, 13 m Sicht und 3 TP/s bei 6 m. Hygiene I kostete einmalig 75 Nahrung und 25 Gold. Das Limit stieg von 200 auf 205 und blieb nach dem Neuladen erhalten. Beide Ansichten erreichten 60 Bilder/s über je 90 Bildintervalle bei 1280 × 800 auf Linux mit Ryzen 9 9900X3D und GeForce RTX 4090. Das ist eine kurze Messung im Startdorf.
- `node tools/check-progression.mjs` ordnet 18 von 18 Stufen zu. Mit privaten Exporten prüfen `node tools/check-progression.mjs --local` und `node tools/check-research.mjs` die Stufen und Verbindungen. Der zweite Befehl zählt je Profil Übereinstimmungen bei Kosten samt Dauer, Plätzen und Radien sowie unterschiedliche TP-Ziele und vergleicht den Bau. Hier fehlten die lokalen Tabellen. Die Prüfung dieses Vergleichs mit künstlichen Daten ersetzt keine Referenzpartien. Die Originalkennung, Zielgruppen, Heilintervalle, Kombinationen der Boni und Wirkungen auf Verbündete bleiben offen.
