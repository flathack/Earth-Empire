# Infanterie in Flusswacht

[Attribute verbessern](attribute.md) beschreibt Angriff, Lebenspunkte, Tempo, Reichweite und Schutz einer Aufwertungslinie.

Kaserne auswählen und einen Truppentyp anklicken. Die Ausbildung verbraucht Rohstoffe und reserviert einen Bevölkerungsplatz. Ein Rechtsklick mit ausgewählten Einheiten auf einen sichtbaren Gegner startet den Angriff. Einheiten ohne passendes Angriffsziel erhalten dabei keinen neuen Angriffsbefehl. Der Stinger-Schütze kann ausschließlich Luftziele bekämpfen. Im Szenario gibt es noch keine Flugzeuge.

Im Grundspiel sind 31 Typen und 16 Aufwertungen über alle Epochen verteilt. In der Erweiterung kommt der Wachmann als Nachfolger des Guardian hinzu. Ein Start in einer späteren Epoche schaltet die bis dahin verfügbaren Aufwertungen frei. Beim Aufstieg während einer Partie müssen Spieler die Aufwertungen in der Kaserne bezahlen. Beispiel für die Bronzezeit ab einem Start in der Kupferzeit ist der Wechsel vom Speerträger zur Phalanx. Nach Abschluss wechseln auch Einheiten in anderen Ausbildungswarteschlangen. Verwundete Einheiten behalten ihren relativen Gesundheitszustand gerundet auf ganze Trefferpunkte. Diese Szenarioregeln benötigen noch Vergleichspartien.

Die Auswahl folgt den Epochen der installierten Tabellen. Die Elitegarde erscheint dort in Epoche VIII, im Handbuch in IX. Die Bazooka ist auf XI beschränkt. Zivilisationsspezifische Truppen, Sanitäter und Sonderfähigkeiten stehen noch aus.

## Prüfung

- Mit lokaler Recherche prüfen `node tools/check-infantry.mjs` und `node tools/check-damage.mjs` Katalog, Aufwertungen, Waffenklassen, Rüstung und Treffer. Die 4.568 Paarungen einschließlich Haus, Siedlung, Hauptstadt, Bogenschießplatz und aller zehn dort katalogisierten Einheiten sind Tabellenvergleiche. 81 Direkttreffer stammen aus Laufzeitmessungen. Die weiteren 224 Werte betreffen den Stand vor Statuseffekten.
- `npm test` prüft unter anderem die Ausbildung, parallele Warteschlangen, Reichweiten, Zieltypen und Spielstandwiederholung.
- `node tests/barracks.mjs` startet gegen den laufenden Server vier Browserpartien in den Epochen I, IV, XI und XV. Die Aufnahmen liegen unter `build/barracks/`.

Fünf Waffen verwenden in neuen Partien [Geschossflug und Flächenschaden](treffer.md#geschossflug). Die übrigen Waffen treffen sofort. Weitere Moralquellen und Höhenvorteile sind noch offen. Alte Partien ohne Aufwertungsdaten verwenden das frühere Kampfmodell. Die 17 Ausrüstungsgruppen sind eine erste visuelle Unterscheidung. Historisch passende Gebäude und die endgültigen Figuren fehlen.

## Bogenschießplatz

Von Epoche II bis VI einen Bürger auswählen und für 225 Holz einen Bogenschießplatz errichten. Bei normalem Szenariotempo dauert die Arbeit eines Bürgers am Bauplatz neun Sekunden. Das Gebäude hat 1.250 Trefferpunkte. Mit einem Start in Epoche IV kann es Bogenschützen und Speerwerfer ausbilden. Für den Speerwerfer nennen die installierten Tabellen IV, das Handbuch auf Seite 272 nennt III.

| Linie | Verfügbarkeit im Szenario |
| --- | --- |
| Schleuderer → Bogenschütze → Kompositbogenschütze → Langbogenschütze | Ab II, III, V und VI |
| Speerwerfer → Pilumwerfer | Ab IV und V, jeweils bis Ende V |
| Armbrustschütze | V und VI |

Der Abgleich mit `node tools/check-archery.mjs` umfasst pro Profil zehn Typen und fünf Aufwertungen. Streitwagenbogenschütze, berittener Bogenschütze und Elefantenbogenschütze fehlen in der Produktion. Diese drei Typen benötigen jeweils zwei Bevölkerungsplätze. Auch die griechischen Brandpfeile der Erweiterung fehlen noch.

`node tests/archery.mjs` baut in Chromium einen Bogenschießplatz am Fluss. Vor dem Bau stehen 15.000 Holz und 10.000 Gold zur Verfügung. Nach dem Bau bleiben 14.775 Holz. Nach einem Bogenschützen bleiben 14.735 Holz und 9.970 Gold. Der Testlauf bestätigte diese Werte. Das Bild liegt unter `build/archery/range.png`.
