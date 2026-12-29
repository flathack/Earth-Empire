# Gelände für neue Szenarien

Der Rust-Kern in `earth-sim::terrain` erzeugt Höhen, Startflächen und Rohstoffplätze für sieben Landschaften. Die bestehenden Partien verwenden weiterhin die bisherigen Fluss- und Ebenengeneratoren. Die Auswahl der neuen Landschaften in der Lobby, Wegfindung, 3D-Darstellung und Speicherung folgen in [#66](https://github.com/flathack/Earth-Empire/issues/66).

## Kartenatlas

Nach dem Compose-Start den [Atlas](http://127.0.0.1:8080/atlas.html?kind=1&size=2&seats=4&seed=42) öffnen. Landschaft, Größe, Spielerzahl und Startwert werden in der Adresse gespeichert. Bei gleichem Build erzeugt der Link dieselbe Karte. Die Ansicht zeigt die Höhen des Rust-Kerns als schattiertes Relief. Die Zahlen markieren Stadtzentren. Die Legende zählt die Vorkommen auf der gesamten Karte. Der Mauszeiger zeigt Weltkoordinaten und Höhe. Der Atlas erstellt keinen Spielraum und hat keinen Zugriff auf laufende Partien.

## Quellen und Grenzen

Das mitgelieferte Grundspielhandbuch, gedruckte Seite 28, beschreibt unter „Map Type“ und „Map Size“ die Landschaften und Größen. Die Spielerzahlen sind Empfehlungen. Die Ausnahme bei kleinsten Turnierinseln erlaubt Kontakt zum Kartenrand. Eine Häufigkeit für Winter und Wüste oder exakte Abmessungen lassen sich daraus nicht ableiten. Im Erweiterungshandbuch liegt noch kein unabhängiger Nachweis für dieselben Parameter vor.

| ID | Landschaft | Höhenfunktion der Version 3 |
| --- | --- | --- |
| 0 | Kontinent | Land mit umgebender Küste |
| 1 | Mittelmeer | Binnenmeer mit geschlossenem Landring |
| 2 | Hochland | Starke Höhenunterschiede ohne Wasser |
| 3 | Ebene | Flache Hügel ohne Wasser |
| 4 | Große Inseln | Breite Inseln um die Startorte |
| 5 | Kleine Inseln | Schmalere Inseln und eine freie Insel in der Mitte |
| 6 | Turnierinseln | Wasser am Rand ab Small, Randkontakt bei Tiny |

Für die Größen Tiny bis Gigantic verwenden wir vorläufig 128, 160, 208, 272, 352 und 448 Meter Seitenlänge. Die Klimakennungen 0, 1 und 2 stehen für gemäßigt, Winter und Wüste. Die Gewichtung 8 zu 1 zu 1 und die acht möglichen Richtungen der Startplätze sind eigene Testparameter. Unterschiede zu Originalpartien müssen noch gemessen werden.

## Verteilung

Jeder Platz erhält dieselbe Startausstattung wie auf der bisherigen Ebene mit Stadt, Kaserne, vier Bürgern, zwei Soldaten, Beeren, je einem Vorkommen von Stein, Eisen und Gold, zwölf Bäumen sowie Wild. Eine Fläche von 11,5 Metern Radius bleibt eben. Die Abstände der Startvorräte sind für alle Plätze einer Karte gleich. Zusätzliche Vorkommen und Baumgruppen hängen von Gelände und Größe ab. Die Zufallsströme für Waldformen, Startwald und Vorkommen sind getrennt. Die Verteilung außerhalb der Startorte ist asymmetrisch. Für jeden Start an einer Wasserkarte sucht der Generator in acht Richtungen einen Fischgrund mit mindestens einem halben Meter Tiefe und acht untergetauchten Nachbarpunkten.

Die Ressourcenfassung 2 und die Geländefassung 3 gelten für die Vorschau. Die alten Fluss- und Ebenenpartien behalten ihre bisherigen Regeln. Der Vergleich mit den Startmengen und Laufwegen der Gold Edition steht noch aus.

## Schnittstelle und Prüfung

`terrain_open(kind, size, seats, seed)` liefert die Breite oder 0 bei ungültigen Parametern. Pro WASM-Instanz ist eine Landschaft aktiv. `terrain_start(player, axis)` liefert die Koordinaten x und z über Achse 0 und 1. `terrain_climate()` liefert die Klimakennung. `terrain_height(x, z)` wertet beliebige Weltkoordinaten relativ zur Kartenmitte aus. Negative Höhen liegen unter Wasser. Ungültige Positionen liefern NaN. Das Abtasten für Tests schränkt die freie Gebäudeplatzierung nicht ein.

`terrain_rows()` erzeugt die Objektliste und gibt die Länge in 64-Bit-Gleitkommazahlen zurück. `terrain_ptr()` liefert den Zeiger auf Tripel aus Typnummer, x und z. Vor der nächsten Anfrage auslesen. Die ersten 24 Tripel pro Platz folgen der Reihenfolge des bisherigen Szenarios. Danach kommen die zusätzlichen Vorkommen, das Wild und gegebenenfalls Fisch.

`cargo test -p earth-sim --test supplies` prüft für 1.008 Konfigurationen Wiederholbarkeit, Abstände, Land- und Wasserflächen sowie Startmengen. `node tests/atlas.mjs` prüft die Ansicht auf Deutsch und Englisch, einen Sprachwechsel mit identischer Karte, den größten Startwert und das erneute Öffnen eines Links.

`cargo test -p earth-sim terrain` prüft Startumgebungen für 1 bis 8 Plätze, trockene Inlandskarten und Turniergrenzen. Nach dem Compose-Build vergleicht `node tests/kernel.mjs` für alle 42 Kombinationen je drei Startszenarien in Chromium und nativem Rust. Alle 36.414 Höhen, Klimakennungen und Startkoordinaten stimmten im ersten Lauf überein. Der zusätzliche Test `cargo test -p earth-sim --test terrain_access` prüft für zwei, fünf und acht Spieler die Landverbindungen, die Trennung der Startinseln und den Zugang zur Küste. In 126 Fällen sind die erwarteten Flächen auf jeweils 101 × 101 Höhenproben verbunden. Diese Stichprobe berücksichtigt noch keine Steigungsgrenzen, Einheitenradien oder Hafenabmessungen.
