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

Bei einem eigenen fertigen Gebäude zeigt das Infofeld die aktuelle Reichweite. Ein goldener Kreis auf der Minikarte markiert seinen Anteil an der gemeinsamen Sicht. Verbündete sehen die zusätzlich aufgedeckten Zellen. Ihre eigenen Gebäude behalten ihre jeweiligen Werte. Die [Aufnahme vor der Öllampe](bilder/universitaet/EE-before.jpg) zeigt die Universität mit Sichtweite 12. Nach der Forschung beträgt sie 13.

![Sichtweite nach Forschung in der Kupferzeit](bilder/universitaet/EE-after.jpg)

Die Originalwerte für Haus und Feld liegen bei 2, für Universität, Kaserne und Bogenschießplatz bei 3, für Siedlungen bei 4 und für Stadtzentrum, Hauptstadt und Kornspeicher bei 5. Der Zuwachs um einen Punkt ist gemessen. Flusswacht verwendet vorerst eine zusätzliche Rasterzelle je Punkt und die bisherigen Grundradien von 17 für Stadtzentrum und Hauptstadt sowie 12 für die übrigen Gebäude. Die räumliche Kalibrierung ist [Aufgabe 45](https://github.com/flathack/Earth-Empire/issues/45).

## Lebenspunkte und Bau

Am Stadtzentrum steigt das Maximum von 4.000 auf 6.000, 8.000 und 10.000. Ein beschädigtes Gebäude behält seinen relativen Zustand. Beim ersten Ausbau werden aus 1.333 von 4.000 Punkten aufgerundet 2.000 von 6.000. Das gilt auch für die forschende Universität. Beim [Start in der Bronzezeit](bilder/universitaet/AoC-before.jpg) ist die Öllampe bereits erforscht.

![Universität nach Abschluss des Flaschenzugs in der Erweiterung](bilder/universitaet/AoC-after.jpg)

Baupläne beginnen weiterhin mit einem Lebenspunkt. Bei einer laufenden Baustelle skaliert das Spiel den bereits errichteten Anteil und die verbliebenen Lebenspunkte getrennt. Es nutzt das neue Maximum auch für Reparaturen, spätere Neubauten und die Entwicklung von Siedlungen zu Stadtzentren und Hauptstädten. Eine zerstörte Universität verliert ihre laufende Forschung. Die Anwendung auf Baustellen und die Kombination mit Besiedlung sind Entscheidungen für Flusswacht und bedürfen noch des Vergleichs im laufenden Original.

## Messung und Reproduktion

Beide Profile verweisen bei den ersten fünf Effekten auf Gruppe 8 und bei den Bauvorschriften auf Gruppe 50. Die verketteten Objektlisten 8 → 48 → 49 → 29 und 50 → 51 → 52 → 53 → 55 enthalten die neun umgesetzten Gebäudetypen einschließlich Feld und Kornspeicher. Die Prüfung kontrolliert Zielzuordnung, Kosten, Voraussetzungen, Effekte und Zeitwerte getrennt.

Die lokalen Messungen führen isoliert die Routinen für Sicht, neue maximale Lebenspunkte und Anpassung des aktuellen Werts vor dem abschließenden Schreibvorgang aus. Pro Profil und Gebäudetyp ergeben drei Sichtstufen und drei Stabilitätsstufen mit jeweils sechs unterschiedlichen Schadensständen 21 Fälle. Alle 378 Fälle stimmen mit den hier implementierten Änderungen überein. Das Verfahren prüft weder die abschließende Zustandsübernahme im Original noch das Zusammenspiel mit Zivilisationsboni.

- Mit den lokalen Exporten und der Messreihe aus `local/recherche/gebaeudeforschung.py` prüft `node tools/check-research.mjs` die Zahlen beider Profile. Originalprogramme und Rohdaten bleiben lokal.
- `npm test` prüft unter anderem gemeinsame Sicht, Bau, Reparatur, Forschungsschlangen, Gebäudeverlust und die Wiederholung aus einem gespeicherten Zustand.
- `docker compose up -d --build --wait` und `node tests/university.mjs` prüfen Bau, Auswahl, Forschung, Wirkung und Neuladen in deutscher und englischer Sprache.
