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

Von Epoche II bis VI einen Bürger auswählen und für 225 Holz einen Bogenschießplatz errichten. Bei normalem Szenariotempo dauert die Arbeit eines Bürgers am Bauplatz neun Sekunden. Das Gebäude hat 1.250 Trefferpunkte. Bei einem Start in Epoche IV sind Bogenschützen, Speerwerfer, Streitwagenbogenschützen und Elefantenbogenschützen verfügbar. Für den Speerwerfer nennen die installierten Tabellen IV, das Handbuch auf Seite 272 nennt III.

| Linie | Verfügbarkeit im Szenario |
| --- | --- |
| Schleuderer → Bogenschütze → Kompositbogenschütze → Langbogenschütze | Ab II, III, V und VI |
| Speerwerfer → Pilumwerfer | Ab IV und V, jeweils bis Ende V |
| Armbrustschütze | V und VI |

Der Abgleich mit `node tools/check-archery.mjs` umfasst pro Profil zehn Typen und fünf Aufwertungen. Alle zehn Typen sind jetzt über den Bogenschießplatz ausbildbar. Der Streitwagenbogenschütze (Epoche IV–VI, 60 Holz und 45 Gold, 76 Takte, 180 TP) und der Elefantenbogenschütze (nur Epoche IV, 120 Nahrung und 80 Gold, 80 Takte, 600 TP) benötigen je zwei Bevölkerungsplätze. Der berittene Bogenschütze (Epoche VI, 60 Holz und 45 Gold, 76 Takte, 275 TP, zwei Plätze) folgt per Aufwertung aus dem Streitwagenbogenschützen (80 Holz und 80 Gold, 116 Takte). Die drei Typen haben keine Attributstufen; die übrigen sieben Bogenschützen behalten ihre Profile. Die griechischen Brandpfeile der Erweiterung fehlen weiterhin.

Die Reitermodelle, Auswahlringe und Beinanimationen sind bereits vorhanden ([Reitermodelle](modelle.md#reitermodelle)). `tests/archery.test.js` prüft Ausbildung, Kosten, Dauer, TP, Bevölkerungsreservierung, Aufwertung zum berittenen Bogenschützen und die Ablehnung von Attributstufen für alle drei Typen. Die Schadens- und Gegenklassenprüfung in `tests/damage.test.js` umfasst sie ebenfalls. Die [Netztests](treffer.md#berittene-bogenschützen) prüfen Reichweite, Nachladen und Schaden in beiden Profilen. Vergleichspartien mit der Gold Edition stehen noch aus.

`node tests/archery.mjs` baut in Chromium einen Bogenschießplatz am Fluss. Vor dem Bau stehen 15.000 Holz und 10.000 Gold zur Verfügung. Nach dem Bau bleiben 14.775 Holz. Nach einem Bogenschützen bleiben 14.735 Holz und 9.970 Gold. Der Testlauf bestätigte diese Werte und prüft zusätzlich die Schaltflächen und Porträts der berittenen Typen. Anschließend bildet der Test einen Elefanten- und einen Streitwagenbogenschützen aus und prüft 600 und 180 TP sowie die verbleibenden 14.880 Nahrung, 14.675 Holz und 9.845 Gold. Die Aufnahmen liegen unter `build/archery/range.png` und `build/archery/mounted.png`.
