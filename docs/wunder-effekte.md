# Weltwunder bauen und verteidigen

Wähle in einer neuen Partie einen oder mehrere Bürger aus. Öffne unten **Weltwunder**, prüfe Kosten und Wirkung und klicke nach der Auswahl auf freien Boden. Die Baustelle folgt dem Klick ohne Raster. Die Freigabe erfolgt ab der Kupferzeit, frühestens eine Epoche nach dem Start. Ab dem Nanozeitalter ist sie sofort möglich.

![Auswahl mit Kosten und Wirkung](bilder/wunder/auswahl.jpg)

In der Lobby kannst du den Wundersieg ausschalten oder ein Ziel von einem bis sechs Wundern für 1, 3, 5 oder 10 Minuten festlegen. Das Ausschalten lässt Bau und Wirkungen aktiv. Nur fertige Wunder zählen, auch mehrere identische. Gegenseitig verbündete Spieler können das Ziel gemeinsam halten. Ein neues Bündnis startet die Uhr neu. Unterschreitet das Team die Zielzahl, verliert es die bisherige Haltezeit. Eine gleichzeitige Eroberung hat Vorrang. Alle sehen den Countdown, verborgene Baustellen bleiben privat.

[Turm zu Babel im Bau](bilder/wunder/bau.jpg) · [Bibliothek und laufender Countdown](bilder/wunder/alexandria.jpg)

## Wirkungen

Grundlage sind das lokal bereitgestellte Grundspielhandbuch, Kapitel XII, S. 157 und 159–161, sowie die [Recherche](recherche/README.md). Der [Rust-Kern](../crates/earth-sim/src/wonder_effects.rs) berechnet die Zahlenwerte. Die [Anbindung](../web/wonder-effects.js) berücksichtigt ausschließlich fertige, lebende Wunder in Partien mit `wonders:1`. Baustellen und Erinnerungen aus dem Kriegsnebel lösen keine Wirkung aus.

Die Zahlen in der folgenden Tabelle sind vorläufige Spielwerte für EE und AoC. Das Handbuch beschreibt die Wirkungsrichtung. Ein Abgleich der Radien, Höchstwerte, Heilraten und Rundung mit laufenden Vergleichspartien steht aus.

| Wunder | Umsetzung |
| --- | --- |
| Turm zu Babel | Nach einer erfolgreichen Bekehrung eines Soldaten können bis zu zwei weitere Soldaten im Radius von drei Metern um das Ziel folgen. Bei gleicher Entfernung entscheidet die kleinere Objekt-ID. Reichweite des Priesters, Feindschaft, Universitätsschutz und freie Plätze werden für jeden Kandidaten erneut geprüft. |
| Ischtar-Tor | Eigene Mauern, Tore und Türme erhalten 50 Prozent mehr maximale Trefferpunkte, im Turniermodus 100 Prozent. Die verbleibende Gesundheit wächst proportional. Fällt das letzte Tor, wird sie auf die ursprüngliche Skala zurückgerechnet. Mehrfaches Aktivieren heilt keine Schäden. Der Effekt erfordert vorhandene Befestigungen. |
| Zeustempel | Alle zehn Simulationsschritte erhalten eigene lebende Bürger, Soldaten, Priester, Propheten, Boote und Passagiere je einen Trefferpunkt bis zum Maximum. |
| Bibliothek von Alexandria | Alle fertigen feindlichen Gebäude einschließlich Wunder und Befestigungen sind als öffentliche Kontakte sichtbar. Der Effekt erteilt keine Sicht auf benachbarte Einheiten oder private Aufträge. |
| Leuchtturm von Pharos | Jeder Leuchtturm erfasst Gewässer und dortige Kontakte in 36 Metern Umkreis. Ladung und Aufträge bleiben privat. |
| Kolosseum | Pro gegnerischem Spieler ohne Kolosseum wandern fünf Prozent seiner ursprünglichen Grundkapazität zum Besitzer, abgerundet auf mindestens einen Platz. Zwei Besitzer gleichen einander paarweise aus. Gegenseitig Verbündete, Zuschauer, ausgeschiedene Plätze mit Aufgabe und geschlossene Plätze zahlen nichts. Bereits vorhandene Truppen bleiben bei einer sinkenden Grenze bestehen. |

Zusätzliche Exemplare erhöhen die Stärke nicht. Die zuletzt wirksame Kopie muss zerstört sein, damit der Bonus entfällt. Bei Pharos zählt die räumliche Abdeckung jedes Standorts. Bereits abgeschlossene Heilungen und Bekehrungen bleiben erhalten.

Die Tests in [wonder-effects.test.js](../tests/wonder-effects.test.js) behandeln beide Regelprofile, Konkurrenz und Mehrfachbau, das Entfernen der letzten Kopie, Entfernungsschwellen und die Kapazitätsgrenze während der Bekehrung. Die Rust-Tests prüfen außerdem alle 256 Verteilungen des Kolosseums auf acht Plätze und die Schadensrundung beim Wechsel des Ischtar-Bonus.

## Nachweise und Grenzen

Das Handbuch beschreibt auf S. 157–158 die Siegbedingung und steigende Kosten. Der [Datenvergleich](../tools/check-research.mjs) prüft in beiden Editionen die lokalen Bau-, Kampf- und Gruppentabellen. Alle sechs Wunder gehören zur Gruppe 132 und erhalten keine gewöhnlichen Gebäude- und Sichtboni. Sie haben 3.500 TP und kosten je 500 Holz und Stein sowie 500 Gold oder Eisen. Der Bau benötigt im Spiel 1.800 Arbeitsschritte. Die genaue Preisstaffel je Epoche, Baugrenzen, Bauzeit und Effektwerte müssen noch in Vergleichspartien gemessen werden (#172). Das Ischtar-Tor wirkt bisher auf Testobjekte. Der freie Bau von Befestigungen folgt in #173.

[Simulationstests](../tests/wonders.test.js) prüfen Kosten, Abbruch, Überlappung, Bündniswechsel, Zerstörung vor Ablauf und die Prüfsummen von Spielstand und Replay. [Der Browserlauf](../tests/wonders.mjs) verwendet zwei Chromium-Clients auf demselben Docker-Server. Mit `PROFILE=EE node tests/wonders.mjs` entsteht die Bibliothek, mit `PROFILE=AoC node tests/wonders.mjs` der Turm. Die Uhr läuft nach dem Neuladen bis Schritt 600 weiter. Bei der Bibliothek sieht der Bauherr die feindliche Stadt und keine dort versteckten Bürger. Die kleine Szene erreichte bei 1280 × 800 in Chromium 151 mit Vulkan auf einem Ryzen 7 7800X3D mit RTX 5070 Ti 60 Browser-Bildcallbacks pro Sekunde. Für große Karten ist die Messung nicht aussagekräftig.
