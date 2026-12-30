# Laufzeituntersuchung der Gold Edition

Untersucht wurden einzelne x86-Routinen für direkte Treffer, Moral und die KI-Bedingung `CanDamageAttacker` in den beiden bereitgestellten Windows-Programmen. Die Tests laufen in einem CPU-Emulator. Die Engine verarbeitet kontrollierte Testzustände mit Werten der lokalen Datenbanken. Eine vollständige Partie, Grafik und Netzwerk waren nicht beteiligt.

## Ergebnisse

| Messung | Grundspiel | The Art of Conquest |
|---|---:|---:|
| Direkte Treffer, einschließlich Grenzfällen | 40 | 41 |
| Trampelschaden mit Eigentümer-, Schutz- und Positionswechsel | 900 | 900 |
| Moral- und Statusversuche | 112 | 112 |
| KI-Kombinationen aus Zielfamilie und Angriffsklasse | 3.740 | 4.080 |

### Direkter Treffer

1. Im untersuchten Pfad verhindern ein nicht positiver Angriff oder ein nicht positives Produkt der Matrixfaktoren den Trefferaufruf. Ein unzulässiges Ziel erhält hier keinen Mindestschaden.
2. Die Waffentabelle wird mit der Waffe des Ziels als Zeile und der Waffe des Angreifers als Spalte gelesen. In der zweiten Tabelle stehen die Zielfamilien in den Zeilen und die Angriffsklassen in den Spalten. Beide Prozentwerte werden als Faktoren verwendet.
3. Der Grundwert ist Angriff × Waffenfaktor × Familienfaktor. Davon wird der aktuelle Schutz des Ziels gegen die Waffe des Angreifers abgezogen. In der Erweiterung existiert zusätzlich ein bedingter Faktor vor dem Abzug. Mit dem getesteten Status steigt ein Wert von 28 auf 43, weil 30 vor dem Abzug von 2 mit 1,5 multipliziert wird. Die spielerische Bedeutung des Status ist offen.
4. Eine weitere Routine prüft die Objektklassen und eine vertikale Positionsdifferenz. Für die getestete Klasse 5 und ohne Spielerbonus lag der unveränderte Wert bei 28. Mit einer Differenz von +2 wurde daraus 42, mit −2 wurde daraus 22 bei Rundung zur nächsten Ganzzahl. Mit Angreiferklasse 1 blieb er in diesen drei Fällen 28. Die Testdifferenzen sind interne Koordinaten. Ein Rückschluss auf sichtbare Geländestufen wäre voreilig.
5. Die Umwandlung in einen Ganzzahlwert verwendet den x87-Rundungsmodus. Anschließend wird das Ergebnis in diesem Zweig auf mindestens 1 gesetzt. Regeln für eigene oder verbündete Ziele und der Trefferempfänger können es danach verändern.

**Beispiel.** Der Speerträger greift den Keulenkämpfer mit 15 Angriff an. Die Faktoren betragen 1,5 und 1,0, der eingesetzte Stichschutz ist 0. Aus 22,5 wird bei Rundung zur nächsten geraden Ganzzahl 22, bei Aufrundung 23. Der tatsächlich aktive Rundungsmodus einer vollständigen Partie wurde nicht gemessen.

### Moral und Status

Der gesondert untersuchte Empfänger verarbeitet den ganzzahligen Treffer. Im getesteten Moralzweig wird die Stufe auf 0 bis 10 begrenzt. Pro Stufe werden 10 Prozent des Eingangswerts für den Abzug angesetzt. Die Engine rundet den Abzug vor der Subtraktion. Die technische Begrenzung ist keine Aussage darüber, welche Moralstufen im normalen Spiel erreichbar sind.

- Bei 20 Punkten und fünf Stufen allgemeiner Moral bleiben 10 Punkte.
- Mit einem für den Versuch gesetzten Gebäudelimit von drei bleiben bei fünf angeforderten Stufen 14 Punkte.
- Bei einer Heldenquelle mit fünf Stufen bleiben 10 Punkte, bei einer Quelle mit null Lebenspunkten bleiben 20.
- Zwei einzeln aktivierte Statusfelder verändern 20 Punkte ohne Moral auf 4 bzw. 32. Zusammen ergeben sie 16. Diese Beobachtung betrifft die getesteten Felder, nicht jede Art von Schutz oder Schadensbonus.

Die 1-Punkt-Grenze liegt vor diesen Effekten. Als Endwert können im Empfängertest auch 0 Punkte auftreten. Mehrere gleichzeitig wirkende Moralquellen und die endgültige Verbuchung von Lebenspunkten sind nicht abgedeckt.

### Gegenwehr der Einheiten-KI

Die reguläre Bedingung `CanDamageAttacker` wurde über den Bedingungscode der Engine ausgeführt. Bei vorhandenem und als gültig markiertem Gegenüber stimmte für alle 7.820 Tabellenpositionen das Ergebnis mit dem Test auf einen Familienwert ungleich null überein. Das schließt reservierte Spalten ein. Ohne Angreiferreferenz ergab eine zusätzliche Kontrolle in jeder Ausgabe falsch. Die Bedingung vergleicht an dieser Stelle weder Rüstung noch den erwarteten Endschaden. Sicht, Wegfindung, Zielauswahl und strategische Entscheidungen sind andere Verarbeitungsschritte.

## Prüfgrenzen und Nachvollziehbarkeit

Die Tests verwenden die reguläre Familienmatrix, getrennte gegnerische Spieler, simulierte positive Zielgültigkeit und neutrale Spielerboni. Die Schutzfelder sind aus den lokalen Tabellen als Startwerte eingesetzt oder für Grenztests überschrieben. Die Trefferreihe endet direkt an der Übergabe an den Empfänger. Die Moralreihe beginnt separat mit definierten Eingabewerten. Dadurch lassen sich einzelne Schritte überprüfen. Es gibt keine Messung des vollständigen Ablaufs vom Angriffsbefehl bis zum sichtbaren Verlust von Lebenspunkten.

Der lokale Katalog enthält die Tabellen Treffer, Moral und KI-Test. Das Prüfskript und alle Messreihen liegen im nicht versionierten Ordner `local/recherche`. Der Bericht enthält keine Programmdateien.

## Trampelschaden des Kriegselefanten

Der EE-Technologiebaum (Seite 2, Stall) nennt Trampelschaden und Shock. Die Objektwerte und die isoliert ausgeführte Trefferberechnung beider Gold-Versionen ergeben für Objekt 13 Angriff 23, Angriffsklasse 6 und Waffe 5 (Missile). Der Versuch variiert gezielt den Schutz dieser Waffe. Der Radius beträgt 1,1 um den Angreifer. Die Position des direkten Ziels bestimmt den Mittelpunkt nicht.

Pro Profil wurden 15 Zieltypen an zehn Positionen mit zwei Eigentümerverhältnissen und drei Schutzwerten geprüft. Die folgende Auswahl zeigt den LP-Verlust bei einem fremden Ziel in einem Meter Entfernung ohne weitere Boni.

| Ziel | Schutz 0 | Schutz 5 |
|---|---:|---:|
| Bürger, Speerträger, Kriegselefant | 23 | 18 |
| Stall, Stadtzentrum, Haus | 34 | 30 |
| Mauer, Tor | 80 | 76 |
| Turm | 69 | 64 |

Vom Ursprung aus verursachen 0,25 und 1,099 axial sowie (0,77 / 0,77) denselben Schaden. 1,1 und 1,101 axial sowie (0,78 / 0,78) liegen außerhalb. Die Positionen und das Radiusquadrat werden mit einfacher Genauigkeit gespeichert. Die Distanzberechnung verwendet diese Werte mit doppelter Genauigkeit. Dadurch kann das Ergebnis exakt am Rand je nach Ausgangskoordinate wechseln.

Eigene Ziele blieben verschont. In einem separaten Versuch mit vier Zieltypen änderte eine Variation der Beziehungswerte 0, 1 und 2 in beiden Richtungen bei fremdem Eigentümer den Schaden nicht. Die Simulation erlaubt daher auch Kollateralschaden bei Verbündeten. Das direkte Ziel wird vor dem Umgebungstest registriert und nur einmal getroffen.

**Grenze der Messung** – Die lokale CPU-Emulation liefert künstliche Kandidaten an die Trefferberechnung. Sie überprüft weder die vollständige räumliche Vorauswahl des Originals noch das Verhalten in einer laufenden Mehrspielerpartie. Die Behandlung verbündeter Einheiten im kompletten Spiel bleibt zu überprüfen.

Nach dem WASM-Build vergleicht `node tools/check-trample.mjs` den Rust-Kontaktindex und die Schadensberechnung mit 1.800 lokalen Messwerten aus `build/trample297.json`. Die private Messung erfolgt mit `python local/recherche/trample297.py "/pfad/zur/Empire Earth Gold"` in der Forschungsumgebung. Die öffentlichen Regressionstests in `tests/trample.test.js` benötigen keine Originaldateien.
