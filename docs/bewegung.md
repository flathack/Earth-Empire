# Bewegungsversuch auf der Flusskarte
## Ausgangsmessung ohne Ausweichen

`node tools/bench-movement.mjs` führt pro Fall einen Warmlauf und fünf Messungen mit dem Servercode aus. Das Gelände bleibt erhalten, die Startgebäude und Rohstoffquellen werden entfernt. Die Gruppen wechseln zwischen Bürgern und Soldaten mit 0,36 und 0,45 Längeneinheiten pro Schritt. Der Einzelversuch nutzt einen Bürger. Das Rechteck mit 1,25 Abstand startet um (−29, 26). Ein gemeinsamer Befehl bewegt es nach (29, 26) oder über die Brücke nach (29, −26). Die letzte Reihe ist zentriert. Die Einheiten behalten ihre Zielplätze nach Erstellungsreihenfolge und laufen auf dem Weg unabhängig voneinander.

Messung auf Ryzen 7 7800X3D unter Node 26.8.1. Die Ankunftszeiten sind Schritte bei 10 Hz. Die CPU-Spalte enthält die Prozesszeit für den ganzen Versuch einschließlich Messlogik. Die letzte Spalte misst nur den längsten einzelnen Aufruf von step in verstrichener Zeit. Beide Zeitspalten zeigen den Median der fünf Durchgänge. Netzwerk und Grafik laufen dabei nicht.

| Strecke | Anzahl | Erste | Median | P95 | Letzte | Doppelbelegungen | CPU ms | Spitze ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ufer | 1 | 163 | 163 | 163 | 163 | 0 | 1,52 | 0,22 |
| Ufer | 20 | 130 | 130 | 163 | 163 | 0 | 7,11 | 0,43 |
| Ufer | 200 | 130 | 130 | 163 | 163 | 39 | 39,96 | 1,46 |
| Brücke | 1 | 218 | 218 | 218 | 218 | 0 | 0,77 | 0,01 |
| Brücke | 20 | 175 | 175 | 218 | 218 | 0 | 8,29 | 1,72 |
| Brücke | 200 | 175 | 182 | 223 | 227 | 6 | 38,82 | 1,36 |

Alle haben ihren vorgesehenen Platz bis auf 0,011 erreicht. Niemand stand vor der Ankunft zehn aufeinanderfolgende Schritte still. Ankunftsstatistiken und Doppelbelegungen waren über fünf Wiederholungen gleich. Pro Schritt zählt jede zusätzliche Einheit auf einer auf drei Nachkommastellen gerundeten Position als Doppelbelegung. Damit werden nur sehr starke Überlappungen sichtbar. [Issue 35](https://github.com/flathack/Dawn-to-Orbit/issues/35) verfolgt den Fehler. Gegenverkehr, Tore und Formationswechsel sind noch separat zu prüfen.

## Gruppenbewegung in neuen Räumen

Rechtsklick auf die Minikarte bewegt ausgewählte Einheiten. Bei einem Produktionsgebäude setzt derselbe Klick den Sammelpunkt. Die Aufstellung nutzt jetzt 1,65 Abstand am Ziel, damit eine Einheit zwischen zwei angekommenen Nachbarn passieren kann. Am Kartenrand verschiebt sich die gesamte Aufstellung nach innen. Auf der Brücke passen bis zu sechs Spalten nebeneinander. Weitere Aufstellungen aus der [Recherche](recherche/bewegung.md) stehen noch aus.

Für Gruppen auf dem Weg zum anderen Ufer gibt es je Richtung fünf versetzte Wege. Die Zielplätze werden erst nach dem Übergang eingenommen. Ein räumliches Raster begrenzt die Nachbarsuche bei Bewegungsbefehlen und beim Anlaufen zum Angriff. Einheiten versuchen zuerst den direkten Schritt, dann Ausweichwinkel, kürzere Schritte oder Warten. Nach wiederholtem Anlaufen gegen stehende Einheiten wird lokal ein Umweg gesucht. Ein bereits besetzter Zielpunkt stoppt die Einheit in der Nähe. Alte Spielstände ohne Feld `movement` behalten das bisherige Verhalten. In neuen Partien verhindern unbegonnene, für Gegner unsichtbare Fundamente keine Niederlage mehr.

### Zweite Messung mit Gegenverkehr

Das Werkzeug vergleicht beide Versionen im gleichen Prozess. Gegenverkehr teilt die Gruppe zu gleichen Teilen auf beide Ufer auf. In jeder der fünf Wiederholungen prüft es die Positionen aller Einheiten pro Simulationsschritt per Prüfsumme. Die alte Version dient als Vergleich. Nicht reproduzierbare Läufe in beiden Versionen sowie Kollisionen und verfehlte Ziele im neuen Modus setzen den Rückgabewert auf 1.

| Strecke | Anzahl | Erste | Median | P95 | Letzte | Längste Pause | CPU ms | Spitze ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ufer | 1 | 163 | 163 | 163 | 163 | 0 | 0,80 | 0,02 |
| Ufer | 20 | 129 | 132 | 170 | 170 | 1 | 13,59 | 0,34 |
| Ufer | 200 | 126 | 155 | 172 | 176 | 1 | 35,94 | 0,65 |
| Brücke | 1 | 218 | 218 | 218 | 218 | 0 | 0,41 | <0,01 |
| Brücke | 20 | 184 | 199 | 241 | 243 | 1 | 4,54 | 0,16 |
| Brücke | 200 | 187 | 263 | 333 | 385 | 6 | 79,47 | 1,10 |
| Gegenverkehr | 20 | 183 | 191 | 233 | 234 | 0 | 3,66 | 0,10 |
| Gegenverkehr | 200 | 186 | 238 | 274 | 298 | 2 | 52,61 | 0,55 |

Bei 200 Einheiten unterschritten zuvor am Ufer 6.181, auf der Brücke 27.364 und im Gegenverkehr 18.961 Paare über die Schritte summiert den Abstand 0,70. Jetzt blieb der Abstand in allen acht Versuchen gewahrt. Im Gegenverkehr stieg die Ankunft der letzten Einheit von 222 auf 298 Schritte. Die CPU-Zeit inklusive Messung stieg von 19,83 auf 52,61 ms. Bei einseitiger Überquerung stieg sie von 26,59 auf 79,47 ms, die letzte Ankunft von 227 auf 385 Schritte. Hier ist die Aufteilung nach Richtung bei freier Gegenfahrbahn noch ineffizient.

Die Abstände gelten für die gemessenen Schritte. Zwischenpositionen, Arbeiter auf Sammelwegen, bereits ineinander stehende Einheiten und alle denkbaren Blockaden sind damit nicht abgedeckt. Die Größen, Abstände und Ausweichwinkel sind eigene Szenariowerte. Die Messung belegt keine Bildrate und keine Übereinstimmung der Laufzeiten mit der Referenz.

`node tests/traffic.mjs` schickt in Chromium vier Bürger per Rechtsklick auf die Minikarte über die Brücke und prüft jeden Zielplatz. Die Aufnahmen liegen lokal unter `build/traffic/`. `node tests/rally.mjs` prüft die Sammelpunkte der Gebäude. Die Spielstände aus beiden früheren Bauversionen werden mit dem ursprünglichen Bewegungsverhalten wiedergegeben.

## Formationen und Wegpunkte

Die Aufstellungen und Befehle orientieren sich an der [Recherche zu beiden Profilen](recherche/bewegung.md). Die Auswahl gilt für die nächsten Marschbefehle der ausgewählten Einheiten und wird mit dem Spielstand gespeichert. Laufende Bewegungen behalten ihre Ziele. Unterschiedliche Vorgaben in einer Auswahl ergeben für den nächsten gemeinsamen Marsch eine kurze Linie.

| Eingabe | Wirkung |
| --- | --- |
| M oder Auswahlfeld | Kurze, lange, lockere oder versetzte Linie, tiefer oder flacher Keil, Kreis nach vorn oder außen |
| Rechts ziehen | Am Ziel beginnen, in Blickrichtung ziehen. Ringe markieren Zielplätze, Dreiecke die Blickrichtung. Beim Loslassen erhält der Server Ziel und Winkel. |
| Umschalt + Rechtsklick | Wegpunkt an laufende Bewegung anhängen. Ohne Umschalt wird die Route ersetzt. Die Minikarte unterstützt beide Varianten. |
| Strg + Rechtsklick auf Gelände | Vorrücken. Der nächste angreifbare Gegner in eigener Sicht und Waffenreichweite wird angegriffen. Verlässt er die Reichweite, setzt die Einheit den Marsch fort. |
| Patrouille und Linksklick | Zwischen Ausgangspunkt und Ziel pendeln, unterwegs Gegner in Waffenreichweite angreifen. Umschalt beim Setzen hängt die Patrouille an eine Route an. |
| Bewachen oder Alt + G | Den aktuellen Standort schützen und nach dem Einsatz zurückkehren. |
| P | Anhalten und Wegpunkte löschen. Ein direkter Angriff auf einen bestimmten Gegner läuft gemäß Handbuch S. 109 weiter. |

Die Vorschau zeigt die gewünschte Aufstellung. Der Server entscheidet über belegte Plätze. Ohne vorgegebene Richtung schaut die Gruppe vom bisherigen Schwerpunkt zum neuen Ziel. Die Brücke begrenzt die Aufstellung auf höchstens sechs Spalten, auch bei einer Kreisformation. Der Abstand von 1,70 bzw. 2,20 in lockerer Aufstellung, die Ringgrößen, die Zielpriorität beim Vorrücken und das Limit von 32 zusätzlichen Wegpunkten sind eigene Entscheidungen. Gruppentempo und Zusammenhalt bei Rechtsziehen erfordern noch Vergleichsmessungen. Die Aufstellung kann sich auf dem Weg auseinanderziehen.

## Dritte Messung mit flexibler Brückenbreite

Einseitige Gruppen verwenden die ganze verfügbare Breite. Bei Gegenverkehr ordnen sich noch nicht eingefahrene Einheiten auf ihrer Richtungshälfte ein. Bereits auf der Brücke laufende Einheiten behalten ihre Spur. Falls Vorwärts- und Seitenschritte mehrfach scheitern, kann ein kurzer Rückwärtsschritt Platz schaffen. Spielstände der ersten und zweiten Bewegungsfassung behalten ihre frühere Spurwahl.

Vergleich mit je 200 Einheiten auf derselben Maschine und jeweils fünf Wiederholungen. Zeiten in Simulationsschritten bei 10 Hz. Die CPU-Zeit enthält die Messlogik und schwankt mit der Systemlast.

| Versuch | Letzte Ankunft | Wartezeit P95 | Längste Pause | CPU ms | Spitze ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Einseitig, bisherige fünf Spuren | 385 | 21 | 6 | 89,79 | 1,65 |
| Einseitig, volle Breite | 280 | 4 | 2 | 50,43 | 0,37 |
| Gegenverkehr ab Start | 298 | 5 | 2 | 59,14 | 0,66 |
| Gegengruppe startet beim Einfahren in Schritt 73 | 316 | 12 | 7 | 61,78 | 1,26 |

Die zusätzliche Zeitreihe startet die näher am Übergang aufgestellte zweite Gruppe in Schritt 50 bis 100 in Fünferschritten. Alle elf Fälle wurden zweimal mit identischen Pfaden und Endständen abgespielt. Alle erreichten ihren Zielplatz bei mindestens 0,70 Abstand. Bei Start in Schritt 85 und 90 lag die letzte Ankunft in Schritt 654 und 657. Diese zwei Fälle überschreiten die 600 Schritte des Hauptversuchs. Der Zusatztest meldet diese Fälle eigens und beobachtet bis zu 900 Schritte. Die längste einzelne Pause betrug 91 Schritte.

Die Prüfungen stehen in `tests/bridge.test.js`, `tests/formations.test.js`, `tests/march.test.js` und `tools/bench-movement.mjs`. Der Chromium-Test `node tests/traffic.mjs` prüft zusätzlich die Kreisformation nach außen, Rechtsziehen, Vorrücken, Anhängen, Anhalten und Neuladen.

## Vierte Messung bei versetztem Gegenverkehr

In Fassung 3 querten ausfahrende Einheiten die Zufahrt der zweiten Gruppe. Beim Start in Schritt 85 wartete eine Einheit nahe (3,15 / −6,71) insgesamt 91 Schritte am Stück. Fassung 4 hält bei einer bereits belegten Brücke die Einfahrt bis zur Mitte bei, ordnet die Gruppe zur Ausfahrt auf ihrer Richtungshälfte ein und fächert sie erst hinter der Rampe zum Ziel auf. Die zusätzliche Führung reicht höchstens bis zum Betrag 12 auf der Z-Achse.

Im Vergleich mit Fassung 3 erreichten alle 200 Einheiten in den elf versetzten Fällen ihre Zielplätze nach 309 bis 347 Schritten. Die längste Pause sank auf sechs Schritte. Start in Schritt 85 und 90 ergab 344 bzw. 342 Schritte bis zur letzten Ankunft. Der Mindestabstand blieb über 0,70. Die einseitige Querung blieb bei 280, der gleichzeitige Gegenverkehr bei 298 Schritten. Der Test bricht jetzt bei einer letzten Ankunft ab Schritt 600 oder einer ausbleibenden Verbesserung der längsten Pause mit Fehler ab. Wiedergaben der Fassungen 1 bis 3 behalten ihre bisherigen Regeln.

## Umwege um stehende Einheiten

Nach drei blockierten Schritten entscheidet [earth-sim](../crates/earth-sim/src/navigation/avoid.rs) bei freigegebener Suche, ob die Einheit einen lokalen Umweg braucht. Der Host übergibt die aktuellen Positionen der Gebäude und der lebenden Landeinheiten ohne Auftrag. Dadurch zählen auch Bürger, die erst im laufenden Takt stehen geblieben sind.

- Nur stehende Einheiten unter 4 m Abstand werden zu vorübergehenden Hindernissen.
- Der Marsch endet, wenn dieselbe Einheit weniger als 0,70 m vom Endziel und weniger als 1,16 m vom Marschierenden entfernt steht.
- Ein besetzter Zwischenpunkt führt ab Fassung 5 zur Suche nach einem Weg bis zum Endziel. Der alte Weg entfällt erst bei Erfolg. Auch eine erfolglose Suche verbraucht die Freigabe.
- Bei freiem Zwischenpunkt und versperrter Verbindung gilt der Umweg nur bis zu diesem Zwischenpunkt.

Für #389 stimmten alle 82 Abläufe aus `tools/bench-movement.mjs` mit f242ac9 überein, einschließlich der Positionsprüfsummen. `tests/avoid-idle.test.js` prüft unter anderem die Suche auf generiertem Gelände. Mit `EARTH_URL=http://127.0.0.1:8081 node tests/avoid-idle.mjs` lassen sich beide Profile im Browser prüfen. Beim Marsch zum benachbarten Bürger betrug der Endabstand vor und nach dem Neuladen rund 0,758 m.

## Belegte Hausecke in Fassung 5

Ein Haus bei (27, 0) versperrt den geraden Weg von (31, −11) nach (25, 11). Der Bauarbeiter steht nach dem Bau bei (29,25 / 0). Er belegt den ersten Zwischenpunkt des normalen Weges. Nach drei blockierten Schritten berechnet `earth-sim` einen Weg zum eigentlichen Ziel. Dabei behandelt der Kern den stehenden Bürger und das Haus als Hindernisse und prüft die gesamte Länge jeder Verbindung. Die Reihenfolge der [in Rust erzeugten Knoten](umwege.md#stützpunkte-an-gebäuden-und-ufern) entscheidet bei gleich guten Wegen. Ein lokaler Umweg behält zusätzliche Hindernisse nur für die Dauer dieser Suche.

`cargo test -p earth-sim navigation` prüft die Geometrie, die Ufergrenzen und den Umweg. `npm test` spielt die Bewegung in `tests/plains-movement.test.js` auf der Ebene und um 20 Einheiten entlang der Z-Achse versetzt auf der Flusskarte durch. Nach Schritt 32 lädt der Test den blockierten Auftrag, nach Schritt 33 den neu geplanten Weg. Beide Läufe stimmen bis Schritt 150 mit der ununterbrochenen Partie und am Ende mit dem Replay überein.

In Fassung 5 erreicht der Bürger das Ziel auf beiden Karten nach 77 Schritten. Der kleinste Abstand zum stehenden Bürger beträgt rund 0,703, zum Hauszentrum rund 2,148. Die Grenzen liegen bei 0,70 und 2,00. Der Bauarbeiter bleibt stehen. Fassung 4 bleibt im selben Versuch auch nach 150 Schritten an der Ecke hängen. Alte Aufzeichnungen behalten dieses Verhalten. Der Lader akzeptiert frühere Spielstände ohne Bewegungsversion und die Fassungen 1 bis 5. Spielstand und Replay müssen dieselbe Fassung verwenden.

Die Werte vergleichen den Rust-Kern mit dem bisherigen Projektstand. Für diesen Weg liegt keine Messung aus dem Originalspiel vor. `node tools/bench-movement.mjs` und `node tests/traffic.mjs` prüfen zusätzlich Gruppen, Brückenverkehr und das Neuladen im Browser.

## Ausweichen im Rust-Kern

`earth-sim` prüft die Schrittziele gegen benachbarte Einheiten. Die Reihenfolge der Winkel und Schrittlängen ist fest. Seit #369 verwaltet Rust die Nachbarsuche. Der Server prüft das Gelände. Lehnt er einen Vorschlag ab, setzt der Kern die Suche beim nächsten Winkel fort. Ab Bewegungsversion 3 dürfen Marschbefehle nach drei erfolglosen Schritten rückwärts ausweichen. Ältere Aufträge warten weiter. Der Test in `tests/traffic.test.js` prüft dieses Verhalten für die Fassungen 1 bis 5 und ein dauerhaft besetztes Ziel.

`node tools/bench-movement.mjs build/traffic.json` speichert zusätzlich die Prüfsummen der Wege einschließlich des Endzustands. Gegenüber `c969c48` stimmen alle 62 Prüfsummen überein. Das umfasst zehn Hauptfälle mit vier Regelfassungen und elf versetzte Starts mit je zwei Fassungen. Die folgenden Werte zeigen die aktuelle Fassung. Alle Einheiten erreichen ihre Zielplätze ohne Doppelbelegung. Der Mindestabstand gilt für die Positionen nach jedem Simulationsschritt.

Ryzen 9 9900X3D, Node 24.22.3, ein Warmlauf und fünf Messungen. Ankunft und längste Pause in Schritten bei 10 Hz. CPU bezeichnet den Median der Prozesszeit einschließlich Messung in Millisekunden. Die Spitze ist der höchste gemessene Zeitbedarf eines einzelnen Simulationsschritts über alle fünf Läufe in Millisekunden. JS bezeichnet das bisherige Ausweichen und Rust den WASM-Aufruf auf demselben Server.

| Strecke | Anzahl | Letzte Ankunft | Pause | Mindestabstand | CPU JS | CPU Rust | Spitze JS | Spitze Rust |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ufer | 1 | 163 | 0 | – | 0,46 | 0,49 | 0,090 | 0,071 |
| Ufer | 20 | 170 | 1 | 0,7002669 | 5,36 | 5,09 | 0,818 | 0,360 |
| Ufer | 200 | 176 | 1 | 0,7001145 | 23,73 | 29,31 | 0,725 | 0,963 |
| Brücke | 1 | 218 | 0 | – | 0,21 | 0,22 | 0,005 | 0,004 |
| Brücke | 20 | 237 | 1 | 0,7000624 | 3,05 | 3,00 | 0,164 | 0,359 |
| Brücke | 200 | 280 | 2 | 0,7000017 | 41,59 | 40,04 | 0,604 | 0,784 |
| Gegenverkehr | 20 | 234 | 0 | 0,7001474 | 2,98 | 3,20 | 0,110 | 0,233 |
| Gegenverkehr | 200 | 298 | 2 | 0,7000034 | 46,03 | 45,61 | 0,555 | 0,917 |
| Später Gegenverkehr | 20 | 270 | 1 | 0,7001101 | 2,86 | 3,26 | 0,137 | 0,191 |
| Später Gegenverkehr | 200 | 339 | 4 | 0,7000025 | 46,27 | 44,16 | 1,173 | 0,701 |

Die Laufzeiten schwanken mit der Systemlast. Die Messung belegt gleiche Wege im Projekt. Für die Abstände und Wartezeiten der Gold Edition fehlen Messwerte.

## Brückenbreite und Ausfahrt in Fassung 6

`earth-sim` berechnet die fünf Richtungsbahnen und die breiten Spalten aus der Aufstellung. Sie liegen höchstens 4,5 Einheiten neben der Mitte. Ist ihr Abstand bei einseitigem Verkehr kleiner als der Körperdurchmesser 0,70, fächert die Gruppe versetzt auf. Eine Spalte auf der Zielseite biegt bei einem Abstand von 6 zur Brückenmitte ab, eine kreuzende bei 8. Die mittlere Spalte bleibt bei 7. Das Ziel selbst begrenzt den Auslauf. Bei einem Wechsel auf die Gegenverkehrsführung hat deren verlängerte Ausfahrt Vorrang.

Neue Partien verwenden Bewegungsversion 6. Nur abweichende Ausfahrten erscheinen als `laneExit` im Auftrag. Beim Aufgeben der Spur fällt das Feld weg. Die Speicherformate v1 und v2 behalten die Bewegungsversion einer geladenen Partie. Die Vergleichsläufe mit den bisherigen Regeln ergaben dieselben 62 Weg- und Endprüfsummen wie vor der Umstellung. `tests/bridge.test.js` lädt zusätzlich die 200er-Gruppe mitten auf dem Weg und prüft jeden Zielplatz und den vollständigen Endzustand.

Messung mit `node tools/bench-movement.mjs build/report91.json` unter Node 24.22.3 auf Ryzen 9 9900X3D. Je 200 Einheiten, Schritte bei 10 Hz. CPU-Zeit und längster Schritt sind die Mediane aus fünf Läufen nach einem Warmlauf.

| Fall | Letzte Ankunft | Wartezeit P95 | Längste Pause | CPU ms | Spitze ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Einseitig, Fassung 1 | 385 | 21 | 6 | 62,27 | 1,04 |
| Einseitig, Fassung 5 | 280 | 4 | 2 | 39,25 | 0,38 |
| Einseitig, Fassung 6 | 279 | 4 | 3 | 39,79 | 0,46 |
| Gleichzeitiger Gegenverkehr, Fassung 6 | 298 | 5 | 2 | 44,36 | 0,52 |
| Gegenverkehr ab Schritt 73, Fassung 6 | 339 | 8 | 4 | 45,28 | 0,63 |

Die letzte Ankunft verbessert sich bei 200 gleichgerichteten Einheiten um einen Schritt gegenüber Fassung 5, die längste Pause steigt um einen Schritt. Die beiden Gegenverkehrszeiten bleiben gleich. Alle Zielplätze wurden erreicht, ohne doppelte Positionen oder Abstände unter 0,70 je Schritt. Bei 20 Einheiten bleibt die letzte Ankunft bei 237. In der Versuchsreihe mit 170 Einheiten war die gestaffelte Ausfahrt zehn Schritte langsamer, mit 190 Einheiten acht Schritte schneller. Eine allgemeine Beschleunigung lässt sich daraus nicht ableiten. Für einen Vergleich mit der Gold Edition fehlen gemessene Wege.

## Engstelle bei spätem Gegenverkehr

Beim Start der Gegengruppe in Schritt 85 blieb in `fd037a0` eine Einheit zwischen den Schritten 207 und 297 bei (3,152 / −6,708) stehen. Am Ende dieser Pause standen sechs Nachbarn im Abstand unter 1,16, davon drei mit Zielen am anderen Ufer. Ausfahrende Einheiten kreuzten die einfahrende Kolonne. Der Rust-Test `delayed_group_85` verwendet die tatsächlichen Positionen vor der Platzreservierung. Bei Schritt 294 ist auch ein Rückwärtsschritt blockiert. Bei Schritt 298 öffnet sich ein Ausweg.

Der Rust-Kern hält bei spätem Gegenverkehr die Einfahrt bis einschließlich der Mitte frei von Spurwechseln. Danach nutzt jede Richtung ihre eigene Hälfte. Der Auslauf endet spätestens zwölf Einheiten von der Mitte entfernt oder am näheren Ziel. Die vorhandenen Bewegungsregeln bleiben erhalten. Die 72 Prüfsummen der Wege und Endstände stimmen vor und nach diesem Port überein.

Die elf versetzten Starts mit je 200 Einheiten vergleichen den archivierten Stand mit Bewegungsversion 6. Alle erreichten ihren Zielplatz bei mindestens 0,70 Abstand pro Schritt. Zwei Läufe je Start stimmen in der aktuellen Fassung überein. Die einseitige Querung bleibt bei 279 Schritten.

| Start | Letzte Ankunft fd037a0 | Letzte Ankunft v6 | Längste Pause fd037a0 | Längste Pause v6 |
| ---: | ---: | ---: | ---: | ---: |
| 50 | 309 | 309 | 3 | 3 |
| 55 | 341 | 341 | 6 | 6 |
| 60 | 332 | 332 | 3 | 3 |
| 65 | 347 | 347 | 5 | 5 |
| 70 | 330 | 330 | 5 | 5 |
| 75 | 444 | 346 | 30 | 5 |
| 80 | 536 | 323 | 31 | 3 |
| 85 | 654 | 344 | 91 | 3 |
| 90 | 657 | 342 | 51 | 5 |
| 95 | 514 | 324 | 51 | 6 |
| 100 | 576 | 340 | 87 | 3 |

`node tools/bench-movement.mjs build/report.json` prüft die historischen Positionsfolgen und schreibt die Positionen und Nachbarn der längsten Pausen in den Bericht. Der Test schlägt bei mehr als sechs Schritten Stillstand oder einer letzten Ankunft ab Schritt 600 fehl. Die historischen Werte lassen sich unabhängig neu erzeugen.

```sh
base=$(mktemp -d)
git archive fd037a0 src web tools package.json | tar -x -C "$base"
cp tools/bench-movement.mjs "$base/tools/"
node "$base/tools/bench-movement.mjs" --reference > build/delays.json
cmp tools/delays-fd037a0.json build/delays.json
```

Der Vergleich erfasst die Projektversionen auf der Flusskarte. Für versetzte Starts im Originalspiel liegen keine entsprechenden Messreihen vor.

## Patrouille und Bewachen in Bewegungsversion 7

Neue Partien bieten die beiden Befehle für Bürger und Soldaten an. Der Server lehnt sie für ältere Bewegungsfassungen ab. Die Ziele werden in der Reihenfolge der Einheiten im Spielzustand vergeben, unabhängig von der Auswahlreihenfolge. Die Wegsuche verwendet die feste Reihenfolge der Knoten. Die Platzreservierung verarbeitet frühere und spätere Nachbarn in der Reihenfolge des Simulationsschritts. Bei gleich weit entfernten Gegnern bleibt der erste zulässige Kontakt ausgewählt.

Jede Einheit merkt sich beim Patrouillieren ihren eigenen Ausgangspunkt und den zugewiesenen Zielplatz. Eine neue Formation verändert bereits vergebene Zielplätze nicht. Ein angehängter Wegpunkt hat bei Ankunft Vorrang vor der Umkehr. Bewachen ersetzt die bisherige Route. Der [Rust-Kern](../crates/earth-sim/src/march.rs) bewertet den Gegnerabstand relativ zur Einheit und begrenzt die Verfolgung auf Ziele im Umkreis von zwölf Metern um den Posten. Zusätzlich ist eigene Sicht erforderlich. Geht der Kontakt verloren oder stirbt der Gegner, kehrt die Wache zurück. Die zwölf Meter sind ein Szenariowert. Die [Quelle zur Haltung](recherche/bewegung.md) nennt keine gemessene Entfernung.

### Lastfälle

`node tools/bench-movement.mjs build/report.json` vergleicht die vollständigen Positionsfolgen mit Version 6. Alle zehn Grundfälle und die elf verspäteten Starts blieben identisch. Bei den verzögerten Starts lag die letzte Ankunft spätestens bei Schritt 347. Die Tabelle zeigt Schritte bei 10 Hz und den Median der Prozesszeit von fünf Durchläufen einschließlich Prüflogik in Millisekunden. Node 24.22.3 auf Ryzen 9 9900X3D unter Linux. Die Zeitwerte hängen von der übrigen Last ab.

| Strecke | Einheiten | Erste | Median | p95 | Letzte | Längste Pause | CPU v6 | CPU v7 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Ufer | 1 | 163 | 163 | 163 | 163 | 0 | 0,19 | 0,45 |
| Ufer | 20 | 129 | 132 | 170 | 170 | 1 | 5,27 | 4,13 |
| Ufer | 200 | 126 | 155 | 172 | 176 | 1 | 24,25 | 22,11 |
| Brücke | 1 | 218 | 218 | 218 | 218 | 0 | 0,20 | 0,20 |
| Brücke | 20 | 183 | 198 | 234 | 237 | 1 | 2,71 | 2,77 |
| Brücke | 200 | 186 | 239 | 267 | 279 | 3 | 38,66 | 38,52 |

`node --test tests/march.test.js tests/patrol.test.js` prüft acht Aufstellungen, Vorrücken, Abbruch, Patrouille und Bewachen einschließlich Wiederholung und Laden. Ein Bürger und ein Soldat mit 0,36 und 0,45 Metern pro Schritt passieren einen Tordurchgang zwischen zwei Häusern. Weitere Fälle belegen einen Zielplatz und entfernen während des Marsches ein Hindernis. [Fertige Tore](bauen.md#befestigungen) lassen die eigene Seite und gegenseitig Verbündete passieren. Die Patrouille auf einer generierten Karte verläuft außerhalb des alten 100-Meter-Quadrats.

`node tests/traffic.mjs` prüft die Bedienung in Chromium mit Docker, darunter eine Kreisformation, Ausrichtung, Wegpunkte, Patrouille, Bewachen, Anhalten und Wiedereinstieg. Für identische Patrouillen im Originalspiel liegen keine aufgezeichneten Vergleichswege vor.

## Dauerhafte Haltungen in Bewegungsversion 8

Die [Handbuchauswertung](recherche/bewegung.md) unterscheidet Haltungen von Bewegungsbefehlen und Formationen. Eine Haltung gilt in neuen Partien pro Soldat. Mehrere eigene Soldaten erhalten den Befehl gemeinsam. Bei fremden Einheiten, Bürgern in der Auswahl oder ungültiger Haltung lehnt der Server die ganze Änderung ab. Gegner sehen weder Haltung noch Marschziel. Die Haltungen bleiben über Transport, Ortswechsel und Spielstand hinweg erhalten.

| Auswahl | Reaktion eines freien Soldaten |
| --- | --- |
| Spähen | Greift nur auf Befehl an. Bei einem Treffer durch einen sichtbaren Gegner prüft er Rückzugsorte gerade und schräg vom Gegner weg. |
| Stellung halten | Greift aus eigener Waffenreichweite an und bleibt am Standort. |
| Wache halten | Fängt Gegner im Umkreis des Postens ab und kehrt bei Kontaktverlust zurück. Nach einem Marsch wird die neue Position zum Posten. |
| Aggressiv | Verfolgt einen Gegner, solange er lebt, feindlich und persönlich sichtbar ist. Ein näherer Gegner unterbricht diese Verfolgung nicht. |
| Gegenwehr | Behält die bisherige Reaktion des Projekts bei. Der Soldat wehrt einen Angriff ab, wenn er gerade keinen Auftrag ausführt. |

Der [Rust-Kern](../crates/earth-sim/src/march.rs) prüft Modus, Eingriffsbereich und Waffenreichweite und berechnet die Rückzugsvektoren. Die [Zielwahl in Rust](../crates/earth-sim/src/march/engagement.rs) prüft persönliche Sicht, Priorität und Verfolgung. Der Server prüft Diplomatie, Hindernisse und mögliche Treffer. Automatische Reaktionen ersetzen keine direkten Befehle. Bei gleicher Entfernung entscheidet die Reihenfolge im Spielzustand. Die [Tests](../tests/behaviour.test.js) behandeln beide Regelprofile, Positionswechsel, Angriff, Zielverlust, Rückkehr, Sichtschutz und Replay. Ältere Spielstände bis Bewegung 7 behalten ihre Regeln.

### Zielwahl im Gefecht

Bei der ersten Zielsuche eines Takts gruppiert Rust die Kontakte nach Blöcken aus je 5 × 5 Sichtzellen. Jeder Soldat untersucht die Blöcke in seinem Sichtbereich. Bewegte Einheiten wechseln bei Bedarf sofort den Block. Neue Einheiten kommen vor der nächsten Abfrage hinzu. Der Server prüft Lebenspunkte und Baustatus bei jedem Trefferkandidaten erneut. Die Gruppierung hat keinen Einfluss auf die freie Platzierung. Rust prüft die tatsächliche Sicht in der eigenen Zelle und die genaue Reichweite zum Zielrand. Ein aggressiver Soldat behält sein bisheriges Ziel, solange er es sehen und beschädigen kann. Ist der bevorzugte Gegner immun, sucht Rust in derselben Kontaktliste weiter. Der vorige Stand der Bewegungsregeln und die Speicherformate bleiben gültig.

Die [Vergleichstests](../tests/engagement.test.js) prüfen 2.100 Situationen auf der 100-Meter-Karte und sechs generierten Kartengrößen mit dem bisherigen Auswahlverfahren. Der [Zweiplatztest](../tests/engage-live.mjs) schickt eine Wache an die Brücke. Sie verfolgt einen anrückenden Gegner, verursacht 15 Schaden und kehrt nach dessen Rückzug an ihren Posten zurück. Im Docker-Lauf mit EE und AoC lagen Kontakt, erster Treffer und Rückkehr jeweils in Takt 41, 59 und 91. Diese absoluten Zeiten hängen vom Eingang der Spielerbefehle ab. Der Gegner erhält weder Haltung noch Auftrag.

Für den [Lasttest](../tools/bench-engage.mjs) nach `npm run build:kernel` den Befehl `node tools/bench-engage.mjs` ausführen. Die acht Plätze stellen insgesamt 2.048 Soldaten in Paaren gegenüber. Alle suchen im selben Takt ein Ziel. Die Tabelle zeigt p50 und p95 in Millisekunden für den vollständigen Simulationstakt auf einem Ryzen 7 7800X3D mit Node 26.8.1. Je fünf Aufwärmrunden und 20 Messungen, jeweils aus dem gleichen Ausgangszustand.

| Profil | Befehl oder Haltung | 8233d53 p50 / p95 | a1cb4a5 p50 / p95 | Mit räumlichem Index p50 / p95 |
| --- | --- | ---: | ---: | ---: |
| EE | Angriffsmarsch | 560,00 / 627,79 | 66,91 / 76,02 | 6,11 / 7,58 |
| EE | Stellung halten | 517,72 / 565,61 | 66,39 / 70,61 | 7,04 / 11,45 |
| EE | Wache halten | 206,40 / 392,73 | 68,46 / 78,12 | 6,49 / 6,94 |
| EE | Aggressiv | 185,19 / 193,00 | 70,58 / 84,16 | 7,13 / 8,32 |
| AoC | Angriffsmarsch | 298,75 / 332,41 | 73,98 / 82,74 | 5,88 / 6,45 |
| AoC | Stellung halten | 263,24 / 277,79 | 71,06 / 77,46 | 6,05 / 7,82 |
| AoC | Wache halten | 199,42 / 222,03 | 70,79 / 74,39 | 6,31 / 8,70 |
| AoC | Aggressiv | 184,74 / 190,09 | 71,13 / 76,14 | 6,58 / 6,98 |

Alle acht Prüfsummen des vollständigen Spielzustands stimmen mit dem Kontrolllauf auf `8233d53` und `a1cb4a5` überein. Das Zeitbudget von 100 ms gilt auch für weitere Serverarbeit. Die Stichprobe enthält weder Netzwerk noch KI oder Rendering. Hintergrundlast und Laufzeitoptimierungen können die Messwerte zwischen Läufen beeinflussen.

### Offene Abweichungen

Das Handbuch nennt Aggressiv als Standard für die meisten Militärtypen. Das Projekt startet vorerst mit Gegenwehr, damit die bisherigen Aufträge und KI-Partien ohne explizite Haltungswahl ihr Verhalten behalten. Der Wachradius von zwölf Metern und die gestaffelten Rückzugsstrecken von sechs, drei und einem Meter sind Projektwerte. Ein Späher flieht bei einem Treffer nur, wenn er den Angreifer selbst sieht und ein freier Weg vorhanden ist. Die Haltungen gelten bisher für Landsoldaten.

Im [Docker-Browsertest](../tests/behaviour.mjs) wählt ein Spieler über B die Haltung und testet alle fünf Einstellungen und acht Formationen. Der Server bestätigt die Änderung, den neuen Posten nach einem Marsch und die Auswahl nach Neuladen. Bei 1280 × 800 zeigte das HUD in der [deutschen EE-Aufnahme](bilder/steuerung/haltung.jpg) 57 FPS, in AoC auf Englisch 54 FPS. Das sind Momentaufnahmen in Chromium 151 mit Vulkan auf einem Ryzen 7 7800X3D mit RTX 5070 Ti. Die Auswahl wurde zusätzlich bei 390 × 844 geprüft.

## Nachbarsuche und Blockaden in Rust

Seit [#369](https://github.com/flathack/Dawn-to-Orbit/issues/369) berechnet [earth-sim](../crates/earth-sim/src/traffic/reservations.rs) die Nachbarsuche und den Umgang mit blockierten Schritten. Der Index unterteilt den Boden intern in 1,7 m breite Bereiche. Gebäude bleiben frei platzierbar. Der Kern hält beide Koordinaten getrennt, damit auf der 1024-m-Karte weit entfernte Spalten mit demselben früheren Schlüssel keine gemeinsamen Kandidaten liefern.

Die Zuordnung zum Bereich gilt für einen Takt. Die Abfrage besucht neun Bereiche in Zeilenfolge und darin die Einheiten in ursprünglicher Reihenfolge. Der [Host](../src/traffic.js) liefert die aktuellen Positionen, Lebenszeichen und Auftragszustände. So berücksichtigt jede Einheit, welche Nachbarn schon gelaufen oder gefallen sind. Rust prüft Entfernung, Blockade durch stehende Einheiten, Wartezeit und Ausweichwinkel. Nach einer abgelehnten Geländeprüfung geht die Suche beim nächsten Winkel weiter. Der Server überträgt das Ergebnis in den laufenden Auftrag. Das Speicherformat bleibt gleich.

### Abgleich mit 6969b37

- [4.096 Fälle](../tests/reservation-compat.test.js) über die Bewegungsfassungen 1 bis 8 vergleichen die Reihenfolge der Geländeprüfungen, Ergebnisse und Zähler. Weitere Tests wechseln den Raum und vergrößern den WASM-Speicher zwischen zwei Richtungsprüfungen.
- [Bewegungsversuch](../tools/bench-movement.mjs) mit 60 Grundfällen und elf zeitversetzten Vergleichen mit jeweils zwei Fassungen. Alle 82 Verläufe stimmen einschließlich der Prüfsummen überein. Drei lokale Wiederholungen endeten mit den bisherigen Prüfsummen bei Takt 139, 155 und 174.
- Beim [Großkartentest](../tools/bench-march-load.mjs) mit 32 Soldaten je Platz und acht Plätzen in zwei wechselnden Räumen wurden 512 Wege geprüft. In beiden Räumen bewegte sich bis zum fünften Takt mindestens ein Soldat jedes Platzes. Neun Takte zur ersten Wegeplanung sind keine Messung einer vollständigen Partie.

### CPU-Zeit für 200 Einheiten

Prozesszeit in Millisekunden je vollständigem Versuch einschließlich Messlogik. Ryzen 7 7800X3D, Linux, Node 26.8.1 mit dem jeweiligen WASM aus den Docker-Images. Beide Versionen liefen auf demselben logischen Kern in der Reihenfolge alt, neu, neu, alt. Je Prozess und Strecke drei Warmläufe und elf Messungen. Die Tabelle zeigt den Median aus 22 Messungen je Version.

| Strecke | 6969b37 | #369 |
|---|---:|---:|
| Ufer | 48,75 | 49,86 |
| Brücke | 55,40 | 55,12 |
| Gegenverkehr | 59,91 | 60,07 |
| Versetzter Start | 62,19 | 59,28 |

Die Messwerte belegen keine allgemeine Beschleunigung. Am Ufer streuten die Einzelwerte beider Versionen zwischen rund 31 und 69 ms. In einem separaten Lauf parallel zu Builds und Tests benötigte der neue Stand beim Gegenverkehr 101,38 ms. Im Vergleich auf demselben Kern lag der Höchstwert beider Stände unter 63 ms. Die Zeiten sind keine Einzelbildzeiten.

Zum Wiederholen die aktuelle Fassung von `tools/bench-movement.mjs` auch im alten Checkout verwenden. Das jeweilige WASM muss zu den Quellen des Checkouts passen. Für die vollständigen Wege die Felder `digest` und `positionsHash` der beiden erzeugten JSON-Berichte vergleichen.

```sh
node --test tests/reservation-compat.test.js tests/traffic.test.js tests/bridge.test.js
node tools/bench-movement.mjs build/traffic.json
taskset -c 6 node tools/bench-movement.mjs --reservations "$(git rev-parse --short HEAD)"
node tools/bench-march-load.mjs 32
```

## Gegenverkehr auf der Flussbrücke

[Der Rust-Kern](../crates/earth-sim/src/bridge/crossing.rs) plant die Spuren bei Marschbefehlen und beim Umkehren einer Patrouille. Bei angehängten Befehlen zählt die Seite des vorherigen Wegpunkts. Auf der Flusskarte erhalten Gruppen ab zwei Personen eigene Spuren, wenn sie mehr als 4 m von der Flussmitte starten und mindestens 7 m auf der anderen Seite ankommen. Ältere Spielstände ohne Bewegungsversion behalten ihr bisheriges Verhalten.

Bei Gegenverkehr wechseln ab Fassung 2 die noch wartenden Einheiten auf ihre jeweilige Brückenhälfte. Wer die Rampe erreicht hat, behält die begonnene Spur. Die Mittelspur mit Koordinate null zählt mit. Ab Fassung 4 bleiben beide Gruppen bei einer bereits belegten breiten Einfahrt bis hinter der Rampe in geordneten Spuren. Der verlängerte Auslauf endet spätestens 12 m von der Flussmitte oder am näheren Ziel. Die ursprünglichen Endplätze bleiben bestehen. Diese Werte beschreiben die Projektregeln.

Der [Vergleich gegen c8ead46](../tests/bridge-compat.test.js) erfasst 160.792 einzelne Aufträge und Zwischenziele in Gruppen von 2 bis 200 über acht Bewegungsfassungen. Die Prüfsummen aller 82 Bewegungsverläufe aus dem Langtest bleiben gleich. Ein weiterer Test lädt einen Marsch mit angehängter Patrouille neu und prüft das Umkehren über beide Ufer.

Der [Docker-Test](../tests/bridge-live.mjs) öffnet je Profil zwei getrennte Chromium-Sitzungen und sendet über das Spielprotokoll zwei Gruppen mit je vier Bürgern los. In EE starten beide sofort, in AoC erst die zweite Gruppe, sobald die erste die Rampe erreicht. Geprüft werden gemeinsame Belegung, Spurteilung, verlängerter Auslauf, Abstand und alle Endplätze. Im Prüflauf lagen für EE 37 und für AoC 11 gemeinsame Takte auf der Brücke vor. Die Anzahl kann mit dem Eingangszeitpunkt der Befehle variieren. Die aufgezeichneten Partien stimmten bei der Wiedergabe bis Takt 79 und 107 mit dem jeweiligen gespeicherten Zustand überein.

```sh
npm run build:kernel
node --test tests/bridge.test.js tests/bridge-compat.test.js tests/march.test.js tests/traffic.test.js
EARTH_URL=http://127.0.0.1:8081 node tests/bridge-live.mjs
```

## Marschsteuerung und Folgebefehle

Seit #390 entscheidet [Rust](../crates/earth-sim/src/march/steering.rs) über die Reihenfolge der Teilziele. Ein begehbarer lokaler Umweg hat Vorrang. Eine gültige Brückenspur bleibt dabei gespeichert. Der Kern prüft die gesamte Strecke zum nächsten Umwegpunkt, bei der Brückenspur nur den Zielpunkt. Den Weg zur Rampe darf die Einheit weiterhin um ein Gebäude herum planen. Ein gesperrter Spurpunkt verwirft auch die breite Einfahrt und die verlängerte Ausfahrt.

Nach drei blockierten Schritten wartet die Einheit auf eine Suchfreigabe. Erst dann gibt sie die Spur auf und prüft einen lokalen Umweg. Die Vergabe der Freigaben und der tatsächliche Marsch verwenden dafür dieselbe Schwelle.

Ein angehängter Befehl hat Vorrang vor der abschließenden Blickrichtung. Das gilt auch, wenn die Suche scheitert oder das Ziel besetzt ist. Beginnt der Folgebefehl eine Querung, prüft die Simulation ab Bewegungsstand 2 den Gegenverkehr erneut. Ohne Folgebefehl können Wachen ihre Stellung halten und Patrouillen umkehren.

`tests/segments.test.js` prüft gesperrte Zwischenziele, die Mittelspur bei x = 0 und den Wechsel zwischen zwei generierten Karten. `tests/traffic.mjs` prüft die Bedienung im Browser einschließlich Patrouille, Wache und Neuladen.
