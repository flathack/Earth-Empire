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

Alle haben ihren vorgesehenen Platz bis auf 0,011 erreicht. Niemand stand vor der Ankunft zehn aufeinanderfolgende Schritte still. Ankunftsstatistiken und Doppelbelegungen waren über fünf Wiederholungen gleich. Pro Schritt zählt jede zusätzliche Einheit auf einer auf drei Nachkommastellen gerundeten Position als Doppelbelegung. Damit werden nur sehr starke Überlappungen sichtbar. [Issue 35](https://github.com/flathack/Earth-Empire/issues/35) verfolgt den Fehler. Gegenverkehr, Tore und Formationswechsel sind noch separat zu prüfen.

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
