# Zivilisationen

## Einzelspieler

Über [Mein Volk wählen](voelker.md) direkt die Vorschau öffnen oder im Einzelspielermenü unter „Völkerwahl“ zwischen Völkern und eigenen Entwürfen wählen. „Ich“ und „Computer“ öffnen denselben Editor mit getrennten Auswahlen. Sobald beide Plätze belegt sind, ist der Start möglich. Bei festen Vorlagen kannst du den Computergegner auch auslosen. Ein Wechsel des Regelwerks oder Modus setzt beide zurück. Gespeicherte Entwürfe bleiben verfügbar. „Ohne Boni“ ist die Voreinstellung.

Der Browser übergibt die beiden Auswahlen beim ersten Beitritt als `soloChoices` in der Reihenfolge Mensch, Computer. Bis zur Bestätigung durch den Server liegen sie im Sitzungsspeicher des Tabs. Der Rust-Kern prüft beide Plätze mit `civ_duel_words` oder ab Version 11 über die Einzelprüfung beider Entwürfe im gemeinsamen Modus. Der Server wendet die Boni vor der ersten Replay-Aufzeichnung an. Beim Wiederbeitritt gelten die ursprünglichen Werte. Szenarien und Mehrspielerräume akzeptieren dieses Feld nicht.

## Teamspiel

Beim Erstellen eines Raums „Vor dem Start Teams und Plätze festlegen“ markieren. Standard bleibt „Ohne Boni“. „Vorgaben“ bietet 21 feste Kombinationen für EE und 24 für AoC. Unter „Eigene Entwürfe“ kann jeder Spieler bis zu 100 Punkte ausgeben. Die drei Speicherplätze pro Profil bleiben im jeweiligen Browser. Ein ungültiger Speicherplatz lässt die aktuelle Auswahl unverändert.

![Eigener Entwurf mit 100 Punkten und Kosten für das Abwählen](bilder/zivilisationen.jpg)

Erst „Übernehmen“ schickt die Wahl an den Server. Andere Spieler erfahren nur, ob schon gewählt wurde. Der Gastgeber sieht und bearbeitet auch seine Computerplätze. Beobachter haben keine Wahl. Alle aktiven Plätze brauchen eine gültige Auswahl. Änderungen heben die Bereitschaft auf, ein Rollenwechsel löscht die Wahl des betroffenen Platzes. Mehrspielerräume mit direktem Einstieg verwenden weiter die bisherigen Regeln.

## Punktwerte und Wirkung

Der [Budgettest für Format 20](../tests/civ-budget.test.js) rechnet die Grundpreise und Paaraufschläge unabhängig vom Rust-Kern nach. Er prüft für EE und AoC alle 4.950 Paare der 100 Boni sowie jede Teilmenge innerhalb jeder der 17 Preisgruppen. Für jeden Bonus erzeugt er außerdem zwei Entwürfe mit genau 100 und 101 Punkten. Die Lobby muss den ersten zulassen und den zweiten ablehnen. Beim Abwählen aller Boni muss wieder die leere Maske entstehen.

Nach `npm run build:kernel` lässt sich der Test mit `node --test tests/civ-budget.test.js` wiederholen. Er sichert die aktuellen Spielregeln ab. Der Vergleich mit den Preisen und Forschungseffekten in der Gold-Edition steht noch aus.

| Gruppe | Bonus | Grundpreis | Änderung |
| --- | --- | ---: | ---: |
| Wirtschaft | Jagd und Sammeln | 11 | +20 % |
| | Holz | 13 | +15 % |
| | Stein | 9 | +20 % |
| | Gold | 11 | +15 % |
| | Eisen | 11 | +15 % |
| | Felder | 9 | +20 % |
| | Fischfang | 9 | +20 % |
| Bürger und Fischerboote | Angriff nur für Bürger | 1 | +30 % |
| | Reichweite nur für Bürger | 2 | +35 % |
| | Ausbildungszeit | 20 | −10 % |
| | Ausbildungskosten | 25 | −20 % |
| | Lebenspunkte | 3 | +30 % |
| | Bewegungstempo | 4 | +20 % |
| Fußschützen und berittene Fernkämpfer (je Gruppe) | Ausbildungszeit | 3 | −30 % |
| | Ausbildungskosten | 8 | −20 % |
| | Schützentempo | 4 | +20 % |
| | Schützenangriff | 4 | +20 % |
| | Schützenreichweite | 5 | +20 % |
| | Schützen-Lebenspunkte | 4 | +25 % |
| | Schützenrüstung | 2 | +20 % |
| Fernkampfinfanterie | Ausbildungszeit | 4 | −30 % |
| | Ausbildungskosten | 9 | −20 % |
| | Tempo | 5 | +20 % |
| | Angriff | 5 | +20 % |
| | Reichweite | 6 | +20 % |
| | Lebenspunkte | 5 | +25 % |
| | Rüstung | 3 | +20 % |
| Schwert- und Speerinfanterie, Schwert- und Speerreiter (je Gruppe) | Ausbildungszeit | 2 | −30 % |
| | Ausbildungskosten | 7 | −20 % |
| | Tempo | 3 | +20 % |
| | Angriff | 3 | +25 % |
| | Lebenspunkte | 3 | +20 % |
| | Rüstung | 2 | +20 % |
| Allgemein | Bevölkerungsanteil | 9 | +15 % |
| | Bekehrungswiderstand | 10 | +50 % |
| | Bergkampf | 4 | +20 % |

Jedes Paar innerhalb der Wirtschaft kostet zusätzlich sechs Punkte, bei Bürgern und Fischerbooten zwei und innerhalb jeder der beiden Schützengruppen vier. Für die Fernkampfinfanterie kostet jedes Paar fünf Punkte, innerhalb der Schwert- oder Speergruppe drei. Zwischen Gruppen entsteht kein Aufschlag. Bei zwei Wirtschaftsboni gibt das Entfernen von Holz 13 + 6 = 19 Punkte zurück. Die Reihenfolge spielt keine Rolle. Der Editor zeigt die tatsächliche Differenz. Der Server prüft die Nachricht `civilization` mit Platz und `choice` aus Version, Profil, Vorgabenummer (0 für eigene Entwürfe) und Bitmaske. Er berechnet Preise mit dem Rust-Kern neu. Startzustand, laufende Aufträge samt Rückerstattungen und Replay werden beim Laden geprüft.

## Allgemeine Boni

Die drei [allgemeinen Boni](bilder/zivilisation-allgemein.jpg) kosten zusammen 23 Punkte. Für diese Gruppe gibt es keinen Aufschlag. Beide lokalen Gold-Archive führen in der allgemeinen Kategorie den Paaraufschlag null. Das Grundspielhandbuch beschreibt auf der gedruckten Seite 180 die Wirkung auf Einheiten und Gebäude. Die konkreten Zeit- und Höhenregeln sind Projektentscheidungen bis zum Vergleich im Original (#288).

**Bekehrungswiderstand** verlängert den direkten Bekehrungsversuch eines gegnerischen Priesters von 30 auf 45 Takte. Entscheidend ist der Besitzer des Ziels bei Beginn des Auftrags. Die Erholung dauert weiterhin 60 Takte oder nach Forschung 40. Ein Abbruch setzt die Wartezeit nicht zurück. Auch bekehrbare Gebäude profitieren vom Widerstand. Zusätzliche Ziele des Babel-Wunders wechseln weiterhin mit dem Hauptziel die Seite.

**Bergkampf** erhöht den direkten Schaden von Einheiten und Türmen auf generierten Karten um 20 %, sobald der Abschusspunkt mindestens einen Meter über dem jeweiligen Ziel liegt. Der Server liest die Geländehöhen und setzt Wasserflächen auf Meereshöhe. Bei fliegenden Geschossen zählt der gespeicherte Abschusspunkt. Rust rundet nach Rüstung und Moral auf den nächsten ganzen Schadenspunkt, bevor der Flächenschaden aufgeteilt wird. Der klassische Fluss und die klassische Ebene haben kein spielwirksames Höhenmodell.

Im Test auf der generierten Ebene mit Startwert 42 trifft das Katapult bergab für 102 statt 85 Schaden. Bergauf und bei geringerem Höhenunterschied bleibt es bei 85. Die Tests in `tests/mountain-civ.test.js` und `tests/resistance-civ.test.js` prüfen beide Profile einschließlich Spielständen und Replay.

## Fischfang

Unter **Wirtschaft** kostet [Fischfang](bilder/zivilisation-fischfang.jpg) neun Punkte, zusammen mit Feldarbeit 24. Die Fangrate steigt um 20 %. Jagd und Sammeln wirken nur an Land. Fahrgeschwindigkeit und Laderaum bleiben gleich.

Die [Rust-Simulation](../crates/earth-sim/src/fishing.rs) zählt mit Bonus pro Fangtakt 120 von 200 Arbeitseinheiten für eine Nahrung. Den Rest behält das Boot bei automatischer Rückkehr zum selben Fischgrund. Drei volle Ladungen mit je 20 Nahrung benötigen 34, 33 und 33 Fangtakte. Ohne Bonus braucht das Boot dreimal 40. Fahrzeiten kommen jeweils hinzu. Beim Speichern während der Rückfahrt bleibt der Fortschritt erhalten.

Das Grundspielhandbuch nennt auf den gedruckten Seiten 202, 203, 205 und 214 dieselben vier Vorgaben wie beide lokalen Archive in Feld 17 der Wirtschaftsgruppe. Der Test `node tools/check-civ-speed.mjs` prüft Preis und Prozentwert. Die genaue Taktung und die Übernahme des Rests sind Projektentscheidungen bis zum Vergleich im Original.

## Bewegungstempo

Im eigenen Entwurf unter **Bürger und Fischerboote** den Bonus **Bewegungstempo** wählen. Allein kostet er vier Punkte. Zusammen mit Lebenspunkten sind es neun Punkte einschließlich zwei Punkten Gruppenaufschlag. Der Bonus gilt für alle Bürger und alle fünf Fischerbootstufen. Transporter und Kriegsschiffe behalten ihr Tempo.

![Gespeicherter Entwurf mit Bewegungstempo und Lebenspunkten](bilder/zivilisation-tempo.jpg)

Die [Rust-Regel](../crates/earth-sim/src/civilization.rs) erhöht das Tempo nach der Ausdauerforschung um 20 %. Ohne Forschung steigt die Strecke pro Takt von 0,36 auf 0,432 m, mit Ausdauer III von 0,414 auf 0,4968 m. Beim ersten Fischerboot steigt die Strecke von 0,325 auf 0,39 m. Die letzte Stufe erreicht 0,48 m pro Takt. Das sind Werte der Projektsimulation. Die genaue Kombination mit Ausdauer und Rundung im Original steht noch aus.

Die bisherigen Bits 0 bis 10 bleiben unverändert. Bevölkerung ist weiterhin Bit 10. Bit 11 aktiviert Bewegungstempo. Die höchste gewählte Bitposition bestimmt das Format. Bis Bit 10 gilt Version 1, für Bit 11 Version 2, für die Ausbildungsboni auf Bit 12 oder 13 Version 3 und für Schützentempo auf Bit 14 Version 4. Schützenangriff auf Bit 15 oder Schützenreichweite auf Bit 16 erfordern Version 5. Mit Schützen-Lebenspunkten auf Bit 17 oder Schützenrüstung auf Bit 18 gilt Version 6. Die Bits 19 bis 25 für berittene Fernkämpfer setzen Version 7 und verwenden dieselbe Reihenfolge wie die Bits 12 bis 18. Die Fernkampfinfanterie belegt die Bits 26 bis 32 in Version 8. Version 9 ergänzt Schwertinfanterie auf Bits 33 bis 38 und Speerinfanterie auf Bits 39 bis 44. Version 10 ergänzt Belagerung auf Bits 45 bis 51 und Feldgeschütze auf Bits 52 bis 58. Version 11 ergänzt Priester auf Bits 59 bis 63 und Propheten auf Bits 64 bis 68. Version 12 ergänzt Fischfang auf Bit 69. Version 13 ergänzt Widerstand und Bergkampf auf den Bits 70 und 71. Version 14 nutzt Bits 72 bis 77 für Fregatten. Version 15 ergänzt Transportboote auf den Bits 78 bis 81. Version 16 ergänzt Turmangriff auf Bit 82 und Turmreichweite auf Bit 83. Version 17 ergänzt Gebäudelebenspunkte auf Bit 84. Version 18 ergänzt Bauzeit auf Bit 85 und Baukosten auf Bit 86. Version 19 ergänzt Bürgerreichweite auf Bit 87. Version 20 verwendet Bits 88 bis 93 für die Schwertreiter samt Kriegselefanten und Bits 94 bis 99 für die Speerreiter. Alle 20 Formate können sich einen Raum und die lokalen Speicherplätze teilen. Die 44 festen Vorgaben bleiben unverändert.

Das lokale Grundspielhandbuch nennt die gemeinsame Wirkung in Anhang A auf den gedruckten Seiten 198, 208, 209, 212 und 215. Das Erweiterungshandbuch ergänzt auf Seite 29 eine weitere Vorgabe. Mit den privaten Tabellen unter `local/recherche` prüft `node tools/check-civ-speed.mjs` den Grundpreis, die Wirkung, fünf bzw. sechs Vorkommen und die Verknüpfung der Gruppen 39 und 107 mit allen fünf Fischerbootstufen. Die historischen Vorgaben sind noch nicht als vollständige Kombinationen im Editor verfügbar.

## Fußschützen

Für 15 Punkte verkürzt sich die Ausbildung um 30 % und kostet 20 % weniger. Das gilt für Schleuderer, Bogenschützen, Kompositbogenschützen, Armbrustschützen und Langbogenschützen. Speer- und Pilumwerfer, berittene Schützen, Streitwagen und Elefanten behalten ihre Werte.

**Schützentempo** erhöht die Marschgeschwindigkeit dieser fünf Einheiten um 20 %. Allein kostet der Bonus vier Punkte, zusammen mit beiden Ausbildungsboni kostet er 27 Punkte. Auf freier Strecke steigt der Weg pro Takt von 0,45 auf 0,54 m. Nach einer bezahlten Tempoverbesserung sind es 0,594 m, nach zwei Verbesserungen 0,648 m. Die Simulation multipliziert das verbesserte Tempo einmal mit 1,2. Der Vergleich dieser Kombination mit einer laufenden Originalpartie steht aus.

**Schützenangriff und Schützenreichweite** kosten zusammen 13 Punkte. Zusammen mit beiden Ausbildungsboni und dem Tempo kosten sie 64 Punkte einschließlich zehn Paaraufschlägen. Die Vorschau im Bogenschießplatz und die Auswahl einer eigenen Einheit zeigen die kombinierten Werte.

| Bogenschütze | Angriff | Reichweite |
| --- | ---: | ---: |
| Grundwerte | 9 | 4 m |
| Beide Zivilisationsboni | 11 | 4,8 m |
| Beide Boni und je eine Typverbesserung | 12 | 5,52 m |

Der Rust-Kern wendet beide Boni auf die verbesserten Werte an. Er rundet den Angriff auf ganze Punkte und behält die Nachkommastellen der Reichweite. Gegen einen Bürger ohne Schutz trifft der Schütze auf Befehl und beim Halten der Stellung bis zur angegebenen Entfernung vom Zielrand. Einen Millimeter weiter feuert er in diesem Takt noch nicht. Diese Grenze und die Schadenswerte sind in beiden Spielprofilen samt Replay getestet. Die Reihenfolge und Rundung im Original sind noch offen.

**Lebenspunkte und Rüstung** kosten zusammen zehn Punkte. Ein Bogenschütze erhält 119 statt 95 Lebenspunkte und erreicht mit einer Typverbesserung 136. Der Anteil der verbleibenden Lebenspunkte bleibt bei einer Aufwertung oder Bekehrung bis auf Rundung erhalten. Im Test steigt ein verwundeter Schleuderer an Bord eines Transporters von 44/88 auf 51/101 und nach der Aufwertung zum Bogenschützen auf 69/136. Nach einer Bekehrung zählen die Boni des neuen Besitzers.

Die Rüstung erhöht vorhandenen Schlag-, Pfeil- und Stichschutz nach den gekauften Rängen um 20 %. Der Rust-Kern rundet auf ganze Schutzpunkte. Ein Bogenschütze mit drei Punkten Stichschutz erreicht vier. Ein Speerträger verursacht dann elf statt zwölf Schaden. Ein Schutzwert von null bleibt null. Die Rundung, die Kombination mit Rängen und das Verhalten bei Bekehrung sind im Original noch zu prüfen.

Alle sieben Boni der Gruppe würden 114 Punkte kosten. Der Editor sperrt die letzte Wahl, der Server weist zu teure Entwürfe ab. Ohne Schützentempo kosten die übrigen sechs Boni 86 Punkte.

![Bogenschütze mit Angriff 11 und 4,8 Metern Reichweite vor der ersten Typverbesserung](bilder/schuetzen-kampfwerte.jpg)

![Sechs gewählte Fußschützenboni im deutschen Editor und gesperrtes Schützentempo](bilder/zivilisation-schuetzen.jpg)

Ein Bogenschütze kostet damit 32 Holz und 24 Gold und braucht 53 Takte (5,3 Sekunden bei einfachem Tempo). Die Aufwertung vom Schleuderer kostet weiterhin je 25 Holz und Gold. Wird ein bestellter Schleuderer während der Wartezeit aufgewertet, erstattet der Abbruch den ursprünglichen Preis von je 24 Holz und Gold.

Der private Abgleich mit `node tools/check-civ-speed.mjs` prüft in beiden Editionen die Felder 1, 2, 4, 5, 6, 15 und 23 der Kategorie „Archers - Foot“ und die Zugehörigkeit aller zehn regulären Einheiten des Bogenschießplatzes zur Gruppe 17. Je Edition nennt eine historische Vorgabe den Angriff, zwei die Lebenspunkte, eine die Rüstung, drei die Reichweite und zwei das Tempo. Die zusätzlichen AoC-Brandpfeile gehören zur Spezialfähigkeit. Der Paaraufschlag von vier Punkten folgt dem Gruppenwert der lokalen Tabelle und der Beschreibung im Handbuch auf Seite 181. Der genaue Aufschlag, die Rundung auf ganze Takte und die Erstattung sind im Original noch im Spiel zu prüfen.

## Berittene Fernkämpfer

Streitwagenbogenschützen, Elefantenbogenschützen und berittene Bogenschützen erhalten am Bogenschießplatz ihre eigenen sieben Boni. Für eine kürzere und günstigere Ausbildung zusammen zahlt man 15 Punkte. Wer zusätzlich beide Ausbildungsboni für Fußschützen wählt, zahlt insgesamt 30 Punkte. Speer- und Pilumwerfer bleiben in beiden Fällen unverändert.

| Einheit | Preis mit Kostenbonus | Takte mit Zeitbonus | Lebenspunkte mit Bonus |
| --- | --- | ---: | ---: |
| Streitwagenbogenschütze | 48 Holz, 36 Gold | 53 | 225 |
| Elefantenbogenschütze | 96 Nahrung, 64 Gold | 56 | 750 |
| Berittener Bogenschütze | 48 Holz, 36 Gold | 53 | 344 |
| Persische Kavallerie | 44 Nahrung, 44 Gold | 56 | 281 |
| Karabinier | 56 Nahrung, 52 Gold | 60 | 531 |
| Dragoner | 56 Nahrung, 52 Gold | 60 | 600 |

Beim Wechsel von Epoche V nach VI kostet die Aufwertung weiterhin je 80 Holz und Gold. Mit einem Lebenspunktrang und dem Lebenspunktebonus wechselt ein voller Streitwagen von 259 auf 395 Lebenspunkte als berittener Bogenschütze. Wer einen bereits bezahlten Streitwagenauftrag nach der Aufwertung abbricht, bekommt bei aktivem Kostenbonus 48 Holz und 36 Gold zurück.

![Gemischter Entwurf mit 95 Punkten aus zwei Schützengruppen](bilder/zivilisation-reiter.jpg)

Beide lokalen Gold-Archive nennen in der Zivilisationstabelle für Eintrag 21 die Gruppe 18 und den Aufschlagswert 4. Der private Abgleich prüft die sieben Felder von „Cavalry - Ranged“ und die Zugehörigkeit aller zehn regulären Typen am Bogenschießplatz. Die drei weiteren regulären Gruppenmitglieder werden im [Stall](stall.md) ausgebildet. Der Abgleich prüft auch alle zehn Stalltypen. Das Verhalten der Aufschläge, Erstattungen und Rundung im laufenden Original bleibt zu messen.

## Fernkampfinfanterie

Die Gruppe gilt für 18 reguläre Einheiten im Grundspiel und zusätzlich für den Wachmann in AoC. Dazu gehören die Speer- und Pilumwerfer am Bogenschießplatz sowie unter anderem Steinwerfer, Arkebusiere, MG-Schützen und Grabenmörser aus der Kaserne. Der Lebenspunktebonus wirkt bereits auf die Starttruppen. Bei einem Start in Epoche VII haben die eigenen Arkebusiere damit 338 statt 270 Lebenspunkte.

Lebenspunkte und Rüstung kosten zusammen 13 Punkte. Bei einem Treffer durch einen Pikenier sinkt der Schaden am Arkebusier im Test von 18 auf 16. Der Rüstungsbonus erhöht auch vorhandenen Schutz gegen Schusswaffen. In Epoche X übernimmt ein Grabenmörser den bezahlten Auftrag eines Handkanoniers. Mit beiden Ausbildungsboni gibt der Abbruch 40 Nahrung und 32 Gold zurück. Ein neuer Grabenmörser kostet 36 Nahrung und 28 Gold.

![Entwurf mit Infanterie-Lebenspunkten und Rüstung sowie zwei Bürgerboni](bilder/zivilisation-infanterie.jpg)

Beide lokalen Gold-Archive verweisen im Zivilisationseintrag 11 auf Gruppe 23 mit dem Aufschlagswert 5. Der private Test folgt den Verknüpfungen 23 → 21 → 22 → 119 und prüft alle sieben Bonusfelder an 41 regulären Ausbildungsoptionen in EE und 42 in AoC. Die genaue Wirkung auf Schutzarten, Rundung und Kombination mit Typverbesserungen bleibt im laufenden Original zu messen.

## Nahkampfinfanterie

Unter **Schwertinfanterie** fallen Keulenkämpfer, Streitkolbenkämpfer, Kurz- und Langschwertkämpfer, Wikinger und Barbaren. **Speerinfanterie** umfasst Speerträger, Phalanx, Pikeniere und Hellebardiere. Speer- und Pilumwerfer gehören zur Fernkampfinfanterie.

Angriff und Rüstung für eine Gruppe kosten zusammen acht Punkte. Wer beide Gruppen vollständig ausstatten möchte, bräuchte 130 Punkte. Das Budget reicht für alle sechs Boni einer Gruppe (65 Punkte) und weitere 35 Punkte. Mit den Ausbildungsboni kostet ein Speerträger je 24 Nahrung und Eisen und braucht 45 Takte. Wird sein Auftrag zur Phalanx aufgewertet und dann abgebrochen, erhält der Spieler genau diese Beträge zurück.

![Angriff und Rüstung für beide Nahkampfgruppen in einem gemischten Entwurf](bilder/zivilisation-nahkampf.jpg)

Die Boni gelten auch für Starttruppen. Bei der Bekehrung einer verwundeten Phalanx mit 50 von 155 Lebenspunkten bleiben nach dem Wechsel zu einem Besitzer mit Lebenspunktebonus 60 von 186. Tests prüfen auch die Rückbekehrung mit verschiedenen gekauften Rängen und das Laden einen Takt vor dem Übertritt.

Beide lokalen Gold-Archive verweisen bei den Einträgen 10 und 23 auf die Gruppen 34 und 19 mit dem Aufschlagswert 3. Der private Abgleich ermittelt die Schwertgruppe über die Familien 13 und 45 aus der Kampftabelle und die Speergruppe über die Objektliste. Er vergleicht alle sechs Bonusfelder mit den regulären Einheiten beider Spielprofile. Die genaue Rundung und die Übernahme der Werte im laufenden Original bleiben zu prüfen.

## Stallboni

Im [Editor](bilder/zivilisation-stall.jpg) gibt es zwei neue Gruppen für den [Stall](stall.md). **Schwertreiter und Kriegselefanten** umfasst Reiter, Kataphrakt, beide Kürassiere und den Kriegselefanten. **Speerreiter** umfasst Speerreiter und Ritter. Berittene Bogenschützen behalten ihre eigene Gruppe.

Je Gruppe kosten Ausbildungszeit, Kosten, Tempo, Angriff, Lebenspunkte und Rüstung zusammen 65 Punkte. Zu 20 Grundpunkten kommen drei Punkte für jedes der 15 Paare. Boni der anderen Gruppe erhöhen den Preis nicht. Bei allen sechs Schwertboni benötigt der Kriegselefant 67 statt 96 Takte, kostet 96 Nahrung und 64 Gold und erhält 720 LP. Die Preise der Aufwertungen bleiben gleich. Nach einer Bekehrung gelten die Boni des neuen Besitzers.

In beiden lokalen Gold-Archiven verweisen die Einträge 6 und 24 auf Gruppe 36 (Familien 15 und 48) und 35 (Objektliste). Die Prüfung berücksichtigt auch Sondereinheiten, ohne sie im Stall freizuschalten. Nach dem WASM-Build vergleicht `node tools/check-stable-civ.mjs` die privaten Tabellen beider Profile. Mit dem Pfad zur Gold-Installation als Argument prüft der lokale Archivleser zusätzlich beide Zuordnungen und Zuschläge. Ein exakter Laufzeitvergleich der Rundung mit der Referenz steht aus.

## Belagerung und Feldgeschütze

[Editor in Chromium 151](bilder/zivilisation-belagerung.jpg) · Geprüft bei 1280 × 800 und 390 × 844 auf einer RTX 5070 Ti mit Ryzen 7 7800X3D. Die Bildrate wurde bei diesem Menütest nicht gemessen.

Wer Katapulte und Triböke günstiger ausbilden möchte, wählt **Belagerung und Flugabwehr**. Für Steinwerfer und Ballisten gilt **Feldgeschütze und Panzerabwehr**. Die Gruppen folgen den Einheiten über Produktionsstätten hinweg. So profitiert auch der Flammenwerfer in der Kaserne von Belagerungsboni. Aufwertungen behalten ihren eigenen Preis. Bei einer Stornierung erhältst du den tatsächlich bezahlten Betrag zurück.

| Bonus | Belagerung | Punkte | Feldgeschütze | Punkte |
|---|---:|---:|---:|---:|
| Ausbildungszeit | −30 % | 1 | −30 % | 3 |
| Ausbildungskosten | −20 % | 3 | −20 % | 8 |
| Bewegungstempo | +25 % | 2 | +20 % | 4 |
| Angriff | +25 % | 2 | +20 % | 4 |
| Reichweite | +20 % | 2 | +20 % | 5 |
| Lebenspunkte | +30 % | 2 | +25 % | 4 |
| Rüstung | +20 % | 1 | +20 % | 2 |

Jedes Paar innerhalb einer Gruppe kostet zusätzlich zwei Punkte für Belagerung oder vier für Feldgeschütze. Alle sieben Belagerungsboni kosten zusammen 55 Punkte. Bei Feldgeschützen wären es 114, mehr als das Budget erlaubt.

Die Einträge 17 und 25 der beiden lokalen Gold-Archive verweisen auf die Gruppenketten 33 → 124 → 126 und 66 → 46. Der Abgleich mit `node tools/check-civ-speed.mjs` findet in jedem Profil 16 bzw. 10 spielbare Mitglieder. Feld 3 bezeichnet Feuerrate (+25 %, zwei Punkte), Feld 8 Flächenschaden (+20 %, fünf Punkte). Belege sind die gedruckten Seiten 198, 205, 213, 214 und 217 des Grundspielhandbuchs und Seite 27 der Erweiterung. Die Zuordnung von Flächenschaden zu Byzanz auf Seite 201 fehlt in beiden Archiven. Die Berechnung der Schussabstände und der Flächenwirkung ist offen (#284). Der Laufzeitvergleich der Rundung mit dem Original steht noch aus.

## Priester und Propheten

Im [Editor](bilder/zivilisation-tempel.jpg) kannst du die Tempelboni getrennt auswählen. Die fünf Priesterboni kosten zusammen 34 Punkte, die Prophetenboni 32. Jedes Paar innerhalb derselben Gruppe kostet zwei Punkte zusätzlich.

| Bonus | Wirkung | Punkte für Priester | Punkte für Propheten |
|---|---:|---:|---:|
| Ausbildungszeit | −30 % | 2 | 1 |
| Ausbildungskosten | −20 % | 4 | 3 |
| Bewegungstempo | +20 % | 2 | 2 |
| Reichweite | +20 % | 4 | 4 |
| Lebenspunkte | +20 % | 2 | 2 |

Mit beiden Ausbildungsboni benötigt ein Priester 40 Nahrung, 100 Gold und 63 Takte. Ein Prophet braucht 160 Nahrung, 160 Gold und 70 Takte. Beim Abbrechen erstattet der Tempel die bezahlten Ressourcen. Die Forschung behält ihren Preis.

Die Simulation wendet die Boni auf den erforschten Wert an. Mit der ersten Reichweitenforschung erreichen Priester 10,8 m und Propheten 21,6 m. Die Tests prüfen Bekehrung und Erdbeben jeweils einen Millimeter innerhalb und außerhalb der Grenze. Die Einträge 14 und 15 in beiden Gold-Archiven verweisen auf die Gruppen 41 und 38 mit jeweils zwei Punkten Aufschlag. Die Reihenfolge mit Forschung ist eine Projektentscheidung bis zum Vergleich im Original. Weitere Mitglieder der Gruppe 41 wie Feldsanitäter sind von diesem Tempeltest nicht abgedeckt.

## Fregatten

Die [Boni für Fregatten und Kreuzer](bilder/zivilisation-fregatten.jpg) gelten für alle elf spielbaren Stufen der [Fregattenreihe](ernte.md#fregatten), einschließlich des Kriegsfloßes. Fischerboote und Transporter gehören zu anderen Gruppen. Kreuzer sind noch keine eigene spielbare Reihe.

| Bonus | Punkte | Wirkung | Beispiel am Kriegsfloß |
|---|---:|---:|---|
| Bauzeit | 2 | −30 % | 101 statt 144 Takte |
| Baukosten | 7 | −20 % | je 100 statt 125 Holz und Eisen |
| Tempo | 3 | +20 % | 4,5 statt 3,75 m/s |
| Angriff | 3 | +20 % | 14 statt 12 vor Rüstung |
| Reichweite | 4 | +20 % | 3,6 statt 3 m |
| Lebenspunkte | 3 | +25 % | 275 statt 220 LP |

Pro Paar innerhalb der Gruppe kommen drei Punkte hinzu. Alle sechs Boni kosten zusammen 67 Punkte. Beim Abbrechen eines Bauauftrags erhält der Spieler die bezahlten Ressourcen zurück. Die Aufwertung selbst behält ihren Preis und ihre Dauer. Beim Wechsel zum nächsten Schiff bleibt der Anteil der Lebenspunkte erhalten. Sicht und Nachladezeit folgen weiter der jeweiligen Schiffsstufe.

Der Eintrag 18 in beiden lokalen Gold-Archiven verweist auf Gruppe 24 mit Folgegruppe 25. Der private Abgleich prüft alle sechs Felder für jedes spielbare Schiff. Die Tests in `tests/frigate-civ.test.js` prüfen Bau, Abbruch, alle zehn Aufwertungen, Gefechte, Fahrt, Spielstände und Replay. Die Rundung der Boni und das Trefferverhalten im Original bleiben zu prüfen.

## Transportboote

Im [Editor](bilder/zivilisation-transporter.jpg) lassen sich für alle [sechs Rümpfe](ernte.md#transportboote-aufwerten) vier Boni wählen. Jeder weitere Bonus kostet zusätzlich drei Punkte pro bereits gewähltem Bonus dieser Gruppe. Zusammen kosten sie 33 Punkte. Wer auch alle sechs Fregattenboni wählt, schöpft das Budget von 100 Punkten genau aus.

| Bonus | Punkte | Wirkung | Beispiel ab Epoche II |
|---|---:|---:|---|
| Bauzeit | 2 | −30 % | 70 statt 100 Takte |
| Baukosten | 7 | −20 % | 200 statt 250 Holz |
| Tempo | 3 | +20 % | 3,6 statt 3 m/s |
| Lebenspunkte | 3 | +25 % | 150 statt 120 LP |

Das höhere Tempo gilt auch für die automatische Uferanfahrt. Der Hafen zeigt für die nächste Stufe die verbesserten Lebenspunkte und das Tempo. Die Kosten der fünf Aufwertungen und die Zahl der Frachtplätze bleiben gleich. Die Insel-KI berücksichtigt den Preisnachlass bei der Bestellung und der Holzreserve für Verstärkung.

Der Eintrag 22 verweist in beiden lokalen Gold-Archiven auf die Gruppenfolge 27 → 28 → 65. Die beiden weiteren Felder für Angriff und Reichweite betreffen bewaffnete Schiffe. Für unbewaffnete Transporter bietet der Editor nur die vier wirksamen Boni an. Die Rundung der Lebenspunkte und die Dauer der Aufwertungen im Original bleiben zu prüfen.

`node --test tests/ferry-civ*.test.js` prüft die Preisgrenzen der KI, Erstattung, Warteschlange, Fahrt, Aufwertung mit Passagier, Anlandung und Replay für beide Profile. `FERRY_CIV=1 UI_LANG=en PROFILE=EE AUTO_LANDING=1 node tests/transport.mjs` prüft die Hafenanzeige und automatische Anlandung mit Boni im Browser.

## Speicherformat ab Version 8

Die Versionen 1 bis 7 behalten ihre Zahl als `mask`. Für Versionen 8 bis 10 speichert der Editor zwei vorzeichenlose 32-Bit-Wörter in der Reihenfolge `[low, high]`. Versionen 11 bis 19 benötigen drei Wörter, auch bei reinen Priesterboni mit einem dritten Wort von null. Bei Version 20 kommt nur für die Bits 96 bis 99 ein viertes Wort hinzu. Rust kombiniert die Wörter in einem 128-Bit-Wert. Das erste Wort umfasst die Bits 0 bis 31. Im zweiten Wort steht Bit 0 für die Rüstung der Fernkampfinfanterie. Version 9 verwendet zusätzlich die Bits 1 bis 12 für die zwei Nahkampfgruppen. Version 10 nutzt die Bits 13 bis 26 des zweiten Worts für Belagerung und Feldgeschütze. Die Priester belegen die übrigen fünf Bits des zweiten Worts, die Propheten die ersten fünf Bits des dritten. In Version 8 stehen `[2147483648, 1]` für Lebenspunkte und Rüstung und `[0, 1]` allein für Rüstung. Jede Auswahl hat eine eindeutige Darstellung. Beim Abwählen des letzten neuen Bonus wechselt der Editor wieder zur passenden früheren Version.

Der Server weist zusätzliche Wörter, unbekannte Bits, negative oder gebrochene Werte und unpassende Versionsnummern ab. Ein erneutes Senden derselben Auswahl lässt die Bereitschaft der anderen Plätze bestehen. Getestet sind gemischte Räume mit Version 7 und 8, Neustart, erneuter Beitritt und Replay.

## Messung und Grenzen

Die Vorgabe 3 beider Profile senkt die Bürgerkosten von 50 auf 40 Nahrung und die Ausbildungsdauer von 56 auf 50 Takte. Ein Fischerboot kostet 40 statt 50 Holz, braucht 54 statt 60 Takte und erhält 156 statt 120 TP. Forschung wirkt zuerst. Mit Bürgerkampf I steigen 75 TP auf 98 und 8 Angriff auf 10. Das ergibt 30 Schaden gegen einen Bürger im Test. Der Holzaufwand sinkt mit der Handaxt von 2000 auf 1700 und mit zusätzlichem Holzbonus auf 1478. Der Bevölkerungsbonus erhöht den abgerundeten Platzanteil vor der Hygiene. Aus 200 werden 230 und mit später Hygiene 245 in EE bzw. 250 in AoC.

```sh
npm ci
npm run build:kernel
cargo test --locked -p earth-sim --lib civilization
cargo build --locked -p earth-server --bin earth-web
EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/civilizations.test.js tests/mounted-civ.test.js tests/stable-civ.test.js tests/ranged-civ.test.js tests/melee-civ.test.js tests/melee-conversion.test.js
docker compose up --wait --build -d
GPU=1 node tests/civilizations.mjs
GPU=1 node tests/solo-civ.mjs
GPU=1 node tests/civ-speed.mjs
GPU=1 ARCHER_BONUS=1 node tests/archery.mjs
GPU=1 MOUNTED_BONUS=1 node tests/archery.mjs
```

Die Tests prüfen alle 524.288 Masken der Versionen 1 bis 6 und die 44 Vorgaben. Für die neueren Gruppen zählen sie die Auswahlen pro Punktwert und kombinieren diese Häufigkeiten bis zum Budget von 100 Punkten. Das ergibt 205.850.891.223.419.985.964 zulässige Kombinationen einschließlich der bisherigen 3.184.883.480.759.186.598. In EE und AoC legt ein Bürger nach einem Serverneustart während des Marsches weiterhin 0,432 m pro Takt zurück. Der Replay-Test prüft auch alle vier Fischerbootaufwertungen. Der Editor wurde in Docker mit Chromium 151 auf einer RTX 5070 Ti bei 1280 × 800 auf Deutsch und Englisch samt Wiederbeitritt geprüft.

Frühere Messung der Vorgaben mit Chromium 161 unter Linux mit Vulkan, RTX 4090 und Ryzen 9 9900X3D, zwei Browserkontexte bei 1280 × 800. Nach dem Neuladen zeigten EE auf Deutsch und AoC auf Englisch je 7/230, 85 TP und 60,0 Bilder/s über 60 Bildintervalle. Der Dialog passte auch bei 390 × 844 in die Breite. Bilder liegen nach dem Lauf in `build/civilizations/`. Ohne GPU-Option läuft der Test mit SwiftShader.

Das [Handbuch, S. 31–32](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922#page=33) beschreibt die Spielmodi, [Kapitel XIV](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922#page=180) die Kategorien und Rückgabe. Die Zahlen orientieren sich am [Prima-Strategiehandbuch, Custom Civilizations, S. 165–168](https://www.scribd.com/document/488677547/Empire-Earth-Empire-Earth-the-Art-of-Conquest-Prima-Official-EGuide). Die Anzahl folgt [#15](https://github.com/flathack/Dawn-to-Orbit/issues/15). Namen, Zusammenstellungen und lokale Speicherplätze im Raum sind eigene Entscheidungen. Andere Einheitengruppen und Live-Spezialkräfte fehlen. Die 23 AoC-Zivilisationskräfte samt Profilisolation gegen EE sind im [deterministischen Erweiterungsmodell](weltraum.md) geprüft. Für die Kombination mit Forschung, Rundung und die historischen Vorgaben steht der Vergleich mit Gold-Edition-Partien noch aus.

## Wachtürme

Im [Editor](bilder/zivilisation-turm.jpg) unter „Gebäude, Mauern und Türme“ erhöht **Turmangriff** für drei Punkte den Schaden um 20 %. **Turmreichweite** kostet vier Punkte und erhöht die Schussweite um 20 %. Zusammen kosten sie mit dem Gruppenzuschlag zehn Punkte. Ein einfacher Turm verursacht dann 14 statt 12 Schaden und erreicht 10,8 statt 9 Meter. Der goldene Kreis am ausgewählten eigenen Turm zeigt die Schussweite. Die Sichtweite bleibt unverändert.

Der Rust-Kern berücksichtigt zuerst den Rang aus der Befestigungsforschung. Er rundet den erhöhten Schaden auf ganze Punkte und behält bei der Reichweite Nachkommastellen bei. Bergkampf wirkt anschließend. Die Vorschau für Turmbau I zeigt mit beiden Boni 20 Schaden und 10,8 Meter.

In beiden Gold-Archiven verweist Eintrag 4 auf Gruppe 15. Die Familie 37 des Wachturms ist enthalten, Familie 30 des Belagerungsturms ist ausgenommen. `node tools/check-civ-speed.mjs` prüft die Zuordnung und die Felder 1 und 5. Die Reihenfolge und Rundung im Original müssen noch in einer Vergleichspartie geprüft werden. `node --test tests/tower-civ.test.js` prüft alle Ränge, Reichweitengrenzen, Bergkampf, Vorschau, Spielstand und Replay.

## Gebäudelebenspunkte

Im [Editor](bilder/zivilisation-gebaeude.jpg) erhöht „Gebäude · Lebenspunkte“ die maximalen Lebenspunkte um 50 %. Der Bonus kostet allein elf Punkte. Zusammen mit beiden Turmboni kostet die Gruppe 27 Punkte. Das Stadtzentrum startet mit 6.000 statt 4.000 Lebenspunkten. Eine Kaserne mit der ersten Gebäudeforschung erreicht 3.375 Lebenspunkte. Eine Baustelle beginnt weiterhin mit einem Lebenspunkt.

Der Rust-Kern wendet den Bonus nach der Forschung an und rundet halbe Punkte auf. Ischtar verstärkt anschließend die fertigen Befestigungen. Bei einem Torumbau oder Besitzerwechsel bleibt der Anteil der verbliebenen Lebenspunkte bis auf Rundung erhalten. Die sechs Weltwunder erhalten den Zivilisationsbonus und bleiben von der Gebäudeforschung an der Universität ausgenommen.

In beiden lokalen Gold-Archiven nennt Eintrag 4 für Feld 2 den Faktor 0,5 und den Preis 0,11. Gruppe 15 umfasst die Familien 3, 37, 44 und 46, in AoC zusätzlich 59. `node tools/check-civ-speed.mjs` prüft die Zuordnung aller 24 spielbaren Gebäudetypen je Profil. Die Kombination mit Forschung und Ischtar sowie die Rundung sind Projektregeln bis zur Messung in einer Vergleichspartie. `node --test tests/building-civ.test.js` prüft Bau, Reparatur, Forschung, Ischtar, Torumbau, Bekehrung und gespeicherte Partien.

## Bauzeit und Baukosten

Im [Editor](bilder/zivilisation-baukosten.jpg) kostet die um 30 % kürzere Bauzeit vier Punkte und der Materialrabatt von 15 % elf Punkte. Gemeinsam kosten sie 18 Punkte. Für alle fünf Optionen der Gebäudegruppe fallen zusammen 63 Punkte an.

Ein Haus kostet mit Rabatt 43 Holz und 34 Stein. Die Grundbauzeit sinkt von 70 auf 49 Takte. Der Rust-Kern rundet die Zeit und die Menge jedes Rohstoffs einzeln auf die nächste ganze Zahl, bei halben Werten aufwärts. Die tatsächliche Fertigstellung hängt vom Anmarsch, der Arbeiterzahl und den Bauintervallen ab. Für Mauerzüge wird jedes Segment einzeln berechnet. Der Torumbau bleibt kostenlos. Nach einer Bekehrung gilt für Reparaturen der Preis des neuen Besitzers.

In beiden Gold-Archiven nennt Eintrag 4 für Bauzeit und Kosten die Felder 15 und 23. `node tools/check-civ-speed.mjs` vergleicht die Werte und Preise für alle 21 direkt baubaren Typen. Die Rundung, Reparaturkosten und Rückzahlungen sind bis zum Vergleich mit Originalpartien Projektregeln. `node --test tests/{build-cost-civ,bot-building-civ,repair-estimate}.test.js` prüft unter anderem die Preisgrenzen, freie Platzierung, Auftragsketten, Teilrückzahlung, Bekehrung und Replay.

## Bürgerreichweite

Im [Editor](bilder/zivilisation-buergerreichweite.jpg) unter „Bürger und Fischerboote“ kostet die Bürgerreichweite zwei Punkte. Mit Bürgerangriff kostet das Paar fünf Punkte. Die Reichweite für Angriffe und [Jagd](jagd.md) steigt von 2 auf 2,7 Meter ab dem Zielrand. Nach dem Erlegen gehen die Bürger zum Tier, um Fleisch aufzunehmen. Die Arbeitsdistanz und die Werte der Fischerboote bleiben unverändert.

In beiden Gold-Editionen stehen bei den Objekten 32 und 480 Reichweite 2 und Intervall 2. Feld 5 der Bürgergruppe nennt 35 % für zwei Punkte. Je drei Vorgaben verwenden den Bonus. Der lokale Abgleich läuft über `node tools/check-civ-speed.mjs`. Das Spiel verwendet die bestehende Zeitumrechnung für Landwaffen und löst den Treffer direkt aus. Die vier Takte zwischen Schüssen und die Behandlung der Jagd sind noch mit Originalpartien zu vergleichen.

`node --test tests/citizen-range.test.js` prüft die Reichweitengrenzen, Besitzer, Beute, Spielstände und Replays. Partien mit `ballistics:1` oder ohne diese Angabe behalten 0,7 Meter und zehn Takte. Bei Auswahl des neuen Bonus in einem wiederhergestellten Warteraum wechselt die Partie vor der ersten Replay-Aufzeichnung auf Version 2.

## Lokale Entwürfe prüfen

[Der Chromium-Test](../tests/civ-drafts.mjs) verwendet für EE und AoC dieselbe Browser-Sitzung und denselben Server. Er speichert je drei unterschiedliche Entwürfe im Editor und lädt sie nach einem Seitenwechsel erneut. Die Nummern beginnen bei null und bezeichnen die Positionen der Boni im Auswahlformat.

| Platz | Format | Geprüfte Positionen | Punkte EE / AoC |
|---|---|---|---|
| 1 | 8 | 31 und 32 sowie ein Wirtschaftsbonus | 24 / 26 |
| 2 | 11 | 63 und 64 sowie ein Wirtschaftsbonus | 14 / 16 |
| 3 | 20 | 95, 96 und 99 mit weiteren Boni bis zum Limit | 100 / 100 |

Bei 100 Punkten sperrt der Editor einen weiteren kostenpflichtigen Bonus. Ungültiges JSON, das falsche Profil, eine unpassende Formatversion, eine Überschreitung des Budgets oder ein unbekanntes Bit dürfen die Auswahl beim Laden nicht verändern. Erst nach „Übernehmen“ wird die Bereitschaft in der Lobby freigeschaltet. Die Anleitung zur [Browserprüfung](freigabe.md) beschreibt den Aufruf gegen den laufenden Server.

## Kastilien im freien Spiel

Die AoC-Vorlage 24 ergänzt die bisherigen Völker. Sie verwendet Format 16 und alle 100 Punkte. Rust prüft die drei Wörter zusammen mit Profil und Vorlagennummer. Die bisherigen Kennungen und Spielstände bleiben erhalten. Die Spanier tragen in VII und VIII ein [Wams mit Leinenkragen](modelle/live/costume-45.webp) und können in VII bis IX [Fernblick](voelker.md#berittene-aufklärung) einsetzen.

Grundlage sind die lokalen AoC-Tabellen Vorlagen (Eintrag 11) und Zivilisationen (Spain) sowie die Hinweise in readme_aoc.txt zu den spanischen Boni. Die eigene Auswahl umfasst Felder, Bürgertempo, berittene Schützen, Fernkampfinfanterie, Speerträger, Priester, Fregatten, Transporter und Türme. Die Seeboni sind eine Annäherung. Das Projekt trennt die Schiffsklassen und verteilt Angriff und Lebenspunkte auf Fregatten sowie den Preisnachlass auf Transporter. Mit Fregattenrabatt und zusätzlichen Transporter-Lebenspunkten käme der Entwurf auf 119 Punkte. Die Zuordnung der Felder 20 und 14 sowie ein Vergleich im laufenden Original bleiben offen.

Mit dem gebauten Kernel prüfen `node --test tests/civilizations.test.js tests/recon.test.js` das Budget, alle 96 Einzelbitänderungen und den Spielstand. `RECON_PRESET=24 LANG_RECON=en node tests/recon.mjs` prüft die Sicht in zwei Browsern mit Docker.
