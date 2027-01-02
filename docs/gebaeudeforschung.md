# Gebäudeforschung an der Universität

Die Universität kostet ab der Kupferzeit 175 Holz und 50 Stein. Zusätzlich zum [Handelsrecht](tribut.md) stehen zwei Forschungsreihen zur Verfügung. Jede Stufe setzt die vorherige derselben Reihe voraus. Bei einem neuen Spiel sind die Stufen vor der gewählten Startepoche bereits abgeschlossen. Beim Laden zählt die gespeicherte Forschung.

| Epoche | Technik | Holz | Eisen | Stein | Zeit in Flusswacht | Wirkung |
|---|---|---:|---:|---:|---:|---|
| 3 | Öllampe | 100 | 50 | – | 5 s | +1 Sicht |
| 6 | Blendlaterne | 100 | 75 | – | 5 s | +1 Sicht |
| 9 | Gaslampe | 150 | 100 | – | 5 s | +1 Sicht |
| 4 | Flaschenzug | 300 | – | 200 | 8 s | +50 % der Basis-LP |
| 8 | Beton | 325 | – | 225 | 8 s | +50 % der Basis-LP |
| 12 | Bauvorschriften | 350 | – | 250 | 8 s | +50 % der Basis-LP |

## Sicht im Spiel

Bei einem eigenen fertigen Gebäude zeigt das Infofeld die aktuelle Reichweite. In neuen Partien auf [Großkarten](grosskarten.md) zeigt der goldene Kreis auf der Minikarte die Reichweite des Gebäudes in Metern. Bei Zellsicht umrandet die Linie die aufgedeckten Zellen. Sie erscheint bereits auf einer aktiven Baustelle. Verbündete sehen die zusätzlich aufgedeckten Zellen. Ihre eigenen Gebäude behalten ihre jeweiligen Werte. Die [Aufnahme vor der Öllampe](bilder/universitaet/EE-before.jpg) zeigt die Universität mit Sichtweite 12. Nach der Forschung beträgt sie 13.

![Frühere Kreisanzeige nach Forschung in der Kupferzeit](bilder/universitaet/EE-after.jpg)

## Messung der Sichtgrenze im Rust-Kern

Server, Zielprüfung und Minikarte verwenden denselben Radius in Metern und dieselbe Projektion auf 100 × 100 Zellen. Der Abstand zählt von der Zelle des Gebäudemittelpunkts zur Zelle des Ziels. Eine Zelle auf der Grenze gehört zum Sichtfeld. Der Bauplatz selbst bleibt frei. Die Grundfläche dient der Bauprüfung und vergrößert die Sicht im Regelstand `river-1` nicht.

Die folgenden Werte gelten für EE und AoC. Die erste Zahl jeder Messreihe gilt ohne Forschung, die weiteren nach Öllampe, Blendlaterne und Gaslampe. Die Sichtwerte des Originals stammen aus den bisherigen [Messungen der Gebäudeforschung](#messung-und-reproduktion). Die Radien und Zellzahlen stammen aus Flusswacht. Die Messung isoliert je eine Sichtquelle auf einer 100 m breiten Karte bei (0,93 / 20,13), unabhängig von der Baueignung des Standorts.

| Gebäudetyp | Sichtwert im Original | Bauradius in m | Sichtradius in m | Aufgedeckte Zellen |
| --- | ---: | ---: | --- | --- |
| Haus, Feld | 2 | 1,65 | 12 / 13 / 14 / 15 | 441 / 529 / 613 / 709 |
| Universität, Kaserne, Bogenschießplatz | 3 | 2 | 12 / 13 / 14 / 15 | 441 / 529 / 613 / 709 |
| Hafen | 3 | 2 | 12 / 13 / 14 / 15 | 441 / 529 / 613 / 709 |
| Siedlung | 4 | 3 | 12 / 13 / 14 / 15 | 441 / 529 / 613 / 709 |
| Kornspeicher | 5 | 1,65 | 12 / 13 / 14 / 15 | 441 / 529 / 613 / 709 |
| Stadtzentrum, Hauptstadt | 5 | 3 | 17 / 18 / 19 / 20 | 901 / 1009 / 1129 / 1257 |

Am Kartenrand bei (−47,7 / −47,7) verbleiben der Universität 175 / 202 / 228 / 257 Zellen. Im Hochland (Größe 2, zwei Plätze, Startwert 42) ist jede Zelle 2,08 m breit. Die beiden gültigen Standorte (−61,36 / 30,16) und (19,76 / 42,64) liegen auf 1,68 und 17,29 m Höhe. Beide ergeben 101 / 121 / 145 / 169 Zellen, ebenso die aktiven Baustellen. Ein vorgemerkter Plan gibt keine Sicht. Nach Zerstörung der letzten Quelle bleibt nur die Erkundung erhalten.

`node --test tests/building-sight.test.js` vergleicht nach dem Kernel-Build an 1,2 Millionen Zellmitten die Kontur mit Servermaske und Zielgrenze. `GPU=1 node tests/university.mjs` prüft zusätzlich die tatsächlich gezeichnete Kontur nach Forschung, Auswahlwechsel und Neuladen. Vergleichsbilder landen unter `build/university/`. Chromium 161, Vulkan, RTX 4090, Ryzen 9 9900X3D, 1280 × 800, je Profil rund 60 Bilder/s über 30 Bildintervalle nach Abschluss der Forschung. Die frühere Kreislinie im obigen Bild folgt jetzt den äußeren Zellkanten.

Gegenüber `0c41e32` blieben die Prüfsummen von `node tools/check-vision.mjs` für alle 4.812 Spielersichten gleich. Zwei weitere vor der Änderung aufgezeichnete Partien (EE und AoC, Universität bei −10 / 8, Öllampe ab Tick 180) stimmten bei Spielzustand, Nebel und beiden Spielersichten in jeweils 300 Ticks und fünf Replay-Sprüngen überein.

Für [#100](https://github.com/flathack/Dawn-to-Orbit/issues/100) fehlen weiterhin Messungen der Entfernungen im laufenden Original. Aus dem bekannten Zuwachs von einem Sichtpunkt je Lampe lässt sich die Reichweite in Metern nicht ableiten. Deshalb bleibt die bisherige Reichweite für neue Partien und alte Replays erhalten.

## Lebenspunkte und Bau

Am Stadtzentrum steigt das Maximum von 4.000 auf 6.000, 8.000 und 10.000. Ein beschädigtes Gebäude behält seinen relativen Zustand. Beim ersten Ausbau werden aus 1.333 von 4.000 Punkten aufgerundet 2.000 von 6.000. Das gilt auch für die forschende Universität. Beim [Start in der Bronzezeit](bilder/universitaet/AoC-before.jpg) ist die Öllampe bereits erforscht.

![Universität nach Abschluss des Flaschenzugs in der Erweiterung](bilder/universitaet/AoC-after.jpg)

Baupläne beginnen weiterhin mit einem Lebenspunkt. Bei einer laufenden Baustelle skaliert das Spiel den bereits errichteten Anteil und die verbliebenen Lebenspunkte getrennt. Es nutzt das neue Maximum auch für Reparaturen, spätere Neubauten und die Entwicklung von Siedlungen zu Stadtzentren und Hauptstädten. Eine zerstörte Universität verliert ihre laufende Forschung. Die Anwendung auf Baustellen und die Kombination mit Besiedlung sind Entscheidungen für Flusswacht und bedürfen noch des Vergleichs im laufenden Original.

## Messung und Reproduktion

Beide Profile verweisen bei den ersten fünf Effekten auf Gruppe 8 und bei den Bauvorschriften auf Gruppe 50. Die verketteten Objektlisten 8 → 48 → 49 → 29 und 50 → 51 → 52 → 53 → 55 enthalten die zehn umgesetzten Gebäudetypen einschließlich Feld, Kornspeicher und Hafen. Die Prüfung kontrolliert Zielzuordnung, Kosten, Voraussetzungen, Effekte und Zeitwerte getrennt.

Die lokalen Messungen führen isoliert die Routinen für Sicht, neue maximale Lebenspunkte und Anpassung des aktuellen Werts vor dem abschließenden Schreibvorgang aus. Pro Profil und Gebäudetyp ergeben drei Sichtstufen und drei Stabilitätsstufen mit jeweils sechs unterschiedlichen Schadensständen 21 Fälle. Alle 420 Fälle stimmen mit den hier implementierten Änderungen überein. Das Verfahren prüft weder die abschließende Zustandsübernahme im Original noch das Zusammenspiel mit Zivilisationsboni.
Der Export umfasst Kaserne, Stadtzentrum, Hafen, Haus, Hauptstadt, Feld, Siedlung, Kornspeicher, Schießplatz und Universität in beiden Profilen. Für Stall, Belagerungswerkstatt, Tempel und Hospital fehlen in dieser Reihe Messungen. Der Abgleich meldet diese Lücken separat und verlangt weiterhin alle zehn ursprünglichen Gebäudetypen (#352).

- Mit den lokalen Exporten und der Messreihe aus `local/recherche/gebaeudeforschung-mit-hafen.py` prüft `node tools/check-research.mjs` die Zahlen beider Profile. Originalprogramme und Rohdaten bleiben lokal.
- `npm test` prüft unter anderem gemeinsame Sicht, Bau, Reparatur, Forschungsschlangen, Gebäudeverlust und die Wiederholung aus einem gespeicherten Zustand.
- `docker compose up -d --build --wait` und `node tests/university.mjs` prüfen Bau, Auswahl, Forschung, Wirkung und Neuladen in deutscher und englischer Sprache.
